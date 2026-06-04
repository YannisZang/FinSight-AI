# AI Finance Intelligence Platform Sketch

## Product Shape

The platform is a financial intelligence workspace for discovering stocks, reviewing company profiles, classifying equities with ML, saving watchlist names, and generating AI research reports.

Phase 1 focuses on a practical analyst workflow:

1. Search for a ticker.
2. Open the stock profile.
3. Review prices, fundamentals, and ML classification.
4. Generate an AI research report.
5. Save the ticker to a watchlist.

## High-Level Architecture

```mermaid
flowchart LR
    User[User] --> Web[Next.js Web App]
    Web --> Gateway[NestJS API Gateway]

    Gateway --> Postgres[(PostgreSQL)]
    Gateway --> Redis[(Redis Cache)]
    Gateway --> S3[(AWS S3)]
    Gateway --> ML[FastAPI ML Service]
    Gateway --> OpenAI[OpenAI API]

    ML --> Postgres

    Gateway --> Worker[Embedded Market Data Worker]
    Worker --> Redis
    Worker --> Postgres
    Worker --> MarketData[Public Market Data APIs]
```

## Service Responsibilities

### Next.js Web App

- Renders dashboard, stock search, stock detail, watchlist, and portfolio upload pages.
- Calls only the NestJS API gateway.
- Keeps UI state local unless it must be persisted.
- Uses Tailwind CSS for layout, density, and responsive behavior.

### NestJS API Gateway

- Owns public API routes, request validation, auth boundary, and response shaping.
- Reads and writes core application data in PostgreSQL.
- Uses Redis for hot stock/profile/report cache entries.
- Sends model classification requests to FastAPI when ML inference is implemented.
- Generates LLM investment suggestions from cached quote and overview data through OpenAI.
- Issues upload paths or stores portfolio files in S3.

### FastAPI ML Service

- Builds stock feature vectors from stored prices and financial metrics.
- Runs classification models with pandas, scikit-learn, and xgboost.
- Stores MLClassification records.

### Embedded Market Data Worker

- Runs inside the NestJS backend process.
- Consumes Redis market-data refresh jobs outside the request path.
- Fetches public market data and persists stock prices, financial metrics, and cache timestamps.

## MVP User Flow

```mermaid
sequenceDiagram
    actor User
    participant Web as Next.js Web
    participant API as NestJS API
    participant Cache as Redis
    participant DB as PostgreSQL
    participant ML as FastAPI ML

    User->>Web: Search ticker
    Web->>API: GET /stocks/{ticker}
    API->>Cache: Read stock cache
    alt Cache hit
        Cache-->>API: Stock payload
    else Cache miss
        API->>DB: Load stock, prices, metrics
        DB-->>API: Stock data
        API->>Cache: Cache normalized response
    end
    API-->>Web: Stock summary

    User->>Web: Open stock profile
    Web->>API: GET /stocks/{ticker}/profile
    API->>DB: Load profile, metrics, classification
    API-->>Web: Profile response

    User->>Web: Generate report
    Web->>API: POST /reports/generate
    API->>ML: Request report generation
    ML->>DB: Load stock features
    ML-->>API: Report status or completed report
    API-->>Web: Report response
```

## Frontend Page Sketch

### Dashboard

- Top market summary: watchlist movement, recent classifications, report activity.
- Main table: saved watchlist symbols with price, daily move, classification, and last report date.
- Right rail: queued background jobs and recent generated reports.

### Stock Search

- Search input for ticker or company name.
- Results table with ticker, name, sector, latest price, and classification status.
- Empty state should guide the user to search a real ticker, without marketing copy.

### Stock Detail

- Header: ticker, company name, exchange, current price, daily change, watchlist action.
- Tabs: Overview, Financials, ML Classification, AI Report.
- Overview: price chart, key metrics, sector comparison.
- ML Classification: label, confidence, top features, model version.
- AI Report: generated summary, risks, catalysts, valuation notes, timestamp.

### Watchlist

- Dense table optimized for scanning.
- Columns: ticker, company, price, move, classification, report, updated time.
- Row actions: open detail, generate report, remove from watchlist.

### Portfolio Upload

- CSV upload control backed by S3.
- Upload status and validation results.
- Holdings preview after processing.
- Phase 2 can add allocation, risk, and overlap analysis.

## API Sketch

| Method | Endpoint | Owner | Purpose |
| --- | --- | --- | --- |
| GET | `/health` | NestJS | Service health check |
| GET | `/stocks/{ticker}` | NestJS | Stock summary for search/detail |
| GET | `/stocks/{ticker}/profile` | NestJS | Company profile, metrics, classification |
| POST | `/stocks/classify` | NestJS -> FastAPI | Trigger or run stock classification |
| POST | `/reports/generate` | NestJS | Generate LLM investment suggestion from cached stock data |
| POST | `/portfolio/upload` | NestJS | Upload portfolio file to S3 and enqueue processing |
| GET | `/watchlist` | NestJS | List saved watchlist items |
| POST | `/watchlist` | NestJS | Add a ticker to the watchlist |

## Data Model Sketch

```mermaid
erDiagram
    User ||--o{ WatchlistItem : owns
    User ||--o{ Portfolio : owns
    User ||--o{ AnalysisReport : requests
    Stock ||--o{ StockPrice : has
    Stock ||--o{ FinancialMetric : has
    Stock ||--o{ WatchlistItem : appears_in
    Stock ||--o{ MLClassification : classified_as
    Stock ||--o{ AnalysisReport : summarized_by
    Portfolio ||--o{ PortfolioHolding : contains
    Stock ||--o{ PortfolioHolding : references
```

## Background Job Sketch

| Job | Trigger | Output |
| --- | --- | --- |
| `fetch_market_data` | Schedule or missing ticker data | `Stock`, `StockPrice`, `FinancialMetric` |
| `update_stock_features` | After market data fetch | Feature-ready metric rows |
| `classify_stocks` | Schedule or user request | `MLClassification` |
| `generate_llm_report` | User request | `AnalysisReport` and optional S3 artifact |
| `process_portfolio_upload` | Portfolio CSV upload | `Portfolio`, `PortfolioHolding`, validation results |

## Deployment Sketch

```mermaid
flowchart TB
    subgraph Local[Local Development]
        Compose[Docker Compose]
        Compose --> WebLocal[Next.js]
        Compose --> ApiLocal[NestJS]
        Compose --> MlLocal[FastAPI]
        Compose --> PgLocal[(PostgreSQL)]
        Compose --> RedisLocal[(Redis)]
    end

    subgraph AWS[Production AWS]
        ECS[AWS ECS Services]
        ECS --> WebSvc[Web Container]
        ECS --> ApiSvc[API Container]
        ECS --> MlSvc[ML/AI Container]
        ECS --> WorkerSvc[Worker Container]
        ApiSvc --> RDS[(AWS RDS PostgreSQL)]
        MlSvc --> RDS
        WorkerSvc --> RDS
        ApiSvc --> ElastiCache[(AWS ElastiCache Redis)]
        WorkerSvc --> ElastiCache
        ApiSvc --> S3Prod[(AWS S3)]
        WorkerSvc --> S3Prod
    end
```

## Suggested Monorepo Layout

```text
frontend/
  app/
  components/
  lib/
backend/
  api/
    src/
      stocks/
      reports/
      watchlist/
      portfolio/
      health/
  ml-ai/
    app/
      routers/
      models/
      pipelines/
packages/
  shared/
    types/
    schemas/
infra/
  docker/
docs/
```

## First Build Slice

1. Scaffold the monorepo folders and shared TypeScript types.
2. Build `GET /health` in NestJS and FastAPI.
3. Add PostgreSQL schema migrations for `Stock`, `StockPrice`, `FinancialMetric`, `WatchlistItem`, `MLClassification`, and `AnalysisReport`.
4. Implement stock search and stock detail with mocked data behind the NestJS API.
5. Add FastAPI classification endpoint with a simple baseline model contract.
6. Wire report generation as an async job, then store the completed report.
