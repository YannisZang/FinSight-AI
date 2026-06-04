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
- Call the FastAPI ML service for classification when model inference is implemented.
- Generate LLM investment suggestions from cached stock data through the OpenAI API.
- Coordinate S3 uploads for portfolio files and generated report artifacts.

The API gateway should be the boundary between the frontend and backend systems.

## ML Service

Path: `backend/ml-ai/`

The ML service owns model-specific logic.

Responsibilities:

- Build feature vectors from stock prices and financial metrics.
- Run ML classification models.
- Return classification labels, confidence scores, model versions, and important features.
- Keep model pipelines separate from the API gateway.

This service should not own frontend-specific response formatting.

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
- Market-data refresh queue messages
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
3. API gateway loads cached quote and company overview data from PostgreSQL.
4. API gateway calls OpenAI when `OPENAI_API_KEY` is configured.
5. API gateway returns a structured investment suggestion, or a deterministic fallback.
6. Frontend displays the completed suggestion.

## Ownership Rule

Use this rule when deciding where new code belongs:

- User interface code goes in `frontend/`.
- Public API routes and application orchestration go in `backend/api/`.
- Model, feature engineering, and AI generation code goes in `backend/ml-ai/`.
- Market-data background work goes in `backend/api/src/workers/`.
- Shared TypeScript contracts go in `packages/shared/`.
- Local or cloud infrastructure config goes in `infra/`.
- Explanations and design notes go in `docs/`.
