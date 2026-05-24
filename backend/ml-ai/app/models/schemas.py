from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field

ClassificationLabel = Literal["BUY", "HOLD", "WATCH", "AVOID"]


class ClassificationRequest(BaseModel):
    ticker: str = Field(min_length=1, max_length=12)


class ClassificationResponse(BaseModel):
    ticker: str
    label: ClassificationLabel
    confidence: float
    model_version: str
    top_features: list[str]
    classified_at: datetime


class ReportRequest(BaseModel):
    ticker: str = Field(min_length=1, max_length=12)


class ReportResponse(BaseModel):
    id: str
    ticker: str
    summary: str
    risks: list[str]
    catalysts: list[str]
    generatedAt: datetime


def utc_now() -> datetime:
    return datetime.now(timezone.utc)
