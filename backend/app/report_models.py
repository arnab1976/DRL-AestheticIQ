"""SQLAlchemy models for report iterations / runs (Phase C)."""
from __future__ import annotations
from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from sqlalchemy.types import JSON

from .db import Base

# JSONB on Postgres; plain JSON on SQLite
JsonType = JSON().with_variant(JSONB(), "postgresql")


def _utcnow():
    return datetime.now(timezone.utc)


class ReportIteration(Base):
    __tablename__ = "report_iterations"

    iteration_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    sample_key: Mapped[str] = mapped_column(Text, default="", nullable=False)
    scope: Mapped[str] = mapped_column(String(32), default="", nullable=False)
    brand_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    label: Mapped[str | None] = mapped_column(String(255), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    runs: Mapped[list["ReportRun"]] = relationship(
        back_populates="iteration",
        cascade="all, delete-orphan",
        order_by="ReportRun.source",
    )


class ReportRun(Base):
    __tablename__ = "report_runs"
    __table_args__ = (UniqueConstraint("iteration_id", "source", name="uq_iteration_source"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    iteration_id: Mapped[str] = mapped_column(
        String(64), ForeignKey("report_iterations.iteration_id", ondelete="CASCADE"), nullable=False, index=True
    )
    source: Mapped[str] = mapped_column(String(32), nullable=False, index=True)  # journey | regression
    payload: Mapped[dict] = mapped_column(JsonType, nullable=False)
    kpis: Mapped[dict] = mapped_column(JsonType, nullable=False, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    iteration: Mapped["ReportIteration"] = relationship(back_populates="runs")
    brands: Mapped[list["ReportBrandRow"]] = relationship(
        back_populates="run",
        cascade="all, delete-orphan",
    )


class ReportBrandRow(Base):
    __tablename__ = "report_brand_rows"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    run_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("report_runs.id", ondelete="CASCADE"), nullable=False, index=True
    )
    brand_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    brand_name: Mapped[str] = mapped_column(String(255), nullable=False)
    therapy: Mapped[str | None] = mapped_column(String(128), nullable=True)
    y_before: Mapped[float | None] = mapped_column(Float, nullable=True)
    y_after: Mapped[float | None] = mapped_column(Float, nullable=True)
    healed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    after_vals: Mapped[dict | list | None] = mapped_column(JsonType, nullable=True)

    run: Mapped["ReportRun"] = relationship(back_populates="brands")
