import logging
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from database import Base, engine, get_db

# Memastikan seluruh model terdaftar ke Base.metadata
import db_models  # noqa: F401

from routers.ai_quality import router as ai_quality_router
from routers.circular_economy import router as circular_router
from routers.finance import router as finance_router
from routers.iot import router as iot_router

# Tanpa ini, logger.info() tidak tampil di terminal (hanya warning ke atas).
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("cocowise")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables berhasil diperiksa.")

    # Muat model AI sekali di awal agar permintaan pertama tidak lambat.
    # Setel PRELOAD_MODEL=0 di .env untuk melewati (mis. saat development cepat).
    if os.getenv("PRELOAD_MODEL", "1") == "1":
        try:
            from ai_model import get_model
            get_model()
            logger.info("Model AI berhasil dimuat.")
        except Exception:
            logger.exception("Model AI gagal dimuat saat startup; akan dicoba lagi saat dipakai.")

    yield


app = FastAPI(
    title="COCOWISE API",
    description="Backend Circular Economy COCOWISE",
    version="1.1.0",
    lifespan=lifespan,
)

# Origin frontend; tambahkan lewat .env: CORS_ORIGINS=http://localhost:5173,https://domain-anda
origins = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def home():
    return {"message": "COCOWISE API berhasil dijalankan", "version": "1.1.0"}


@app.get("/db-test")
def test_database(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1")).fetchone()
        return {"success": True, "message": "FastAPI berhasil terhubung ke database"}
    except Exception:
        logger.exception("Koneksi database gagal")
        raise HTTPException(status_code=500, detail="Koneksi database gagal. Periksa log server.")


app.include_router(circular_router)
app.include_router(ai_quality_router)
app.include_router(finance_router)
app.include_router(iot_router)