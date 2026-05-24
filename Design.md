# AI Finance Intelligence Platform

## Goal

A full-stack platform that collects public stock and financial data,
classifies equities using machine learning,
and generates AI-powered financial intelligence reports.

The platform focuses on:
- financial data aggregation
- stock intelligence profiles
- ML-based stock classification
- portfolio analysis
- AI-generated research reports

---

## Tech Stack

Frontend:
- Next.js
- TypeScript
- Tailwind CSS

Backend:
- NestJS
- TypeScript

ML/AI service:
- FastAPI
- Python

Database:
- PostgreSQL

Cache:
- Redis

Storage:
- AWS S3

Background Jobs:
- Celery
- Redis

Machine Learning:
- pandas
- scikit-learn
- xgboost

LLM:
- OpenAI API

Deployment:
- Docker Compose
- AWS ECS
- AWS RDS
- AWS ElastiCache
- AWS S3

---

## Monorepo Structure

frontend/

backend/
    api/
    ml-ai/
    workers/

packages/
    shared/

infra/
    docker/

docs/

---

## Frontend Pages

- Dashboard
- Stock Search
- Stock Detail
- Watchlist
- Portfolio Upload

---

## API Endpoints

GET /health

GET /stocks/{ticker}

GET /stocks/{ticker}/profile

POST /stocks/classify

POST /reports/generate

POST /portfolio/upload

GET /watchlist

POST /watchlist

---

## Database Models

User

Stock

StockPrice

FinancialMetric

WatchlistItem

Portfolio

PortfolioHolding

AnalysisReport

MLClassification

---

## Background Tasks

fetch_market_data

update_stock_features

classify_stocks

generate_llm_report

process_portfolio_upload

---

## Phase 1 MVP

- Stock Search
- Stock Profile
- ML Classification
- AI Report Generation
- Watchlist

---

## Phase 2

- Portfolio Analysis
- News Intelligence
- Earnings Analysis
- Recommendation Engine

---

## Phase 3

- Real-time Streaming
- Advanced ML Models
- Multi-asset Support
