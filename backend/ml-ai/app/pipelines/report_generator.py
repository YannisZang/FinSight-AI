from app.models.schemas import ReportResponse, utc_now


def generate_report(ticker: str) -> ReportResponse:
    normalized = ticker.upper()
    generated_at = utc_now()

    return ReportResponse(
        id=f"report-{normalized.lower()}-{int(generated_at.timestamp())}",
        ticker=normalized,
        summary=(
            f"{normalized} is classified using the baseline model contract. "
            "This scaffold returns deterministic analysis until market data, "
            "feature engineering, and OpenAI report generation are connected."
        ),
        risks=[
            "Financial data ingestion is not connected yet",
            "Baseline model output should not be used for investment decisions",
        ],
        catalysts=[
            "Connect public market data provider",
            "Persist model features and generated reports in PostgreSQL",
            "Replace deterministic text with structured OpenAI report generation",
        ],
        generatedAt=generated_at,
    )
