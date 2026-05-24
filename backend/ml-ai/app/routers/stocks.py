from fastapi import APIRouter

from app.models.schemas import ClassificationRequest, ClassificationResponse
from app.pipelines.classifier import classify_ticker

router = APIRouter(prefix="/stocks", tags=["stocks"])


@router.post("/classify", response_model=ClassificationResponse)
def classify_stock(request: ClassificationRequest) -> ClassificationResponse:
    return classify_ticker(request.ticker)
