# AI Finance Intelligence Platform

A full-stack finance intelligence platform for stock search, stock profiles, ML classification, watchlists, portfolio upload, and AI-generated research reports.

## Tech Stack

- Frontend: Next.js, TypeScript, Tailwind CSS
- API Gateway: NestJS, TypeScript
- ML/AI Service: FastAPI, Python
- Database: PostgreSQL
- Cache and job broker: Redis
- File storage: AWS S3
- Background jobs: Celery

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
  api/                 NestJS API gateway
  ml-ai/               FastAPI ML/AI service
  workers/             Celery worker stubs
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
Stock profile requests are fetched on demand, persisted in PostgreSQL, and reused for
`MARKET_DATA_CACHE_TTL_SECONDS` seconds.

## Run Commands

Start PostgreSQL and Redis:

```bash
docker compose -f infra/docker/docker-compose.yml up postgres redis
```

Start the frontend:

```bash
npm run dev:frontend
```

Start the backend (NestJS API gateway):

```bash
npm run dev:api
```

Start the FastAPI ML/AI service:

```bash
cd backend/ml-ai
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Run the full TypeScript build:

```bash
npm run build
```

## Local URLs

- Frontend: `http://localhost:3000`
- API Gateway: `http://localhost:3001`
- API health: `http://localhost:3001/health`
- ML/AI service: `http://localhost:8000`
- ML/AI health: `http://localhost:8000/health`

## MVP Endpoints

- `GET /health`
- `GET /stocks`
- `GET /stocks/{ticker}`
- `GET /stocks/{ticker}/profile`
- `POST /stocks/classify`
- `POST /reports/generate`
- `GET /watchlist`
- `POST /watchlist`
- `POST /portfolio/upload`
