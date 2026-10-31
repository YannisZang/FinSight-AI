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
`OPENAI_MODEL` is optional and defaults to `gpt-4.1-nano`. Use an API model ID
available to your project; ChatGPT display names are not valid API model IDs. If no
OpenAI key is configured, the API returns a deterministic fallback from the cached
stock profile.

Before generating a structured recommendation, the configured `OPENAI_MODEL`
calls a custom `search_company_news` function. NestJS executes that function
through Alpha Vantage and returns the cited company-news evidence to the model;
no separate OpenAI web-search model is required. Successful news-backed reports
are cached in Redis for `REPORT_CACHE_TTL_SECONDS`, defaulting to 900 seconds.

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
  -> Model calls the custom search_company_news function
  -> API executes the function through Alpha Vantage News Sentiment
  -> Model generates a structured recommendation from profile and news evidence
  -> API caches successful reports in Redis
  -> Frontend renders the suggestion, cited claims, and company-news evidence cards
```

Python is reserved for ML model work. The LLM suggestion path runs in the NestJS
backend because it uses already-cached application data and does not require ML
training or inference.

## ML Classification Flow

The FastAPI service loads `finsight_best_weekly_stock_model_v1.joblib`, rebuilds
the same weekly technical and cross-sectional features used during training, and
predicts each supported ticker's forward four-week return. NestJS calls
`POST /stocks/classify` on the ML service and includes the resulting label,
confidence, model version, top global features, prediction, and feature date in
stock profile responses. Tickers outside the inference dataset, or an unavailable
ML service, return an explicit low-confidence `WATCH` fallback.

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

## Train the ML Models Locally

The training notebook is designed to run locally on an Intel or Apple Silicon
MacBook. Training uses the CPU; a GPU is not required.

The notebook expects the combined historical dataset at:

```text
backend/ml-ai/data/stock/nasdaq100_weekly_2019_2025.csv
```

If the file is missing, fetch the market data using the preceding instructions.

Create and activate the Python environment from the project root:

```bash
cd backend/ml-ai
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install jupyter matplotlib seaborn joblib
```

Start Jupyter Notebook from `backend/ml-ai`:

```bash
jupyter notebook notebooks/train_stock_model.ipynb
```

In Jupyter, select **Kernel -> Restart Kernel and Run All Cells**. The notebook
will automatically locate the dataset, engineer the features, train the models,
evaluate them, and write the resulting artifacts.

The notebook trains three model families:

- XGBoost regression
- Random Forest regression
- A linear baseline that compares ordinary linear regression, Ridge, and Lasso

Each model predicts the adjusted stock return over the following four weeks.
The predicted return is then mapped to one of the product labels: `BUY`, `HOLD`,
`WATCH`, or `AVOID`.

Training and model selection remain chronological:

- Training: 2019 through 2023
- Validation and model selection: 2024
- Final untouched evaluation: 2025

Do not randomly shuffle or randomly split the historical rows. The notebook also
purges observations whose four-week target crosses a split boundary, preventing
future information from leaking into an earlier split.

After training, model artifacts are saved under `backend/ml-ai/artifacts`:

```text
finsight_xgboost_v1.joblib
finsight_random_forest_v1.joblib
finsight_linear_baseline_v1.joblib
finsight_best_weekly_stock_model_v1.joblib
```

The `best` artifact is selected using 2024 validation mean absolute error, not
the 2025 test results. Every artifact contains the fitted preprocessing and model
pipeline, feature names, return-to-label thresholds, selected parameters, model
version, and evaluation metadata. The artifacts can be loaded with `joblib`:

```python
import joblib

artifact = joblib.load(
    "artifacts/finsight_best_weekly_stock_model_v1.joblib"
)
model = artifact["model"]
feature_columns = artifact["feature_columns"]
label_thresholds = artifact["label_thresholds"]
```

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
