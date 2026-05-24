from fastapi import APIRouter

from app.models.schemas import ReportRequest, ReportResponse
from app.pipelines.report_generator import generate_report

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("/generate", response_model=ReportResponse)
def create_report(request: ReportRequest) -> ReportResponse:
    return generate_report(request.ticker)
