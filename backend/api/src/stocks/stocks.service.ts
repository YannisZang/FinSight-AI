import { randomUUID } from "node:crypto";
import { Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import {
  AlphaVantageService
} from "../market-data/alpha-vantage.service";
import { MarketDataQueueService } from "../queue/market-data-queue.service";

export interface StockProfile {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: number;
  changePercent: number;
  classification: "BUY" | "HOLD" | "WATCH" | "AVOID";
  marketCap: number;
  peRatio: number;
  revenueGrowth: number;
  grossMargin: number;
  modelVersion: string;
  confidence: number;
  topFeatures: string[];
}

export interface StockProfileLookup {
  ticker: string;
  status: "ready" | "stale" | "queued" | "refreshing" | "failed";
  profile?: StockProfile;
  jobId?: string;
  error?: string;
}

interface StockRow {
  id: string;
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: string | null;
  change_percent: string | null;
  market_cap: string | null;
  pe_ratio: string | null;
  revenue: string | null;
  gross_margin: string | null;
  fetched_at: Date | null;
}

interface MarketDataJobRow {
  id: string;
  ticker: string;
  status: "queued" | "processing" | "completed" | "failed";
  error: string | null;
}

@Injectable()
export class StocksService {
  private readonly cacheTtlSeconds = Number(process.env.MARKET_DATA_CACHE_TTL_SECONDS ?? 900);

  constructor(
    private readonly db: DatabaseService,
    private readonly alphaVantage: AlphaVantageService,
    private readonly marketDataQueue: MarketDataQueueService
  ) {}

  async search(query?: string) {
    const normalizedQuery = query?.trim();
    let cached = await this.searchCached(normalizedQuery);

    if (!normalizedQuery || cached.length > 0) {
      return this.rankResults(cached, normalizedQuery).map(this.toSummary);
    }

    try {
      const matches = await this.alphaVantage.searchSymbols(normalizedQuery);
      for (const match of matches) {
        await this.upsertStock({
          ticker: match.symbol,
          name: match.name,
          exchange: match.exchange,
          sector: "Unknown"
        });
      }

      const refreshed = await this.searchCached(normalizedQuery);
      return this.rankResults(refreshed, normalizedQuery).map(this.toSummary);
    } catch {
      return this.rankResults(cached, normalizedQuery).map(this.toSummary);
    }
  }

  async getProfile(ticker: string): Promise<StockProfileLookup> {
    const normalizedTicker = this.normalizeTicker(ticker);
    const cached = await this.findCachedProfile(normalizedTicker);

    if (cached && this.isFresh(cached.fetched_at)) {
      return {
        ticker: normalizedTicker,
        status: "ready",
        profile: this.toProfile(cached)
      };
    }

    const activeJob = await this.findActiveJob(normalizedTicker);
    if (activeJob) {
      return this.toProfileLookup(normalizedTicker, activeJob, cached);
    }

    const failedJob = await this.findLatestFailedJob(normalizedTicker);
    if (failedJob) {
      return this.toProfileLookup(normalizedTicker, failedJob, cached);
    }

    const job = await this.enqueueRefresh(normalizedTicker);
    return this.toProfileLookup(normalizedTicker, job, cached);
  }

  async refreshProfile(ticker: string): Promise<StockProfileLookup> {
    const normalizedTicker = this.normalizeTicker(ticker);
    const cached = await this.findCachedProfile(normalizedTicker);
    const job = await this.enqueueRefresh(normalizedTicker);
    return this.toProfileLookup(normalizedTicker, job, cached);
  }

  private toProfileLookup(
    ticker: string,
    job: MarketDataJobRow,
    cached: StockRow | null
  ): StockProfileLookup {
    if (cached) {
      return {
        ticker,
        status: job.status === "failed" ? "failed" : "stale",
        profile: this.toProfile(cached),
        jobId: job.id,
        error: job.error ?? undefined
      };
    }

    return {
      ticker,
      status: this.toLookupStatus(job.status),
      jobId: job.id,
      error: job.error ?? undefined
    };
  }

  async classify(ticker: string) {
    const result = await this.getProfile(ticker);
    if (!result.profile) {
      throw new ServiceUnavailableException(`Market data for ${result.ticker} is ${result.status}`);
    }

    const stock = result.profile;
    return {
      ticker: stock.ticker,
      label: stock.classification,
      confidence: stock.confidence,
      modelVersion: stock.modelVersion,
      topFeatures: stock.topFeatures,
      classifiedAt: new Date().toISOString()
    };
  }

  private async searchCached(query?: string): Promise<StockRow[]> {
    const params: unknown[] = [];
    let where = "";

    if (query) {
      params.push(`%${query.toLowerCase()}%`);
      where = "WHERE lower(s.ticker) LIKE $1 OR lower(s.name) LIKE $1";
    }

    const result = await this.db.query<StockRow>(
      `
      SELECT
        s.id,
        s.ticker,
        s.name,
        s.exchange,
        s.sector,
        sp.close_price AS price,
        CASE
          WHEN sp.open_price IS NOT NULL AND sp.open_price > 0
          THEN ((sp.close_price - sp.open_price) / sp.open_price) * 100
          ELSE 0
        END AS change_percent,
        fm.market_cap,
        fm.pe_ratio,
        fm.revenue,
        fm.gross_margin,
        mdc.fetched_at
      FROM stocks s
      LEFT JOIN LATERAL (
        SELECT *
        FROM stock_prices
        WHERE stock_id = s.id
        ORDER BY price_date DESC
        LIMIT 1
      ) sp ON true
      LEFT JOIN LATERAL (
        SELECT *
        FROM financial_metrics
        WHERE stock_id = s.id
        ORDER BY period_end DESC
        LIMIT 1
      ) fm ON true
      LEFT JOIN market_data_cache mdc ON mdc.ticker = s.ticker
      ${where}
      ORDER BY s.ticker
      LIMIT 25
      `,
      params
    );

    return result.rows;
  }

  private async findCachedProfile(ticker: string): Promise<StockRow | null> {
    const result = await this.db.query<StockRow>(
      `
      SELECT
        s.id,
        s.ticker,
        s.name,
        s.exchange,
        s.sector,
        sp.close_price AS price,
        CASE
          WHEN sp.open_price IS NOT NULL AND sp.open_price > 0
          THEN ((sp.close_price - sp.open_price) / sp.open_price) * 100
          ELSE 0
        END AS change_percent,
        fm.market_cap,
        fm.pe_ratio,
        fm.revenue,
        fm.gross_margin,
        mdc.fetched_at
      FROM stocks s
      LEFT JOIN LATERAL (
        SELECT *
        FROM stock_prices
        WHERE stock_id = s.id
        ORDER BY price_date DESC
        LIMIT 1
      ) sp ON true
      LEFT JOIN LATERAL (
        SELECT *
        FROM financial_metrics
        WHERE stock_id = s.id
        ORDER BY period_end DESC
        LIMIT 1
      ) fm ON true
      LEFT JOIN market_data_cache mdc ON mdc.ticker = s.ticker
      WHERE s.ticker = $1
      LIMIT 1
      `,
      [ticker]
    );

    return result.rows[0] ?? null;
  }

  private async upsertStock(stock: {
    ticker: string;
    name: string;
    exchange: string;
    sector: string;
  }): Promise<string> {
    const result = await this.db.query<{ id: string }>(
      `
      INSERT INTO stocks (id, ticker, name, exchange, sector)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (ticker) DO UPDATE
      SET
        name = EXCLUDED.name,
        exchange = EXCLUDED.exchange,
        sector = EXCLUDED.sector
      RETURNING id
      `,
      [
        randomUUID(),
        stock.ticker.toUpperCase(),
        stock.name || stock.ticker.toUpperCase(),
        stock.exchange || "Unknown",
        stock.sector || "Unknown"
      ]
    );

    return result.rows[0].id;
  }

  private async enqueueRefresh(ticker: string): Promise<MarketDataJobRow> {
    const existing = await this.findActiveJob(ticker);
    if (existing) {
      return existing;
    }

    const result = await this.db.query<MarketDataJobRow>(
      `
      INSERT INTO market_data_jobs (id, ticker, status)
      VALUES ($1, $2, 'queued')
      RETURNING id, ticker, status, error
      `,
      [randomUUID(), ticker]
    );
    const job = result.rows[0];

    await this.marketDataQueue.enqueue({
      jobId: job.id,
      ticker
    });

    return job;
  }

  private async findActiveJob(ticker: string): Promise<MarketDataJobRow | null> {
    const result = await this.db.query<MarketDataJobRow>(
      `
      SELECT id, ticker, status, error
      FROM market_data_jobs
      WHERE ticker = $1 AND status IN ('queued', 'processing')
      ORDER BY queued_at DESC
      LIMIT 1
      `,
      [ticker]
    );

    return result.rows[0] ?? null;
  }

  private async findLatestFailedJob(ticker: string): Promise<MarketDataJobRow | null> {
    const result = await this.db.query<MarketDataJobRow>(
      `
      SELECT id, ticker, status, error
      FROM market_data_jobs
      WHERE ticker = $1 AND status = 'failed'
      ORDER BY queued_at DESC
      LIMIT 1
      `,
      [ticker]
    );

    return result.rows[0] ?? null;
  }

  private toLookupStatus(status: MarketDataJobRow["status"]): StockProfileLookup["status"] {
    if (status === "processing") {
      return "refreshing";
    }

    if (status === "completed") {
      return "ready";
    }

    return status;
  }

  private isFresh(fetchedAt: Date | null): boolean {
    if (!fetchedAt) {
      return false;
    }

    const ageMs = Date.now() - fetchedAt.getTime();
    return ageMs < this.cacheTtlSeconds * 1000;
  }

  private normalizeTicker(ticker: string): string {
    const normalized = ticker?.trim().toUpperCase();
    if (!normalized) {
      throw new NotFoundException("Ticker is required");
    }
    return normalized;
  }

  private rankResults(stocks: StockRow[], query?: string): StockRow[] {
    const normalized = query?.trim().toUpperCase();
    if (!normalized) {
      return stocks;
    }

    return [...stocks].sort((left, right) => {
      const leftExact = left.ticker === normalized ? 0 : 1;
      const rightExact = right.ticker === normalized ? 0 : 1;
      if (leftExact !== rightExact) {
        return leftExact - rightExact;
      }

      const leftPrefix = left.ticker.startsWith(normalized) ? 0 : 1;
      const rightPrefix = right.ticker.startsWith(normalized) ? 0 : 1;
      if (leftPrefix !== rightPrefix) {
        return leftPrefix - rightPrefix;
      }

      return left.ticker.localeCompare(right.ticker);
    });
  }

  private toProfile = (stock: StockRow): StockProfile => ({
    ticker: stock.ticker,
    name: stock.name,
    exchange: stock.exchange,
    sector: stock.sector,
    price: Number(stock.price ?? 0),
    changePercent: Number(stock.change_percent ?? 0),
    classification: "HOLD",
    marketCap: Number(stock.market_cap ?? 0),
    peRatio: Number(stock.pe_ratio ?? 0),
    revenueGrowth: 0,
    grossMargin: Number(stock.gross_margin ?? 0),
    modelVersion: "baseline-v0",
    confidence: 0.66,
    topFeatures: ["revenue_growth", "gross_margin", "price_momentum"]
  });

  private toSummary = (stock: StockRow) => {
    const { ticker, name, exchange, sector } = stock;
    return {
      ticker,
      name,
      exchange,
      sector,
      price: Number(stock.price ?? 0),
      changePercent: Number(stock.change_percent ?? 0),
      classification: "HOLD" as const
    };
  };
}
