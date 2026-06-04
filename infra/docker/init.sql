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
  previous_close NUMERIC(18, 4),
  change_amount NUMERIC(18, 4),
  change_percent NUMERIC(10, 4),
  volume BIGINT,
  UNIQUE (stock_id, price_date)
);

CREATE TABLE IF NOT EXISTS financial_metrics (
  id UUID PRIMARY KEY,
  stock_id UUID NOT NULL REFERENCES stocks(id),
  period_end DATE NOT NULL,
  revenue NUMERIC(20, 2),
  gross_profit NUMERIC(20, 2),
  gross_margin NUMERIC(8, 4),
  pe_ratio NUMERIC(10, 4),
  peg_ratio NUMERIC(10, 4),
  market_cap NUMERIC(24, 2),
  ebitda NUMERIC(24, 2),
  eps NUMERIC(12, 4),
  diluted_eps_ttm NUMERIC(12, 4),
  revenue_per_share_ttm NUMERIC(12, 4),
  book_value NUMERIC(12, 4),
  dividend_per_share NUMERIC(12, 4),
  dividend_yield NUMERIC(10, 6),
  beta NUMERIC(10, 4),
  profit_margin NUMERIC(10, 6),
  operating_margin NUMERIC(10, 6),
  return_on_equity NUMERIC(10, 6),
  return_on_assets NUMERIC(10, 6),
  quarterly_revenue_growth NUMERIC(10, 6),
  quarterly_earnings_growth NUMERIC(10, 6),
  analyst_target_price NUMERIC(18, 4),
  analyst_rating_strong_buy INTEGER,
  analyst_rating_buy INTEGER,
  analyst_rating_hold INTEGER,
  analyst_rating_sell INTEGER,
  analyst_rating_strong_sell INTEGER,
  trailing_pe NUMERIC(10, 4),
  forward_pe NUMERIC(10, 4),
  price_to_sales_ratio_ttm NUMERIC(10, 4),
  price_to_book_ratio NUMERIC(10, 4),
  ev_to_revenue NUMERIC(10, 4),
  ev_to_ebitda NUMERIC(10, 4),
  week_52_high NUMERIC(18, 4),
  week_52_low NUMERIC(18, 4),
  moving_average_50_day NUMERIC(18, 4),
  moving_average_200_day NUMERIC(18, 4),
  shares_outstanding BIGINT,
  shares_float BIGINT,
  percent_insiders NUMERIC(10, 4),
  percent_institutions NUMERIC(10, 4),
  dividend_date DATE,
  ex_dividend_date DATE,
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
