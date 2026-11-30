import os
from fastapi import APIRouter, Depends, HTTPException, Query
import joblib
import pandas as pd
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from db import get_db

router = APIRouter(prefix="/api", tags=["Forecasting"])

try:
    model, feature_cols = joblib.load("models/model.pkl")
except Exception as e:
    print(f"에러 발생: {e}")
    model, feature_cols = None, None


class ItemPredictionRequest(BaseModel):
    daily_demand: float
    demand_std_dev: float
    item_popularity_score: float
    stock_level: int
    reorder_point: int
    lead_time_days: int
    holding_cost_per_unit_day: float
    unit_price: float
    category: str
    zone: str
    cluster: int
    adjustment_pct: float = 0.0
    safety_factor: float = 1.5


@router.get("/items")
def get_items(
    top_n: int = Query(default=10, ge=1, le=500),
    category: str = Query(default="ALL"),
    db: Session = Depends(get_db),
):
    try:
        cat_rows = db.execute(
            text(
                """
                SELECT DISTINCT category
                FROM items
                WHERE category IS NOT NULL AND category != ''
                ORDER BY category ASC
                """
            )
        ).fetchall()
        categories = [row[0] for row in cat_rows]

        where_clause = ""
        params: dict[str, object] = {"limit_n": top_n}
        if category and category != "ALL":
            where_clause = "WHERE i.category = :category"
            params["category"] = category

        query = text(
            f"""
            SELECT
                i.item_id AS id,
                COALESCE(i.category, 'General') AS category,
                COALESCE(i.zone, 'Zone A') AS zone,
                COALESCE(p.daily_demand, 0) AS daily_demand,
                COALESCE(p.demand_std_dev, 0) AS demand_std_dev,
                COALESCE(p.item_popularity_score, 0.5) AS item_popularity_score,
                COALESCE(s.stock_level, 0) AS stock_level,
                COALESCE(s.reorder_point, 0) AS reorder_point,
                COALESCE(s.lead_time_days, 3) AS lead_time_days,
                COALESCE(i.holding_cost_per_unit_day, 0.3) AS holding_cost_per_unit_day,
                COALESCE(i.unit_price, 100) AS unit_price,
                COALESCE(p.cluster, 0) AS cluster,
                COALESCE(
                    p.forecasted_demand_next_7d,
                    COALESCE(p.daily_demand, 0) * 7
                ) AS baseForecast7d
            FROM items i
            LEFT JOIN item_inventory_status s
                ON i.item_id = s.item_id
            LEFT JOIN item_predictions p
                ON i.item_id = p.item_id
            {where_clause}
            ORDER BY
                GREATEST(
                    0,
                    ROUND(
                        COALESCE(p.forecasted_demand_next_7d, COALESCE(p.daily_demand, 0) * 7)
                        + COALESCE(p.demand_std_dev, 0) * 1.5
                        - COALESCE(s.stock_level, 0)
                    )
                ) DESC,
                i.item_id ASC
            LIMIT :limit_n
            """
        )

        rows = db.execute(query, params).mappings().all()

        items = [
            {
                "id": str(r["id"]),
                "category": str(r["category"]),
                "zone": str(r["zone"]),
                "daily_demand": float(r["daily_demand"]),
                "demand_std_dev": float(r["demand_std_dev"]),
                "item_popularity_score": float(r["item_popularity_score"]),
                "stock_level": int(r["stock_level"]),
                "reorder_point": int(r["reorder_point"]),
                "lead_time_days": int(r["lead_time_days"]),
                "holding_cost_per_unit_day": float(r["holding_cost_per_unit_day"]),
                "unit_price": float(r["unit_price"]),
                "cluster": int(r["cluster"]),
                "baseForecast7d": round(float(r["baseForecast7d"]), 2),
            }
            for r in rows
        ]

        return {
            "categories": categories,
            "items": items,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"DB 조회 오류: {e}")


@router.post("/predict")
def predict_demand(data: ItemPredictionRequest):
    if model is None or not feature_cols:
        raise HTTPException(status_code=500, detail="예측 모델이 로드되지 않았습니다.")

    try:
        input_data = data.model_dump()
        input_data.pop("adjustment_pct", None)
        input_data.pop("safety_factor", None)

        df_input = pd.DataFrame([input_data])
        df_encoded = pd.get_dummies(
            df_input, columns=["category", "zone"], drop_first=False
        )

        for col in feature_cols:
            if col not in df_encoded.columns:
                df_encoded[col] = 0

        X_pred = df_encoded[feature_cols]
        predicted_value = model.predict(X_pred)[0]

        return {
            "status": "success",
            "forecasted_demand_next_7d": round(float(predicted_value), 2),
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))