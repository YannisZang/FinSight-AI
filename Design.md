# AI Finance Intelligence Platform Design

## Goal

FinSight AI is a full-stack stock intelligence platform for searching equities,
loading stock profiles, tracking recently viewed and watched tickers, classifying
stocks, and generating LLM-based investment suggestions.

The current implementation prioritizes a responsive stock workflow: the frontend
can add multiple tickers immediately, while slower market-data refresh work is
queued through Redis and completed asynchronously by the backend process.

## Current Tech Stack

- Frontend: Next.js, React, TypeScript, Tailwind CSS
- Backend API: NestJS, TypeScript
- Embedded market-data worker: TypeScript, Redis
- LLM suggestions: OpenAI API called from NestJS
- ML service: FastAPI, Python
- Database: PostgreSQL
- Job queue: Redis
- Market data provider: Alpha Vantage
- Local runtime: Docker Compose for PostgreSQL, Redis, optional backend, and optional ML service

## Project Structure

```text
frontend/
  app/                 Next.js App Router layout, page, and global styles
  components/          Stock workspace UI
  lib/                 Frontend API client

backend/
  api/                 NestJS API and embedded market-data worker
    src/config/        Project-root .env loader
    src/database/      PostgreSQL connection and runtime table setup
    src/market-data/   Alpha Vantage client
    src/queue/         Redis queue producer
    src/stocks/        Stock search, profile status, refresh, classify routes
    src/watchlist/     Watchlist route stubs
    src/workers/       Embedded Redis consumer for market-data jobs
  ml-ai/               FastAPI ML service scaffold

packages/
  shared/              Shared TypeScript package scaffold

infra/
  docker/              Docker Compose and PostgreSQL init SQL
```

## Runtime Architecture

```text
Frontend
  -> NestJS backend API
    -> PostgreSQL for durable stock/profile/job data
    -> Redis for transient market-data refresh jobs
    -> Embedded TypeScript worker consumes Redis jobs
      -> Alpha Vantage
      -> PostgreSQL

NestJS reports route
  -> OpenAI custom function call requests current company news
  -> NestJS executes the function with Alpha Vantage News Sentiment
  -> OpenAI structured recommendation from profile and returned news evidence
  -> Redis cache for successful reports
  -> deterministic cached-data fallback when OpenAI is unavailable

NestJS stock profile route
  -> FastAPI loads the saved best weekly-return artifact
  -> FastAPI engineers the training-compatible feature row for the ticker
  -> FastAPI predicts forward four-week return and maps it to a product label
  -> NestJS returns the prediction with its model version and feature date
```

The backend API and market-data worker run in the same NestJS process. Redis is
still used as a queue so API request handling stays fast and the frontend can
poll job/profile status.

## Market Data Flow

```text
User adds or opens ticker
  -> Frontend calls POST /stocks/{ticker}/refresh or GET /stocks/{ticker}/profile
  -> API checks PostgreSQL cached profile data
  -> If data is fresh, API returns status=ready with profile
  -> If data is missing/stale, API creates market_data_jobs row
  -> API pushes job payload to Redis list market-data:jobs
  -> API returns queued/refreshing/stale status immediately
  -> Frontend shows FETCHING and polls GET /stocks/{ticker}/profile
  -> Embedded worker consumes Redis job
  -> Worker fetches Alpha Vantage quote and overview data
  -> Worker writes stocks, stock_prices, financial_metrics, market_data_cache
  -> Worker marks market_data_jobs completed or failed
  -> Frontend poll receives status=ready and renders profile
```

Successful profile fetches are cached through `market_data_cache.fetched_at`.
`MARKET_DATA_CACHE_TTL_SECONDS` controls freshness and defaults to 900 seconds.
Both profile lookup and refresh endpoints return cached data instead of
enqueueing another provider fetch while the profile is fresh.

## LLM Suggestion Flow

```text
User requests investment suggestion
  -> Frontend calls POST /reports/generate
  -> NestJS loads cached stock quote and overview profile
  -> OpenAI calls the custom search_company_news function
  -> NestJS fetches current company-news evidence from Alpha Vantage
  -> NestJS returns the function result to OpenAI with the stock profile
  -> OpenAI returns structured recommendation and news-card JSON
  -> NestJS validates source IDs, URLs, dates, analysis points, and evidence cards
  -> Frontend renders the suggestion and clickable company-news evidence
```

If `OPENAI_API_KEY` is not configured or OpenAI is unavailable, the backend
returns a deterministic fallback based on the cached profile. Python is reserved
for ML model work, not LLM report generation. `OPENAI_MODEL` must be an API
model ID such as `gpt-4o-mini`; invalid display-style names fall back to the
default model. The current default is `gpt-4.1-nano`.

The same `OPENAI_MODEL` performs the function call and the final structured
recommendation; no OpenAI built-in web-search model is required. Successful
news-backed reports are cached in Redis for `REPORT_CACHE_TTL_SECONDS`, which
defaults to 900 seconds. If company-news retrieval is unavailable, the response
explicitly identifies that the recommendation used stock-profile data only.

## Storage Responsibilities

PostgreSQL stores durable state:
- `stocks`
- `stock_prices`
- `financial_metrics`
- `market_data_cache`
- `market_data_jobs`
- `watchlist_items`
- `portfolios`
- `portfolio_holdings`
- `analysis_reports`
- `ml_classifications`

Redis stores transient queue state:
- `market-data:jobs`
- `analysis-report:{ticker}`

The current Redis queue is simple and suitable for local/MVP use. It does not
provide production-grade acknowledgments or automatic recovery for jobs popped
from Redis before a process crash.

Browser local storage stores:
- recently viewed top 10 stock profiles

Current frontend memory state stores:
- watchlist entries added during the current session

## API Surface

- `GET /health`
- `GET /stocks`
- `GET /stocks/{ticker}`
- `GET /stocks/{ticker}/profile`
- `POST /stocks/{ticker}/refresh`
- `POST /stocks/classify`
- `POST /reports/generate`
- `GET /watchlist`
- `POST /watchlist`
- `POST /portfolio/upload`

Profile responses use a status wrapper:

```text
ready       Fresh profile is available
stale       Stale profile is returned while refresh is queued/running
queued      Refresh job is queued and no profile is available yet
refreshing  Refresh job is processing and no profile is available yet
failed      Refresh failed
```

## Frontend Behavior

The main page is a stock research workspace.

Implemented behavior:
- Add ticker form
- Watchlist panel with per-ticker `FETCHING`, `ERROR`, or classification state
- Recently viewed top 10 list backed by browser local storage
- Profile panel with separate quote data and company overview sections
- Investment suggestion card with recommendation, confidence, rationale, risks, and catalysts
- Multiple tickers can be added without waiting for previous Alpha Vantage fetches
- Polling continues until profile data is ready or the refresh fails

## Local Runtime Options

Dockerized backend:

```bash
docker compose -f infra/docker/docker-compose.yml up backend
```

This starts PostgreSQL, Redis, and the backend API container. The backend API
contains the embedded market-data worker.

Local backend development:

```bash
docker compose -f infra/docker/docker-compose.yml up postgres redis
npm run dev:backend
npm run dev:frontend
```

The backend reads the project-root `.env`. `ALPHA_VANTAGE_API_KEY` is required
for market-data refreshes.

## Current Limitations

- Embedded worker processes Redis jobs serially.
- Redis queue is a simple `LPUSH`/`BRPOP` list, not a durable acknowledged queue.
- Watchlist is not yet persisted through the backend watchlist tables.
- Stock classification is currently baseline/static.
- LLM suggestions use a direct OpenAI HTTP call from NestJS instead of the OpenAI SDK.
- Generated suggestions are not yet persisted in `analysis_reports`.
- ML inference uses the latest row in the bundled weekly dataset; refresh and
  retraining are required to keep the displayed feature date current.

## Future Improvements

- Add worker concurrency with provider-aware rate limiting.
- Replace simple Redis list with BullMQ or Redis Streams for retries and acknowledgments.
- Persist frontend watchlist through `/watchlist`.
- Move ML classification to the FastAPI pipeline.
- Store generated reports in PostgreSQL and optional object storage.
- Add portfolio upload parsing and holdings analysis.
- Add production deployment targets such as AWS ECS, RDS, ElastiCache, and S3.
