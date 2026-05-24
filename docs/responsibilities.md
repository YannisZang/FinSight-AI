# Project Responsibilities

This document explains what each major part of the AI Finance Intelligence Platform is responsible for.

## Frontend

Path: `frontend/`

The frontend is the user-facing web application.

Responsibilities:

- Render the analyst workspace in the browser.
- Provide pages for dashboard, stock search, stock detail, watchlist, and portfolio upload.
- Call the NestJS API gateway for all backend data.
- Display stock profiles, ML classifications, watchlist data, and AI reports.
- Keep UI behavior and local interaction state close to React components.
- Use Tailwind CSS for layout and styling.

The frontend should not call PostgreSQL, Redis, S3, FastAPI, or OpenAI directly.

## API Gateway

Path: `backend/api/`

The API gateway is the main backend entry point for the frontend.

Responsibilities:

- Expose public HTTP endpoints for the web app.
- Validate incoming requests.
- Shape API responses for frontend use.
- Own application routes such as stocks, reports, watchlist, portfolio, and health.
- Read and write application data in PostgreSQL.
- Use Redis for cache when data becomes expensive or frequently requested.
- Call the FastAPI ML/AI service for classification and report generation.
- Coordinate S3 uploads for portfolio files and generated report artifacts.

The API gateway should be the boundary between the frontend and backend systems.

## ML/AI Service

Path: `backend/ml-ai/`

The ML/AI service owns model and AI-specific logic.

Responsibilities:

- Build feature vectors from stock prices and financial metrics.
- Run ML classification models.
- Return classification labels, confidence scores, model versions, and important features.
- Generate structured AI research reports.
- Integrate with OpenAI API when report generation moves beyond the scaffold.
- Keep model pipelines separate from the API gateway.

This service should not own frontend-specific response formatting.

## Workers

Path: `backend/workers/`

Workers run slow or scheduled jobs outside the request path.

Responsibilities:

- Fetch market data from public financial data providers.
- Update stock features used by ML models.
- Run scheduled stock classification jobs.
- Generate LLM reports asynchronously.
- Process uploaded portfolio CSV files.
- Store long-running job output in PostgreSQL and S3.

Workers use Redis as the Celery broker.

## Shared Package

Path: `packages/shared/`

The shared package contains code reused across TypeScript services.

Responsibilities:

- Define shared TypeScript types.
- Keep frontend and API contracts aligned.
- Provide reusable schemas or constants when needed.

This package should stay lightweight and should not contain service-specific business logic.

## Infrastructure

Path: `infra/`

Infrastructure files describe local and deployment support.

Responsibilities:

- Provide Docker Compose configuration for local dependencies.
- Start PostgreSQL and Redis locally.
- Store initial SQL schema setup.
- Later hold ECS, RDS, ElastiCache, and S3 deployment configuration.

## Documentation

Path: `docs/`

Documentation explains architecture, operations, and implementation decisions.

Responsibilities:

- Describe the platform sketch and system flow.
- Store run commands and setup notes.
- Explain service boundaries and responsibilities.
- Capture future design decisions as the platform grows.

## Data Stores

### PostgreSQL

PostgreSQL stores durable application and financial data.

Owns:

- Users
- Stocks
- Stock prices
- Financial metrics
- Watchlist items
- Portfolios
- Portfolio holdings
- Analysis reports
- ML classifications

### Redis

Redis supports fast temporary data access.

Owns:

- API cache entries
- Celery broker messages
- Optional job result state
- Future real-time or streaming support

### AWS S3

S3 stores files and larger generated artifacts.

Owns:

- Uploaded portfolio CSV files
- Generated report files
- Future model artifacts or exported analysis files

## Request Flow

Typical stock profile flow:

1. User opens the frontend.
2. Frontend calls the NestJS API gateway.
3. API gateway checks cache or loads data from PostgreSQL.
4. API gateway returns a frontend-ready response.

Typical report generation flow:

1. User requests a report from the frontend.
2. Frontend sends the request to the API gateway.
3. API gateway calls the FastAPI ML/AI service or enqueues a worker job.
4. ML/AI service generates the report.
5. Report metadata is saved in PostgreSQL.
6. Larger report artifacts can be saved in S3.
7. Frontend displays the completed report.

## Ownership Rule

Use this rule when deciding where new code belongs:

- User interface code goes in `frontend/`.
- Public API routes and application orchestration go in `backend/api/`.
- Model, feature engineering, and AI generation code goes in `backend/ml-ai/`.
- Slow background work goes in `backend/workers/`.
- Shared TypeScript contracts go in `packages/shared/`.
- Local or cloud infrastructure config goes in `infra/`.
- Explanations and design notes go in `docs/`.
