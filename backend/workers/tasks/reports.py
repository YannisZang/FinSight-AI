from workers.celery_app import celery_app


@celery_app.task
def generate_llm_report(ticker: str) -> dict[str, str]:
    return {
        "ticker": ticker.upper(),
        "status": "stubbed",
        "next_step": "call OpenAI API and store AnalysisReport",
    }


@celery_app.task
def process_portfolio_upload(s3_key: str) -> dict[str, str]:
    return {
        "s3_key": s3_key,
        "status": "stubbed",
        "next_step": "parse CSV and create PortfolioHolding rows",
    }
