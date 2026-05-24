from app.models.schemas import ClassificationResponse, utc_now


def classify_ticker(ticker: str) -> ClassificationResponse:
    normalized = ticker.upper()
    label = "BUY" if normalized in {"MSFT", "NVDA"} else "HOLD"

    return ClassificationResponse(
        ticker=normalized,
        label=label,
        confidence=0.74 if label == "BUY" else 0.66,
        model_version="baseline-v0",
        top_features=["revenue_growth", "gross_margin", "price_momentum"],
        classified_at=utc_now(),
    )
