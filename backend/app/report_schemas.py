"""Pydantic schemas for report persistence API."""
from __future__ import annotations
from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, Field


class IterationCreate(BaseModel):
    sample_key: str = ""
    scope: str | int | None = None
    brand_count: int = 0
    label: Optional[str] = None


class IterationOut(BaseModel):
    iteration_id: str
    sample_key: str
    scope: str
    brand_count: int
    label: Optional[str] = None
    created_at: datetime
    sources: list[str] = Field(default_factory=list)

    model_config = {"from_attributes": True}


class RunUpsert(BaseModel):
    iteration_id: Optional[str] = None  # create iteration if omitted
    source: Literal["journey", "regression"]
    payload: dict[str, Any]
    label: Optional[str] = None


class RunOut(BaseModel):
    id: int
    iteration_id: str
    source: str
    kpis: dict[str, Any]
    payload: dict[str, Any]
    created_at: datetime

    model_config = {"from_attributes": True}


class IterationDetail(BaseModel):
    iteration: IterationOut
    runs: dict[str, RunOut] = Field(default_factory=dict)


class CompareBrandRow(BaseModel):
    name: str
    therapy: str = ""
    y_journey: Optional[float] = None
    y_regression: Optional[float] = None
    delta_y: Optional[float] = None
    healed_journey: list[int] = Field(default_factory=list)
    healed_regression: list[int] = Field(default_factory=list)
    status: Literal["MATCH", "DIFF"]
    reasons: list[str] = Field(default_factory=list)


class CompareOut(BaseModel):
    iteration_id: str
    equivalent: bool
    sample_mismatch: bool
    match_n: int
    diff_n: int
    summary: str
    brands: list[CompareBrandRow]
    kpis: dict[str, Any]
