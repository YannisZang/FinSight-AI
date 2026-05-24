from fastapi import FastAPI

from app.routers.health import router as health_router
from app.routers.reports import router as reports_router
from app.routers.stocks import router as stocks_router

app = FastAPI(title="AI Finance ML Service", version="0.1.0")

app.include_router(health_router)
app.include_router(stocks_router)
app.include_router(reports_router)
