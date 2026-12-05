"""
Database engine + session for AestheticIQ report persistence (Phase C).

DATABASE_URL examples:
  postgresql+psycopg://aestheticiq:aestheticiq@localhost:5432/aestheticiq
  sqlite:///./aestheticiq_reports.db   (default POC fallback)
"""
from __future__ import annotations
import os

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "sqlite:///./aestheticiq_reports.db",
)

# SQLite needs check_same_thread=False for FastAPI sync handlers
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, future=True, connect_args=connect_args)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _sqlite_fk(dbapi_conn, _):
        cursor = dbapi_conn.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, future=True)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    # Import models so metadata is populated
    from . import report_models  # noqa: F401
    Base.metadata.create_all(bind=engine)
