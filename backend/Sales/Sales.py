from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import text
from db import get_db

router = APIRouter(prefix="/api/sales", tags=["sales"])

@router.get("/monthly-stats")
def get_monthly_stats(db: Session = Depends(get_db)):
    try:
        query = text("""
            SELECT 
                DATE_FORMAT(s.sold_at, '%Y-%m') AS target_month,
                SUM(s.total_amount) AS total_revenue,
                SUM(s.quantity * i.holding_cost_per_unit_day * 30) AS total_holding_cost,
                SUM(s.quantity * i.handling_cost_per_unit) AS total_handling_cost,
                (SUM(s.total_amount) - (SUM(s.quantity * i.holding_cost_per_unit_day * 30) + SUM(s.quantity * i.handling_cost_per_unit))) AS net_profit
            FROM sales s
            JOIN items i ON s.item_id = i.item_id
            GROUP BY DATE_FORMAT(s.sold_at, '%Y-%m')
            ORDER BY target_month ASC;
        """)
        
        result = db.execute(query).fetchall()
        
        stats_list = []
        for row in result:
            stats_list.append({
                "target_month": row.target_month,
                "total_revenue": float(row.total_revenue or 0),
                "total_holding_cost": float(row.total_holding_cost or 0),
                "total_handling_cost": float(row.total_handling_cost or 0),
                "net_profit": float(row.net_profit or 0)
            })
            
        return {
            "status": "success",
            "data": stats_list
        }
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))