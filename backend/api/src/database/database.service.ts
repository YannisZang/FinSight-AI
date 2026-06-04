import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Pool, QueryResult, QueryResultRow } from "pg";

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const connectionString =
      process.env.DATABASE_URL ?? "postgresql://finance:finance@localhost:5432/finance";

    this.pool = new Pool({ connectionString });
  }

  async onModuleInit() {
    await this.query(`
      CREATE TABLE IF NOT EXISTS market_data_cache (
        ticker TEXT PRIMARY KEY,
        fetched_at TIMESTAMPTZ NOT NULL
      )
    `);
    await this.query(`
      CREATE TABLE IF NOT EXISTS market_data_jobs (
        id UUID PRIMARY KEY,
        ticker TEXT NOT NULL,
        status TEXT NOT NULL,
        error TEXT,
        queued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        started_at TIMESTAMPTZ,
        completed_at TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await this.query(`
      CREATE INDEX IF NOT EXISTS market_data_jobs_ticker_status_idx
      ON market_data_jobs (ticker, status, queued_at DESC)
    `);
    await this.query(`
      ALTER TABLE IF EXISTS stock_prices
      ADD COLUMN IF NOT EXISTS previous_close NUMERIC(18, 4),
      ADD COLUMN IF NOT EXISTS change_amount NUMERIC(18, 4),
      ADD COLUMN IF NOT EXISTS change_percent NUMERIC(10, 4)
    `);
    await this.query(`
      ALTER TABLE IF EXISTS financial_metrics
      ADD COLUMN IF NOT EXISTS gross_profit NUMERIC(20, 2),
      ADD COLUMN IF NOT EXISTS eps NUMERIC(12, 4),
      ADD COLUMN IF NOT EXISTS ebitda NUMERIC(24, 2),
      ADD COLUMN IF NOT EXISTS peg_ratio NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS book_value NUMERIC(12, 4),
      ADD COLUMN IF NOT EXISTS dividend_per_share NUMERIC(12, 4),
      ADD COLUMN IF NOT EXISTS revenue_per_share_ttm NUMERIC(12, 4),
      ADD COLUMN IF NOT EXISTS diluted_eps_ttm NUMERIC(12, 4),
      ADD COLUMN IF NOT EXISTS dividend_yield NUMERIC(10, 6),
      ADD COLUMN IF NOT EXISTS beta NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS profit_margin NUMERIC(10, 6),
      ADD COLUMN IF NOT EXISTS operating_margin NUMERIC(10, 6),
      ADD COLUMN IF NOT EXISTS return_on_equity NUMERIC(10, 6),
      ADD COLUMN IF NOT EXISTS return_on_assets NUMERIC(10, 6),
      ADD COLUMN IF NOT EXISTS quarterly_revenue_growth NUMERIC(10, 6),
      ADD COLUMN IF NOT EXISTS quarterly_earnings_growth NUMERIC(10, 6),
      ADD COLUMN IF NOT EXISTS analyst_target_price NUMERIC(18, 4),
      ADD COLUMN IF NOT EXISTS analyst_rating_strong_buy INTEGER,
      ADD COLUMN IF NOT EXISTS analyst_rating_buy INTEGER,
      ADD COLUMN IF NOT EXISTS analyst_rating_hold INTEGER,
      ADD COLUMN IF NOT EXISTS analyst_rating_sell INTEGER,
      ADD COLUMN IF NOT EXISTS analyst_rating_strong_sell INTEGER,
      ADD COLUMN IF NOT EXISTS trailing_pe NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS forward_pe NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS price_to_sales_ratio_ttm NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS price_to_book_ratio NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS ev_to_revenue NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS ev_to_ebitda NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS week_52_high NUMERIC(18, 4),
      ADD COLUMN IF NOT EXISTS week_52_low NUMERIC(18, 4),
      ADD COLUMN IF NOT EXISTS moving_average_50_day NUMERIC(18, 4),
      ADD COLUMN IF NOT EXISTS moving_average_200_day NUMERIC(18, 4),
      ADD COLUMN IF NOT EXISTS shares_outstanding BIGINT,
      ADD COLUMN IF NOT EXISTS shares_float BIGINT,
      ADD COLUMN IF NOT EXISTS percent_insiders NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS percent_institutions NUMERIC(10, 4),
      ADD COLUMN IF NOT EXISTS dividend_date DATE,
      ADD COLUMN IF NOT EXISTS ex_dividend_date DATE
    `);
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }
}
