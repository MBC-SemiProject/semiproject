from io import BytesIO
import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import APIRouter
from fastapi.responses import StreamingResponse
import numpy as np
import pandas as pd
import pymysql

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"
load_dotenv(ENV_FILE)

router = APIRouter(tags=["Dashboard"])

NUM_COLS = [
    "stock_level",
    "reorder_point",
    "lead_time_days",
    "daily_demand",
    "forecasted_demand_next_7d",
]


def get_connection():
    db_name = os.getenv("DB_NAME")
    if not db_name:
        raise RuntimeError(f"DB_NAME 환경변수를 찾을 수 없습니다: {ENV_FILE}")
    return pymysql.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "3306")),
        user=os.getenv("DB_USER", "root"),
        password=os.getenv("DB_PASSWORD", ""),
        database=db_name,
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
    )


def load_inventory() -> pd.DataFrame:
    sql = """
    SELECT
        i.item_id, i.category, i.zone, i.storage_location_id,
        inv.stock_level, inv.reorder_point, inv.lead_time_days,
        pred.daily_demand, pred.forecasted_demand_next_7d
    FROM items AS i
    INNER JOIN item_inventory_status AS inv ON i.item_id = inv.item_id
    LEFT JOIN item_predictions AS pred ON i.item_id = pred.item_id
    """
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(sql)
            rows = cur.fetchall()
    finally:
        conn.close()

    df = pd.DataFrame(rows)
    if df.empty:
        return df

    for col in NUM_COLS:
        df[col] = pd.to_numeric(df[col], errors="coerce")

    df = df.dropna(subset=["stock_level", "reorder_point", "lead_time_days"]).copy()
    if df.empty:
        return df

    for col in ["daily_demand", "forecasted_demand_next_7d"]:
        df[col] = df[col].fillna(0)
    for col in NUM_COLS:
        df[col] = df[col].clip(lower=0)

    df["shortage_qty"] = (df["reorder_point"] - df["stock_level"]).clip(lower=0)

    safe_demand = df["daily_demand"].replace(0, np.nan)
    df["days_of_cover"] = (
        (df["stock_level"] / safe_demand).replace([np.inf, -np.inf], np.nan).fillna(9999)
    )

    is_urgent = (df["stock_level"] <= 0) | (
        (df["daily_demand"] > 0) & (df["days_of_cover"] <= df["lead_time_days"])
    )
    is_high = (~is_urgent) & (df["days_of_cover"] <= 7)
    is_watch = (~is_urgent) & (~is_high) & (df["forecasted_demand_next_7d"] > df["stock_level"])

    df["priority_tier"] = np.select(
        [is_urgent, is_high, is_watch],
        ["긴급", "높음", "주의"],
        default="정상",
    )
    df["category"] = df["category"].fillna("미분류").astype(str)
    return df


def get_urgent_top10(df: pd.DataFrame, depletion_first: bool = False) -> pd.DataFrame:
    if df.empty:
        return df.copy()
    target = df[df["priority_tier"] != "정상"].copy()
    if target.empty:
        return target

    if depletion_first:
        target = target.sort_values(
            by=["days_of_cover", "daily_demand", "forecasted_demand_next_7d", "shortage_qty"],
            ascending=[True, False, False, False],
            na_position="last",
        )
        target["search_rank"] = range(1, len(target) + 1)
    else:
        tier_rank = {"긴급": 1, "높음": 2, "주의": 3}
        target["_tier_rank"] = target["priority_tier"].map(tier_rank).fillna(99)
        target = target.sort_values(
            by=["category", "_tier_rank", "shortage_qty", "days_of_cover"],
            ascending=[True, True, False, True],
            na_position="last",
        )
        target["search_rank"] = target.groupby("category").cumcount().add(1)

    top10 = target.groupby("category", group_keys=False, sort=False).head(10).drop(
        columns=["_tier_rank"], errors="ignore"
    ).copy()
    top10["category_rank"] = top10.groupby("category").cumcount().add(1)
    return top10


def build_category_groups(df: pd.DataFrame, limit: int = 10) -> list:
    if df.empty:
        return []
    groups = []
    for category, grp in df.groupby("category", sort=False):
        top = grp.sort_values(by=["category_rank", "days_of_cover"], ascending=[True, True], na_position="last").head(limit)
        groups.append({
            "category": str(category),
            "max_shortage": float(top["shortage_qty"].max()) if not top.empty else 0,
            "count": len(top),
            "rows": top.to_dict(orient="records"),
        })
    groups.sort(key=lambda x: x["max_shortage"], reverse=True)
    return groups


def _export_top10_df() -> pd.DataFrame:
    return get_urgent_top10(load_inventory(), depletion_first=False).drop(columns=["category_rank"], errors="ignore")


@router.get("/api/dashboard")
def api_dashboard(category: str = "전체", tier: str = "전체", search: str = ""):
    df = load_inventory()
    kw = search.strip()
    search_active = category != "전체" or tier != "전체" or bool(kw)
    ctx = {
        "stats": {"total": 0, "urgent_count": 0, "urgent": 0, "high": 0, "watch": 0, "normal": 0, "order_total": 0},
        "grouped_top10": [],
        "categories": [],
        "rank_basis": "재고 소진 예상 일수 오름차순 (동률이면 일일 수요량 내림차순)",
        "has_search": search_active,
    }
    if df.empty:
        return ctx

    ctx["stats"] = {
        "total": int(len(df)),
        "urgent_count": int((df["stock_level"] <= df["reorder_point"]).sum()),
        "urgent": int((df["priority_tier"] == "긴급").sum()),
        "high": int((df["priority_tier"] == "높음").sum()),
        "watch": int((df["priority_tier"] == "주의").sum()),
        "normal": int((df["priority_tier"] == "정상").sum()),
        "order_total": int(df["shortage_qty"].sum()),
    }
    ctx["categories"] = sorted(df["category"].unique().tolist())

    filtered = df.copy()
    if category != "전체":
        filtered = filtered[filtered["category"] == category]
    if tier == "정상":
        filtered = filtered.iloc[0:0]
    elif tier != "전체":
        filtered = filtered[filtered["priority_tier"] == tier]
    if kw:
        filtered = filtered[filtered["item_id"].astype(str).str.contains(kw, case=False, na=False, regex=False)]

    ctx["grouped_top10"] = build_category_groups(get_urgent_top10(filtered, depletion_first=search_active))
    return ctx


@router.get("/download/csv")
def download_csv():
    buf = BytesIO()
    _export_top10_df().to_csv(buf, index=False, encoding="utf-8-sig")
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=urgent_order_top10.csv"},
    )


@router.get("/download/excel")
def download_excel():
    df = load_inventory()
    urgent_df = get_urgent_top10(df, depletion_first=False).drop(columns=["category_rank"], errors="ignore")
    buf = BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        urgent_df.to_excel(writer, sheet_name="긴급발주_상위10", index=False)
        df.to_excel(writer, sheet_name="전체_재고분석", index=False)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=logistics_inventory.xlsx"},
    )


@router.get("/health")
def health_check():
    return {"status": "OK", "message": "Logistics AI Dashboard is running"}