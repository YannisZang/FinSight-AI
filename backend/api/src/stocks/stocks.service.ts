import { randomUUID } from "node:crypto";
import { Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { DatabaseService } from "../database/database.service";
import {
  AlphaVantageService
} from "../market-data/alpha-vantage.service";
import { MlClassificationService } from "../ml/ml-classification.service";
import { MarketDataQueueService } from "../queue/market-data-queue.service";

export interface StockProfile {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: number;
  priceDate: string | null;
  openPrice: number;
  highPrice: number;
  lowPrice: number;
  previousClose: number;
  changeAmount: number;
  changePercent: number;
  volume: number;
  classification: "BUY" | "HOLD" | "WATCH" | "AVOID";
  marketCap: number;
  ebitda: number;
  peRatio: number;
  pegRatio: number;
  bookValue: number;
  dividendPerShare: number;
  revenue: number;
  grossProfit: number;
  revenueGrowth: number;
  grossMargin: number;
  eps: number;
  dilutedEpsTtm: number;
  revenuePerShareTtm: number;
  dividendYield: number;
  beta: number;
  profitMargin: number;
  operatingMargin: number;
  returnOnEquity: number;
  returnOnAssets: number;
  quarterlyEarningsGrowth: number;
  analystTargetPrice: number;
  analystRatingStrongBuy: number;
  analystRatingBuy: number;
  analystRatingHold: number;
  analystRatingSell: number;
  analystRatingStrongSell: number;
  trailingPe: number;
  forwardPe: number;
  priceToSalesRatioTtm: number;
  priceToBookRatio: number;
  evToRevenue: number;
  evToEbitda: number;
  week52High: number;
  week52Low: number;
  movingAverage50Day: number;
  movingAverage200Day: number;
  sharesOutstanding: number;
  sharesFloat: number;
  percentInsiders: number;
  percentInstitutions: number;
  dividendDate: string | null;
  exDividendDate: string | null;
  modelVersion: string;
  confidence: number;
  topFeatures: string[];
  predictedReturn4w: number | null;
  classificationAsOf: string | null;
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
  price_date: Date | null;
  open_price: string | null;
  high_price: string | null;
  low_price: string | null;
  previous_close: string | null;
  change_amount: string | null;
  change_percent: string | null;
  volume: string | null;
  market_cap: string | null;
  ebitda: string | null;
  pe_ratio: string | null;
  peg_ratio: string | null;
  book_value: string | null;
  dividend_per_share: string | null;
  revenue: string | null;
  gross_profit: string | null;
  gross_margin: string | null;
  eps: string | null;
  diluted_eps_ttm: string | null;
  revenue_per_share_ttm: string | null;
  dividend_yield: string | null;
  beta: string | null;
  profit_margin: string | null;
  operating_margin: string | null;
  return_on_equity: string | null;
  return_on_assets: string | null;
  quarterly_revenue_growth: string | null;
  quarterly_earnings_growth: string | null;
  analyst_target_price: string | null;
  analyst_rating_strong_buy: string | null;
  analyst_rating_buy: string | null;
  analyst_rating_hold: string | null;
  analyst_rating_sell: string | null;
  analyst_rating_strong_sell: string | null;
  trailing_pe: string | null;
  forward_pe: string | null;
  price_to_sales_ratio_ttm: string | null;
  price_to_book_ratio: string | null;
  ev_to_revenue: string | null;
  ev_to_ebitda: string | null;
  week_52_high: string | null;
  week_52_low: string | null;
  moving_average_50_day: string | null;
  moving_average_200_day: string | null;
  shares_outstanding: string | null;
  shares_float: string | null;
  percent_insiders: string | null;
  percent_institutions: string | null;
  dividend_date: Date | null;
  ex_dividend_date: Date | null;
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
    private readonly marketDataQueue: MarketDataQueueService,
    private readonly mlClassification: MlClassificationService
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
        profile: await this.profileFromRow(cached)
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

    if (cached && this.isFresh(cached.fetched_at)) {
      return {
        ticker: normalizedTicker,
        status: "ready",
        profile: await this.profileFromRow(cached)
      };
    }

    const job = await this.enqueueRefresh(normalizedTicker);
    return this.toProfileLookup(normalizedTicker, job, cached);
  }

  private async toProfileLookup(
    ticker: string,
    job: MarketDataJobRow,
    cached: StockRow | null
  ): Promise<StockProfileLookup> {
    if (cached) {
      return {
        ticker,
        status: job.status === "failed" ? "failed" : "stale",
        profile: await this.profileFromRow(cached),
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

  private async profileFromRow(stock: StockRow): Promise<StockProfile> {
    const profile = this.toProfile(stock);
    const classification = await this.mlClassification.classify(stock.ticker);
    if (!classification) {
      return profile;
    }

    return {
      ...profile,
      classification: classification.label,
      modelVersion: classification.modelVersion,
      confidence: classification.confidence,
      topFeatures: classification.topFeatures,
      predictedReturn4w: classification.predictedReturn4w,
      classificationAsOf: classification.asOfDate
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
        sp.price_date,
        sp.open_price,
        sp.high_price,
        sp.low_price,
        sp.previous_close,
        sp.change_amount,
        sp.change_percent,
        sp.volume,
        fm.market_cap,
        fm.ebitda,
        fm.pe_ratio,
        fm.peg_ratio,
        fm.book_value,
        fm.dividend_per_share,
        fm.revenue,
        fm.gross_profit,
        fm.gross_margin,
        fm.eps,
        fm.diluted_eps_ttm,
        fm.revenue_per_share_ttm,
        fm.dividend_yield,
        fm.beta,
        fm.profit_margin,
        fm.operating_margin,
        fm.return_on_equity,
        fm.return_on_assets,
        fm.quarterly_revenue_growth,
        fm.quarterly_earnings_growth,
        fm.analyst_target_price,
        fm.analyst_rating_strong_buy,
        fm.analyst_rating_buy,
        fm.analyst_rating_hold,
        fm.analyst_rating_sell,
        fm.analyst_rating_strong_sell,
        fm.trailing_pe,
        fm.forward_pe,
        fm.price_to_sales_ratio_ttm,
        fm.price_to_book_ratio,
        fm.ev_to_revenue,
        fm.ev_to_ebitda,
        fm.week_52_high,
        fm.week_52_low,
        fm.moving_average_50_day,
        fm.moving_average_200_day,
        fm.shares_outstanding,
        fm.shares_float,
        fm.percent_insiders,
        fm.percent_institutions,
        fm.dividend_date,
        fm.ex_dividend_date,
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
        sp.price_date,
        sp.open_price,
        sp.high_price,
        sp.low_price,
        sp.previous_close,
        sp.change_amount,
        sp.change_percent,
        sp.volume,
        fm.market_cap,
        fm.ebitda,
        fm.pe_ratio,
        fm.peg_ratio,
        fm.book_value,
        fm.dividend_per_share,
        fm.revenue,
        fm.gross_profit,
        fm.gross_margin,
        fm.eps,
        fm.diluted_eps_ttm,
        fm.revenue_per_share_ttm,
        fm.dividend_yield,
        fm.beta,
        fm.profit_margin,
        fm.operating_margin,
        fm.return_on_equity,
        fm.return_on_assets,
        fm.quarterly_revenue_growth,
        fm.quarterly_earnings_growth,
        fm.analyst_target_price,
        fm.analyst_rating_strong_buy,
        fm.analyst_rating_buy,
        fm.analyst_rating_hold,
        fm.analyst_rating_sell,
        fm.analyst_rating_strong_sell,
        fm.trailing_pe,
        fm.forward_pe,
        fm.price_to_sales_ratio_ttm,
        fm.price_to_book_ratio,
        fm.ev_to_revenue,
        fm.ev_to_ebitda,
        fm.week_52_high,
        fm.week_52_low,
        fm.moving_average_50_day,
        fm.moving_average_200_day,
        fm.shares_outstanding,
        fm.shares_float,
        fm.percent_insiders,
        fm.percent_institutions,
        fm.dividend_date,
        fm.ex_dividend_date,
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
    priceDate: stock.price_date?.toISOString().slice(0, 10) ?? null,
    openPrice: Number(stock.open_price ?? 0),
    highPrice: Number(stock.high_price ?? 0),
    lowPrice: Number(stock.low_price ?? 0),
    previousClose: Number(stock.previous_close ?? 0),
    changeAmount: Number(stock.change_amount ?? 0),
    changePercent: Number(stock.change_percent ?? 0),
    volume: Number(stock.volume ?? 0),
    classification: "WATCH",
    marketCap: Number(stock.market_cap ?? 0),
    ebitda: Number(stock.ebitda ?? 0),
    peRatio: Number(stock.pe_ratio ?? 0),
    pegRatio: Number(stock.peg_ratio ?? 0),
    bookValue: Number(stock.book_value ?? 0),
    dividendPerShare: Number(stock.dividend_per_share ?? 0),
    revenue: Number(stock.revenue ?? 0),
    grossProfit: Number(stock.gross_profit ?? 0),
    revenueGrowth: Number(stock.quarterly_revenue_growth ?? 0),
    grossMargin: Number(stock.gross_margin ?? 0),
    eps: Number(stock.eps ?? 0),
    dilutedEpsTtm: Number(stock.diluted_eps_ttm ?? 0),
    revenuePerShareTtm: Number(stock.revenue_per_share_ttm ?? 0),
    dividendYield: Number(stock.dividend_yield ?? 0),
    beta: Number(stock.beta ?? 0),
    profitMargin: Number(stock.profit_margin ?? 0),
    operatingMargin: Number(stock.operating_margin ?? 0),
    returnOnEquity: Number(stock.return_on_equity ?? 0),
    returnOnAssets: Number(stock.return_on_assets ?? 0),
    quarterlyEarningsGrowth: Number(stock.quarterly_earnings_growth ?? 0),
    analystTargetPrice: Number(stock.analyst_target_price ?? 0),
    analystRatingStrongBuy: Number(stock.analyst_rating_strong_buy ?? 0),
    analystRatingBuy: Number(stock.analyst_rating_buy ?? 0),
    analystRatingHold: Number(stock.analyst_rating_hold ?? 0),
    analystRatingSell: Number(stock.analyst_rating_sell ?? 0),
    analystRatingStrongSell: Number(stock.analyst_rating_strong_sell ?? 0),
    trailingPe: Number(stock.trailing_pe ?? 0),
    forwardPe: Number(stock.forward_pe ?? 0),
    priceToSalesRatioTtm: Number(stock.price_to_sales_ratio_ttm ?? 0),
    priceToBookRatio: Number(stock.price_to_book_ratio ?? 0),
    evToRevenue: Number(stock.ev_to_revenue ?? 0),
    evToEbitda: Number(stock.ev_to_ebitda ?? 0),
    week52High: Number(stock.week_52_high ?? 0),
    week52Low: Number(stock.week_52_low ?? 0),
    movingAverage50Day: Number(stock.moving_average_50_day ?? 0),
    movingAverage200Day: Number(stock.moving_average_200_day ?? 0),
    sharesOutstanding: Number(stock.shares_outstanding ?? 0),
    sharesFloat: Number(stock.shares_float ?? 0),
    percentInsiders: Number(stock.percent_insiders ?? 0),
    percentInstitutions: Number(stock.percent_institutions ?? 0),
    dividendDate: stock.dividend_date?.toISOString().slice(0, 10) ?? null,
    exDividendDate: stock.ex_dividend_date?.toISOString().slice(0, 10) ?? null,
    modelVersion: "unavailable",
    confidence: 0.3,
    topFeatures: [],
    predictedReturn4w: null,
    classificationAsOf: null
  });

  private toSummary = (stock: StockRow) => {
    const { ticker, name, exchange, sector } = stock;
    return {
      ticker,
      name,
      exchange,
      sector,
      price: Number(stock.price ?? 0),
      priceDate: stock.price_date?.toISOString().slice(0, 10) ?? null,
      openPrice: Number(stock.open_price ?? 0),
      highPrice: Number(stock.high_price ?? 0),
      lowPrice: Number(stock.low_price ?? 0),
      previousClose: Number(stock.previous_close ?? 0),
      changeAmount: Number(stock.change_amount ?? 0),
      changePercent: Number(stock.change_percent ?? 0),
      volume: Number(stock.volume ?? 0),
      classification: "HOLD" as const
    };
  };
}
