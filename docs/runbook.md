# Runbook

## Local Services

Start infrastructure:

```bash
docker compose -f infra/docker/docker-compose.yml up postgres redis
```

Start the web app:

```bash
npm install
npm run dev:frontend
```

Start the API gateway:

```bash
npm run dev:api
```

Stock routes require PostgreSQL and `ALPHA_VANTAGE_API_KEY` in `.env`. The API
fetches Alpha Vantage data on demand and caches successful ticker refreshes for
`MARKET_DATA_CACHE_TTL_SECONDS` seconds. The default is 900 seconds.

Investment suggestions are generated in the NestJS API. Set `OPENAI_API_KEY`
to enable LLM output, and optionally set `OPENAI_MODEL` to override the default
model. Use an API model ID such as `gpt-4o-mini`; ChatGPT display names are not
valid API model IDs. Without an API key, the endpoint returns a deterministic
fallback based on the cached stock profile.

The report flow uses OpenAI web search for cited company news.
`OPENAI_WEB_SEARCH_MODEL` defaults to `gpt-5.5`, and
`REPORT_CACHE_TTL_SECONDS` defaults to 900 seconds. If search fails, the report
continues with cached stock-profile data and marks current news unavailable.

Start the ML service:

```bash
cd backend/ml-ai
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

The ML service expects the best-model artifact at
`backend/ml-ai/artifacts/finsight_best_weekly_stock_model_v1.joblib` and the
combined inference dataset at
`backend/ml-ai/data/stock/nasdaq100_weekly_2019_2025.csv`. Install dependencies
from `backend/ml-ai/requirements.txt` so the scikit-learn runtime matches the
serialized artifact.
