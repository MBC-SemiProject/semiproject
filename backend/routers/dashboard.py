from io import BytesIO
import os

import numpy as np
import pandas as pd
import pymysql
from dotenv import load_dotenv
from fastapi import APIRouter
from fastapi.responses import StreamingResponse

load_dotenv()

router = APIRouter(tags=["Dashboard"])


def get_connection():
    """환경변수(.env)를 읽어 PyMySQL 커넥션을 생성합니다."""
    return pymysql.connect(
        host=os.getenv("DB_HOST", "localhost"),
        port=int(os.getenv("DB_PORT", "3306")),
        user=os.getenv("DB_USER", "root"),
        password=os.getenv("DB_PASSWORD", ""),
        database=os.getenv("DB_NAME"),
        charset="utf8mb4",
        cursorclass=pymysql.cursors.DictCursor,
    )


def load_inventory() -> pd.DataFrame:
    """재고/예측 테이블을 조인해 부족 수량, 소진 예상 일수, 긴급도를 계산합니다."""
    sql = """
    SELECT
        i.item_id, i.category, i.zone, i.storage_location_id,
        inv.stock_level, inv.reorder_point, inv.lead_time_days,
        pred.daily_demand, pred.forecasted_demand_next_7d
    FROM items AS i
    INNER JOIN item_inventory_status AS inv ON i.item_id = inv.item_id
    INNER JOIN item_predictions AS pred ON i.item_id = pred.item_id
    """
    conn = get_connection()
    try:
        with conn.cursor() as cursor:
            cursor.execute(sql)
            rows = cursor.fetchall()
    finally:
        # 예외가 발생해도 DB 커넥션이 누수되지 않도록 항상 닫습니다.
        conn.close()

    df = pd.DataFrame(rows)
    if df.empty:
        return df

    num_cols = [
        "stock_level",
        "reorder_point",
        "lead_time_days",
        "daily_demand",
        "forecasted_demand_next_7d",
    ]
    df[num_cols] = df[num_cols].apply(pd.to_numeric, errors="coerce")
    df = df.dropna(subset=["stock_level", "reorder_point", "lead_time_days"]).copy()

    df["stock_level"] = df["stock_level"].clip(lower=0)
    df["reorder_point"] = df["reorder_point"].clip(lower=0)
    df["shortage_qty"] = (df["reorder_point"] - df["stock_level"]).clip(lower=0)

    # daily_demand가 0일 때 ZeroDivisionError/inf가 나지 않도록 NaN 처리 후 큰 값으로 채웁니다.
    safe_demand = df["daily_demand"].replace(0, np.nan)
    df["days_of_cover"] = (df["stock_level"] / safe_demand).fillna(9999.0)

    under_rop = df["stock_level"] <= df["reorder_point"]
    df["priority_tier"] = np.select(
        [
            under_rop & (df["days_of_cover"] <= df["lead_time_days"]),
            under_rop,
            df["forecasted_demand_next_7d"] > df["stock_level"],
        ],
        ["긴급", "높음", "주의"],
        default="정상",
    )
    df["category"] = df["category"].fillna("미분류").astype(str)
    return df


def get_urgent_top10(df: pd.DataFrame) -> pd.DataFrame:
    """재주문점 이하 품목 중 카테고리별 부족 수량 상위 10개를 추출합니다."""
    if df.empty:
        return df.copy()
    urgent = df[df["stock_level"] <= df["reorder_point"]].sort_values(
        by=["shortage_qty", "days_of_cover"], ascending=[False, True]
    )
    if urgent.empty:
        return urgent.copy()

    top10 = urgent.groupby("category", group_keys=False).head(10).copy()
    top10["category_rank"] = (
        top10.groupby("category")["shortage_qty"]
        .rank(method="first", ascending=False)
        .fillna(1)
        .astype(int)
    )
    return top10


def build_category_groups(df: pd.DataFrame, limit: int = 10) -> list[dict]:
    """필터링된 결과를 카테고리 그룹 리스트로 변환합니다."""
    if df.empty:
        return []
    groups = []
    for cat, gdf in df.groupby("category", sort=False):
        rows = (
            gdf.sort_values(by=["category_rank", "shortage_qty"], ascending=[True, False])
            .head(limit)
            .to_dict(orient="records")
        )
        max_shortage = max((float(r.get("shortage_qty") or 0) for r in rows), default=0.0)
        groups.append(
            {
                "category": str(cat),
                "max_shortage": max_shortage,
                "rows": rows,
                "count": len(rows),
            }
        )
    return sorted(groups, key=lambda g: g["max_shortage"], reverse=True)


@router.get("/api/dashboard")
def api_dashboard(category: str = "전체", tier: str = "전체", search: str = ""):
    """React 대시보드에서 호출하는 메인 JSON API입니다."""
    df = load_inventory()
    has_search = category != "전체" or tier != "전체" or bool(search.strip())

    ctx = {
        "stats": {
            "total": 0,
            "urgent_count": 0,
            "urgent": 0,
            "high": 0,
            "watch": 0,
            "normal": 0,
            "order_total": 0,
        },
        "grouped_top10": [],
        "categories": [],
        "has_search": has_search,
    }
    if df.empty:
        return ctx

    under_rop = df["stock_level"] <= df["reorder_point"]
    ctx["stats"] = {
        "total": int(len(df)),
        "urgent_count": int(under_rop.sum()),
        "urgent": int((df["priority_tier"] == "긴급").sum()),
        "high": int((df["priority_tier"] == "높음").sum()),
        "watch": int((df["priority_tier"] == "주의").sum()),
        "normal": int((df["priority_tier"] == "정상").sum()),
        "order_total": int(df["shortage_qty"].sum()),
    }
    ctx["categories"] = sorted(df["category"].unique().tolist())

    # 검색 조건이 하나라도 있을 때만 목록을 계산해 반환합니다.
    filtered = get_urgent_top10(df)
    if has_search and not filtered.empty:
        if category != "전체":
            filtered = filtered[filtered["category"] == category]
        if tier != "전체":
            filtered = filtered[filtered["priority_tier"] == tier]
        if search.strip():
            filtered = filtered[
                filtered["item_id"]
                .astype(str)
                .str.contains(search.strip(), case=False, na=False, regex=False)
            ]
        ctx["grouped_top10"] = build_category_groups(filtered)

    return ctx


@router.get("/download/csv")
def download_csv():
    urgent_df = get_urgent_top10(load_inventory()).drop(columns=["category_rank"], errors="ignore")
    buf = BytesIO()
    urgent_df.to_csv(buf, index=False, encoding="utf-8-sig")
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=urgent_order_top10.csv"},
    )


@router.get("/download/excel")
def download_excel():
    df = load_inventory()
    urgent_df = get_urgent_top10(df).drop(columns=["category_rank"], errors="ignore")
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