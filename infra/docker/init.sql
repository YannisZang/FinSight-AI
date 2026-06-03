CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stocks (
  id UUID PRIMARY KEY,
  ticker TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  exchange TEXT NOT NULL,
  sector TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stock_prices (
  id UUID PRIMARY KEY,
  stock_id UUID NOT NULL REFERENCES stocks(id),
  price_date DATE NOT NULL,
  open_price NUMERIC(18, 4),
  high_price NUMERIC(18, 4),
  low_price NUMERIC(18, 4),
  close_price NUMERIC(18, 4) NOT NULL,
  volume BIGINT,
  UNIQUE (stock_id, price_date)
);

CREATE TABLE IF NOT EXISTS financial_metrics (
  id UUID PRIMARY KEY,
  stock_id UUID NOT NULL REFERENCES stocks(id),
  period_end DATE NOT NULL,
  revenue NUMERIC(20, 2),
  gross_margin NUMERIC(8, 4),
  pe_ratio NUMERIC(10, 4),
  market_cap NUMERIC(24, 2),
  UNIQUE (stock_id, period_end)
);

CREATE TABLE IF NOT EXISTS watchlist_items (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  stock_id UUID NOT NULL REFERENCES stocks(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, stock_id)
);

CREATE TABLE IF NOT EXISTS portfolios (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  source_s3_key TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS portfolio_holdings (
  id UUID PRIMARY KEY,
  portfolio_id UUID NOT NULL REFERENCES portfolios(id),
  stock_id UUID NOT NULL REFERENCES stocks(id),
  quantity NUMERIC(18, 6) NOT NULL,
  cost_basis NUMERIC(18, 4),
  UNIQUE (portfolio_id, stock_id)
);

CREATE TABLE IF NOT EXISTS analysis_reports (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  stock_id UUID NOT NULL REFERENCES stocks(id),
  summary TEXT NOT NULL,
  risks JSONB NOT NULL DEFAULT '[]'::jsonb,
  catalysts JSONB NOT NULL DEFAULT '[]'::jsonb,
  s3_key TEXT,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ml_classifications (
  id UUID PRIMARY KEY,
  stock_id UUID NOT NULL REFERENCES stocks(id),
  label TEXT NOT NULL,
  confidence NUMERIC(6, 5) NOT NULL,
  model_version TEXT NOT NULL,
  top_features JSONB NOT NULL DEFAULT '[]'::jsonb,
  classified_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS market_data_cache (
  ticker TEXT PRIMARY KEY,
  fetched_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS market_data_jobs (
  id UUID PRIMARY KEY,
  ticker TEXT NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  queued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS market_data_jobs_ticker_status_idx
ON market_data_jobs (ticker, status, queued_at DESC);
