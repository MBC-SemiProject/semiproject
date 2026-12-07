from datetime import datetime
from pathlib import Path
import uvicorn
from fastapi.middleware.cors import CORSMiddleware
from fastapi import FastAPI, HTTPException
from db import Base, engine
from models.forecast.forecast import router as forecast_router
from models.auth.auth import router as auth_router
from Categori_Visual.Category_top_items import router as category_router
from jin.jin_stock import router as jin_stock_router
from routers.dashboard import router as dashboard_router
from Inventory_Transactions.Inventory_Transactions import router as Inventory_Transactions_router
from Sales.Sales import router as sales_router
from Prediction.Prediction import router as prediction_router


app = FastAPI()

@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_headers=["*"],
    allow_methods=["*"],
)

app.include_router(forecast_router)
app.include_router(auth_router)
app.include_router(category_router)
app.include_router(jin_stock_router)
app.include_router(dashboard_router)
app.include_router(Inventory_Transactions_router)
app.include_router(sales_router)
app.include_router(prediction_router)

if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
    )