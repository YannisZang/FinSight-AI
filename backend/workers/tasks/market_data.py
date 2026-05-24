from workers.celery_app import celery_app


@celery_app.task
def fetch_market_data(ticker: str) -> dict[str, str]:
    normalized = ticker.upper()
    return {
        "ticker": normalized,
        "status": "stubbed",
        "next_step": "connect public market data provider",
    }


@celery_app.task
def update_stock_features(ticker: str) -> dict[str, str]:
    return {
        "ticker": ticker.upper(),
        "status": "stubbed",
        "next_step": "persist feature rows for ML classification",
    }
