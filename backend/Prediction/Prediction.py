from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import text
from sqlalchemy.orm import Session
from db import get_db

router = APIRouter(prefix="/api", tags=["Prediction"])

@router.get("/prediction/summary")
def get_prediction_summary(db: Session = Depends(get_db)):
    try:
        # 1. 전체 관리 품목 수 및 현재고 총합
        summary_res = db.execute(
            text(
                """
                SELECT 
                    COUNT(i.item_id) as total_items,
                    COALESCE(SUM(s.stock_level), 0) as total_stock
                FROM items i
                LEFT JOIN item_inventory_status s ON i.item_id = s.item_id
                """
            )
        ).fetchone()
        
        # 2. 안전재고 부족 품목 수 (현재고 <= 재주문점)
        urgent_count = db.execute(
            text(
                """
                SELECT COUNT(*) 
                FROM item_inventory_status 
                WHERE stock_level <= reorder_point
                """
            )
        ).scalar() or 0

        # 3. 향후 7일 예측 수요 증가율 계산 (가장 최근 판매일 기준 최근 7일 vs 직전 7일 비교)
        growth_rate_query = db.execute(
            text(
                """
                WITH max_date AS (
                    SELECT MAX(sold_at) as max_dt FROM sales
                ),
                recent_sales AS (
                    SELECT COALESCE(SUM(s.quantity), 0) as qty
                    FROM sales s, max_date
                    WHERE s.sold_at >= max_date.max_dt - INTERVAL 7 DAY
                ),
                previous_sales AS (
                    SELECT COALESCE(SUM(s.quantity), 0) as qty
                    FROM sales s, max_date
                    WHERE s.sold_at >= max_date.max_dt - INTERVAL 14 DAY 
                      AND s.sold_at < max_date.max_dt - INTERVAL 7 DAY
                )
                SELECT 
                    CASE 
                        WHEN p.qty = 0 THEN 0.0
                        ELSE ROUND(CAST(((r.qty - p.qty) / p.qty * 100) AS DECIMAL(10, 1)), 1)
                    END as growth_rate
                FROM recent_sales r, previous_sales p
                """
            )
        ).scalar()

        demand_growth_rate = float(growth_rate_query) if growth_rate_query is not None else 0.0

        return {
            "total_items": summary_res[0] if summary_res else 0,
            "total_stock": float(summary_res[1]) if summary_res else 0.0,
            "urgent_count": urgent_count,
            "demand_growth_rate": demand_growth_rate,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"예측 요약 정보 조회 오류: {e}")


@router.get("/prediction/forecast-trend")
def get_forecast_trend(db: Session = Depends(get_db)):
    try:
        # DB의 가장 최신 판매일(MAX)을 기준으로 최근 7일간의 날짜별 실제 출고량 및 AI 예측치 집계
        # sales와 item_predictions를 item_id로 조인하여 당일 출고된 품목들의 예측 수요를 스케일에 맞게 반영
        rows = db.execute(
            text(
                """
                WITH max_date AS (
                    SELECT MAX(sold_at) as max_dt FROM sales
                )
                SELECT 
                    DATE_FORMAT(s.sold_at, '%m/%d') AS date,
                    COALESCE(SUM(s.quantity), 0) AS actual_demand,
                    COALESCE(SUM(p.daily_demand), 0) AS ai_forecast
                FROM sales s
                JOIN item_predictions p ON s.item_id = p.item_id,
                max_date
                WHERE s.sold_at >= max_date.max_dt - INTERVAL 7 DAY
                GROUP BY DATE_FORMAT(s.sold_at, '%m/%d'), CAST(s.sold_at AS DATE)
                ORDER BY CAST(s.sold_at AS DATE) ASC
                """
            )
        ).mappings().all()

        trend_data = [
            {
                "date": str(r["date"]),
                "ai_forecast": float(r["ai_forecast"]),
                "actual_demand": float(r["actual_demand"])
            }
            for r in rows
        ]

        return {"trend": trend_data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"수요 예측 추이 조회 오류: {e}")