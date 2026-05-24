from celery import Celery

celery_app = Celery(
    "finance_workers",
    broker="redis://localhost:6379/0",
    backend="redis://localhost:6379/0",
)

celery_app.conf.task_routes = {
    "workers.tasks.market_data.*": {"queue": "market-data"},
    "workers.tasks.reports.*": {"queue": "reports"},
}
