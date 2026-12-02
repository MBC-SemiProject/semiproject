from datetime import date
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text
from sqlalchemy.orm import Session
from db import get_db

# 라우터 통합 설정
router = APIRouter(tags=["Items & Transactions"])


# ==========================================
# 1. 품목 등록 관련 스키마 및 엔드포인트
# ==========================================

class ItemCreateSchema(BaseModel):
    item_id: str
    category: str
    zone: str
    storage_location_id: str | None = None
    unit_price: float
    holding_cost_per_unit_day: float = 0.0
    handling_cost_per_unit: float = 0.0
    stock_level: int = 0
    reorder_point: int = 0
    lead_time_days: int = 0


@router.get("/api/items/")
def get_all_items(db: Session = Depends(get_db)):
    """프론트엔드 품목 목록 로드 요구사항에 맞춘 GET 엔드포인트"""
    try:
        rows = db.execute(text("""
            SELECT 
                i.item_id, 
                i.category, 
                i.zone, 
                i.storage_location_id, 
                i.unit_price, 
                i.holding_cost_per_unit_day, 
                i.handling_cost_per_unit, 
                i.last_restock_date,
                s.stock_level, 
                s.reorder_point, 
                s.lead_time_days
            FROM items i
            LEFT JOIN item_inventory_status s ON i.item_id = s.item_id
        """)).mappings().all()
        return [dict(row) for row in rows]
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/api/items/")
def create_new_item(data: ItemCreateSchema, db: Session = Depends(get_db)):
    try:
        existing_item = db.execute(
            text("SELECT item_id FROM items WHERE item_id = :item_id"),
            {"item_id": data.item_id},
        ).fetchone()

        if existing_item:
            raise HTTPException(
                status_code=400,
                detail=f"이미 존재하는 품목 ID ({data.item_id}) 입니다.",
            )

        db.execute(text("""
            INSERT INTO items (
                item_id, category, zone, storage_location_id,
                unit_price, holding_cost_per_unit_day, handling_cost_per_unit, last_restock_date
            )
            VALUES (
                :item_id, :category, :zone, :storage_location_id,
                :unit_price, :holding_cost_per_unit_day, :handling_cost_per_unit, CURDATE()
            )
        """), {
            "item_id": data.item_id,
            "category": data.category,
            "zone": data.zone,
            "storage_location_id": data.storage_location_id,
            "unit_price": data.unit_price,
            "holding_cost_per_unit_day": data.holding_cost_per_unit_day,
            "handling_cost_per_unit": data.handling_cost_per_unit,
        })

        db.execute(text("""
            INSERT INTO item_inventory_status (
                item_id, stock_level, reorder_point, lead_time_days, days_of_cover
            )
            VALUES (
                :item_id, :stock_level, :reorder_point, :lead_time_days, 0
            )
        """), {
            "item_id": data.item_id,
            "stock_level": data.stock_level,
            "reorder_point": data.reorder_point,
            "lead_time_days": data.lead_time_days,
        })

        db.execute(text("""
            INSERT INTO item_predictions (
                item_id, daily_demand, demand_std_dev, item_popularity_score,
                forecasted_demand_next_7d, cluster, layout_efficiency_score, kpi_score
            )
            VALUES (
                :item_id, 0, 0, 0, 0, 0, 0, 0
            )
        """), {
            "item_id": data.item_id,
        })

        db.commit()
        return {"status": "success", "message": f"물품 {data.item_id}가 성공적으로 등록되었습니다."}
    except HTTPException:
        db.rollback()
        raise
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(e))


# ==========================================
# 2. 입출고 및 재고 관리 관련 스키마 및 엔드포인트
# ==========================================

class TransactionCreate(BaseModel):
    item_id: str = Field(..., min_length=1)
    transaction_type: str = Field(..., min_length=1)
    quantity: int = Field(..., gt=0)
    memo: str = Field(..., min_length=1)
    user_id: int = Field(..., gt=0)


@router.get("/api/transactions/items")
def list_transaction_items(db: Session = Depends(get_db)):
    stmt = text("""
        SELECT
            s.item_id,
            COALESCE(i.category, 'General') AS category,
            s.stock_level
        FROM item_inventory_status s
        LEFT JOIN items i ON s.item_id = i.item_id
        ORDER BY category ASC, s.stock_level DESC, s.item_id ASC
    """)
    rows = db.execute(stmt).mappings().all()
    return [dict(row) for row in rows]


@router.get("/api/transactions")
def list_transactions(db: Session = Depends(get_db)):
    stmt = text("""
        SELECT
            t.transaction_id,
            t.item_id,
            t.transaction_type,
            t.quantity,
            t.memo,
            t.transaction_date,
            t.user_id,
            u.name AS user_name
        FROM inventory_transactions t
        LEFT JOIN users u ON t.user_id = u.user_id
        ORDER BY t.transaction_date DESC, t.transaction_id DESC
        LIMIT 100
    """)
    rows = db.execute(stmt).mappings().all()
    return [dict(row) for row in rows]


@router.post("/api/transactions")
def create_transaction(payload: TransactionCreate, db: Session = Depends(get_db)):
    tx_type = payload.transaction_type.strip().upper()
    if tx_type not in {"IN", "OUT", "ADJUST"}:
        raise HTTPException(
            status_code=400,
            detail="transaction_type은 IN, OUT, ADJUST 중 하나여야 합니다.",
        )

    trimmed_memo = payload.memo.strip()
    if not trimmed_memo:
        raise HTTPException(status_code=400, detail="입력란을 작성하세요.")

    try:
        user_name = db.execute(
            text("SELECT name FROM users WHERE user_id = :user_id"),
            {"user_id": payload.user_id},
        ).scalar()

        if user_name is None:
            raise HTTPException(
                status_code=400,
                detail=f"존재하지 않는 사용자(user_id={payload.user_id}) 입니다.",
            )

        inv_row = db.execute(
            text("""
                SELECT stock_level
                FROM item_inventory_status
                WHERE item_id = :item_id
                FOR UPDATE
            """),
            {"item_id": payload.item_id},
        ).mappings().first()

        if not inv_row:
            raise HTTPException(
                status_code=404,
                detail=f"품목({payload.item_id})의 재고 정보를 찾을 수 없습니다.",
            )

        current_stock = int(inv_row["stock_level"])

        if tx_type == "OUT" and payload.quantity > current_stock:
            raise HTTPException(
                status_code=400,
                detail=f"현재고({current_stock}개)보다 많은 출고 수량({payload.quantity}개)은 처리할 수 없습니다.",
            )

        if tx_type == "IN":
            updated_stock = current_stock + payload.quantity
        elif tx_type == "OUT":
            updated_stock = current_stock - payload.quantity
        else:
            updated_stock = payload.quantity

        db.execute(
            text("""
                INSERT INTO inventory_transactions
                    (item_id, transaction_type, quantity, memo, user_id)
                VALUES
                    (:item_id, :transaction_type, :quantity, :memo, :user_id)
            """),
            {
                "item_id": payload.item_id,
                "transaction_type": tx_type,
                "quantity": payload.quantity,
                "memo": trimmed_memo,
                "user_id": payload.user_id,
            },
        )

        tx_id = db.execute(text("SELECT LAST_INSERT_ID()")).scalar()

        db.execute(
            text("""
                UPDATE item_inventory_status
                SET stock_level = :stock_level
                WHERE item_id = :item_id
            """),
            {
                "stock_level": updated_stock,
                "item_id": payload.item_id,
            },
        )

        db.commit()

        return {
            "transaction_id": tx_id,
            "item_id": payload.item_id,
            "transaction_type": tx_type,
            "quantity": payload.quantity,
            "memo": trimmed_memo,
            "user_id": payload.user_id,
            "user_name": user_name,
            "updated_stock": updated_stock,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"입출고 처리 중 오류가 발생했습니다: {exc}",
        )


# ==========================================
# 3. 발주 요청 (purchase_orders) 스키마 및 엔드포인트
# ==========================================

class PurchaseOrderCreate(BaseModel):
    item_id: str = Field(..., min_length=1)
    requested_quantity: int = Field(..., gt=0)
    user_id: int = Field(..., gt=0)
    expected_date: date | None = None


class PurchaseOrderStatusUpdate(BaseModel):
    status: str = Field(..., min_length=1)
    user_id: int | None = None


@router.get("/api/transactions/purchase-orders")
def list_purchase_orders(db: Session = Depends(get_db)):
    try:
        stmt = text("""
            SELECT
                po.order_id,
                po.item_id,
                COALESCE(i.category, 'General') AS category,
                po.user_id,
                u.name AS user_name,
                po.requested_quantity,
                po.status,
                po.expected_date,
                po.created_at
            FROM purchase_orders po
            LEFT JOIN items i ON po.item_id = i.item_id
            LEFT JOIN users u ON po.user_id = u.user_id
            ORDER BY po.created_at DESC, po.order_id DESC
            LIMIT 100
        """)
        rows = db.execute(stmt).mappings().all()
        return [dict(row) for row in rows]
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"발주 요청 내역을 불러오지 못했습니다: {exc}",
        )


@router.post("/api/transactions/purchase-orders")
def create_purchase_order(payload: PurchaseOrderCreate, db: Session = Depends(get_db)):
    try:
        user_name = db.execute(
            text("SELECT name FROM users WHERE user_id = :user_id"),
            {"user_id": payload.user_id},
        ).scalar()

        if user_name is None:
            raise HTTPException(
                status_code=400,
                detail=f"존재하지 않는 사용자(user_id={payload.user_id}) 입니다.",
            )

        item_row = db.execute(
            text("""
                SELECT i.item_id, COALESCE(i.category, 'General') AS category
                FROM items i
                WHERE i.item_id = :item_id
            """),
            {"item_id": payload.item_id.strip()},
        ).mappings().first()

        if not item_row:
            raise HTTPException(
                status_code=404,
                detail=f"품목({payload.item_id})을 찾을 수 없습니다.",
            )

        db.execute(
            text("""
                INSERT INTO purchase_orders (
                    item_id, user_id, requested_quantity, status, expected_date
                )
                VALUES (
                    :item_id, :user_id, :requested_quantity, 'PENDING', :expected_date
                )
            """),
            {
                "item_id": item_row["item_id"],
                "user_id": payload.user_id,
                "requested_quantity": payload.requested_quantity,
                "expected_date": payload.expected_date,
            },
        )

        order_id = db.execute(text("SELECT LAST_INSERT_ID()")).scalar()
        db.commit()

        return {
            "order_id": order_id,
            "item_id": item_row["item_id"],
            "category": item_row["category"],
            "user_id": payload.user_id,
            "user_name": user_name,
            "requested_quantity": payload.requested_quantity,
            "status": "PENDING",
            "expected_date": str(payload.expected_date) if payload.expected_date else None,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"발주 요청 등록 중 오류가 발생했습니다: {exc}",
        )


@router.patch("/api/transactions/purchase-orders/{order_id}/status")
def update_purchase_order_status(
    order_id: int,
    payload: PurchaseOrderStatusUpdate,
    db: Session = Depends(get_db),
):
    next_status = payload.status.strip().upper()
    if next_status not in {"PENDING", "APPROVED", "COMPLETED"}:
        raise HTTPException(
            status_code=400,
            detail="status는 PENDING, APPROVED, COMPLETED 중 하나여야 합니다.",
        )

    try:
        po_row = db.execute(
            text("""
                SELECT
                    po.order_id,
                    po.item_id,
                    COALESCE(i.category, 'General') AS category,
                    po.user_id,
                    po.requested_quantity,
                    po.status
                FROM purchase_orders po
                LEFT JOIN items i ON po.item_id = i.item_id
                WHERE po.order_id = :order_id
                FOR UPDATE
            """),
            {"order_id": order_id},
        ).mappings().first()

        if not po_row:
            raise HTTPException(
                status_code=404,
                detail=f"발주 요청(order_id={order_id})을 찾을 수 없습니다.",
            )

        prev_status = str(po_row["status"] or "PENDING").upper()
        item_id = po_row["item_id"]
        req_qty = int(po_row["requested_quantity"] or 0)

        db.execute(
            text("""
                UPDATE purchase_orders
                SET status = :status
                WHERE order_id = :order_id
            """),
            {
                "status": next_status,
                "order_id": order_id,
            },
        )

        updated_stock = None
        new_transaction = None

        if next_status == "COMPLETED" and prev_status != "COMPLETED":
            inv_row = db.execute(
                text("""
                    SELECT stock_level
                    FROM item_inventory_status
                    WHERE item_id = :item_id
                    FOR UPDATE
                """),
                {"item_id": item_id},
            ).mappings().first()

            if not inv_row:
                raise HTTPException(
                    status_code=404,
                    detail=f"품목({item_id})의 재고 정보를 찾을 수 없습니다.",
                )

            current_stock = int(inv_row["stock_level"] or 0)
            updated_stock = current_stock + req_qty

            db.execute(
                text("""
                    UPDATE item_inventory_status
                    SET stock_level = :stock_level
                    WHERE item_id = :item_id
                """),
                {
                    "stock_level": updated_stock,
                    "item_id": item_id,
                },
            )

            actor_user_id = payload.user_id or po_row["user_id"]
            user_name = None
            if actor_user_id:
                user_name = db.execute(
                    text("SELECT name FROM users WHERE user_id = :user_id"),
                    {"user_id": actor_user_id},
                ).scalar()

            memo_text = f"발주 PO-{order_id} 입고 완료"
            db.execute(
                text("""
                    INSERT INTO inventory_transactions
                        (item_id, transaction_type, quantity, memo, user_id)
                    VALUES
                        (:item_id, 'IN', :quantity, :memo, :user_id)
                """),
                {
                    "item_id": item_id,
                    "quantity": req_qty,
                    "memo": memo_text,
                    "user_id": actor_user_id,
                },
            )
            tx_id = db.execute(text("SELECT LAST_INSERT_ID()")).scalar()

            new_transaction = {
                "transaction_id": tx_id,
                "item_id": item_id,
                "category": po_row["category"],
                "transaction_type": "IN",
                "quantity": req_qty,
                "memo": memo_text,
                "user_id": actor_user_id,
                "user_name": user_name,
            }

        db.commit()

        return {
            "order_id": order_id,
            "item_id": item_id,
            "status": next_status,
            "updated_stock": updated_stock,
            "new_transaction": new_transaction,
        }
    except HTTPException:
        db.rollback()
        raise
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail=f"발주 상태 변경 중 오류가 발생했습니다: {exc}",
        )
