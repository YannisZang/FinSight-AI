# AI Finance Intelligence Platform

A full-stack finance intelligence platform for stock search, stock profiles, ML classification, watchlists, portfolio upload, and LLM-generated investment suggestions.

## Tech Stack

- Frontend: Next.js, TypeScript, Tailwind CSS
- API Gateway: NestJS, TypeScript
- Embedded market data worker: Node.js, TypeScript, Redis
- LLM suggestions: OpenAI API called from the NestJS backend
- ML Service: FastAPI, Python
- Database: PostgreSQL
- Cache and job broker: Redis
- File storage: AWS S3
- Background jobs: Redis-backed worker inside the backend API process

## Project Structure

```text
frontend/              Next.js web app
  app/                 App Router pages, layout, and global styles
    layout.tsx         Root HTML shell and metadata
    page.tsx           Main stock intelligence workspace page
    globals.css        Tailwind layers and global theme styles
  components/          Reusable React UI components
    stock-workspace.tsx
  lib/                 Frontend API client utilities
    api.ts
  next.config.mjs      Next.js configuration
  tailwind.config.ts   Tailwind CSS configuration
  postcss.config.js    PostCSS configuration
  tsconfig.json        Frontend TypeScript configuration
backend/
  api/                 NestJS API gateway with embedded TypeScript market data worker
    src/config/        Root .env loader
    src/database/      PostgreSQL connection and runtime table setup
    src/market-data/   Alpha Vantage client
    src/queue/         Redis queue producer
    src/stocks/        Stock search, profile status, refresh, and classify routes
    src/watchlist/     Watchlist route stubs
    src/workers/       Embedded Redis consumer that fetches and persists market data
  ml-ai/               FastAPI ML service
packages/
  shared/              Shared TypeScript types
infra/
  docker/              Docker Compose and PostgreSQL init SQL
docs/                  Architecture sketch and runbook
```

## Setup

Install Node dependencies from the project root:

```bash
npm install
```

Set `ALPHA_VANTAGE_API_KEY` in `.env` before using stock search or profile routes.
Stock profile requests return cached PostgreSQL data when available. Missing or stale
profiles enqueue Redis jobs for the backend's embedded market data worker, which
fetches Alpha Vantage data asynchronously, persists it in PostgreSQL, and updates
`market_data_cache`.

Set `OPENAI_API_KEY` to enable LLM investment suggestions from `/reports/generate`.
`OPENAI_MODEL` is optional and defaults to `gpt-4o-mini`. Use an API model ID
such as `gpt-4o-mini`; ChatGPT display names are not valid API model IDs. If no
OpenAI key is configured, the API returns a deterministic fallback from the cached
stock profile.

## Market Data Flow

```text
Frontend add/open ticker
  -> API checks PostgreSQL cache
  -> API returns ready data, stale data, or queued/refreshing status
  -> API enqueues missing/stale refresh jobs in Redis
  -> Backend's embedded TypeScript worker consumes Redis jobs
  -> Worker fetches Alpha Vantage quote and overview data
  -> Worker writes stocks, stock_prices, financial_metrics, market_data_cache
  -> Frontend polls GET /stocks/{ticker}/profile until status is ready
```

- PostgreSQL stores durable stock data, financial metrics, cache timestamps, and market data job status.
- Redis is the transient job queue for market data refresh work.
- Alpha Vantage is called by the backend's embedded TypeScript worker for profile refreshes.
- The frontend can add multiple tickers without waiting for each provider fetch to finish.
- Successful ticker refreshes are cached for `MARKET_DATA_CACHE_TTL_SECONDS`, defaulting to 900 seconds.

## LLM Suggestion Flow

```text
Frontend generate suggestion
  -> POST /reports/generate
  -> API loads cached stock quote and company overview profile
  -> API calls OpenAI when OPENAI_API_KEY is configured
  -> API returns recommendation, confidence, summary, rationale, risks, and catalysts
  -> Frontend renders the investment suggestion card
```

Python is reserved for ML model work. The LLM suggestion path runs in the NestJS
backend because it uses already-cached application data and does not require ML
training or inference.

## Run Commands

### Option 1: Dockerized backend

Run PostgreSQL, Redis, and the backend API container:

```bash
docker compose -f infra/docker/docker-compose.yml up backend
```

The backend container exposes the API on `http://localhost:3001` and runs the
embedded Redis market data worker inside the same NestJS process.

### Option 2: Local backend development

Start only PostgreSQL and Redis with Docker:

```bash
docker compose -f infra/docker/docker-compose.yml up postgres redis
```

Start the backend API:

```bash
npm run dev:backend
```

The backend command starts the HTTP API and embedded Redis worker in the same
process. It reads the project-root `.env` and expects PostgreSQL and Redis to be
reachable through `DATABASE_URL` and `REDIS_URL`.

Start the frontend:

```bash
npm run dev:frontend
```

Start only the backend API gateway:

```bash
npm run dev:api
```

Start the FastAPI ML service:

```bash
cd backend/ml-ai
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Fetch ML training market data:

```bash
cd backend/ml-ai
python data/fetch_stock_symbols.py
```

Edit `backend/ml-ai/data/nasdaq100.yml` and leave only the symbols you want to
fetch uncommented. Then run:

```bash
backend/ml-ai/.venv/bin/python -B backend/ml-ai/data/fetch_market_data.py
```

`fetch_market_data.py` reads `ALPHA_VANTAGE_API_KEY` from the project-root
`.env`. It writes raw ticker files, merged ticker files, and train/validation/test
splits under `backend/ml-ai/data/stock`. Existing per-ticker files are reused
unless `--force` is passed. After each run, the combined dataset and split files
are rebuilt from every existing `data/stock/merged/*.csv`, so adding a new ticker
does not remove previously fetched tickers.

Run the full TypeScript build:

```bash
npm run build
```

## Local URLs

- Frontend: `http://localhost:3000`
- API Gateway: `http://localhost:3001`
- API health: `http://localhost:3001/health`
- ML service: `http://localhost:8000`
- ML health: `http://localhost:8000/health`

## MVP Endpoints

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
