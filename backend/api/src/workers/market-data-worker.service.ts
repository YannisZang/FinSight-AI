import { randomUUID } from "node:crypto";
import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { createClient, RedisClientType } from "redis";
import { DatabaseService } from "../database/database.service";
import {
  AlphaVantageOverview,
  AlphaVantageQuote,
  AlphaVantageService
} from "../market-data/alpha-vantage.service";

interface MarketDataJobPayload {
  jobId: string;
  ticker: string;
}

@Injectable()
export class MarketDataWorkerService implements OnModuleInit, OnModuleDestroy {
  private readonly queueName = "market-data:jobs";
  private readonly redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379/0";
  private readonly client: RedisClientType = createClient({ url: this.redisUrl });
  private running = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly alphaVantage: AlphaVantageService
  ) {}

  async onModuleInit() {
    await this.client.connect();
    this.running = true;
    void this.consumeJobs();
  }

  async onModuleDestroy() {
    this.running = false;
    if (this.client.isOpen) {
      await this.client.quit();
    }
  }

  private async consumeJobs() {
    while (this.running) {
      try {
        const item = await this.client.brPop(this.queueName, 0);
        if (!item) {
          continue;
        }

        const payload = JSON.parse(item.element) as MarketDataJobPayload;
        await this.processJob(payload.jobId, payload.ticker.toUpperCase());
      } catch (error) {
        if (this.running) {
          console.error("market data worker error", error);
        }
      }
    }
  }

  private async processJob(jobId: string, ticker: string) {
    await this.markJobProcessing(jobId);

    try {
      const quote = await this.alphaVantage.getQuote(ticker);
      await delay(1100);
      const overview = await this.alphaVantage.getOverview(ticker);

      const stockId = await this.upsertStock(overview);
      await this.upsertQuote(stockId, quote);
      await this.upsertMetrics(stockId, quote.tradingDay, overview);
      await this.markFetched(ticker);
      await this.markJobCompleted(jobId);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.markJobFailed(jobId, message);
      throw error;
    }
  }

  private async markJobProcessing(jobId: string) {
    await this.db.query(
      `
      UPDATE market_data_jobs
      SET status = 'processing', started_at = now(), updated_at = now(), error = NULL
      WHERE id = $1
      `,
      [jobId]
    );
  }

  private async markJobCompleted(jobId: string) {
    await this.db.query(
      `
      UPDATE market_data_jobs
      SET status = 'completed', completed_at = now(), updated_at = now(), error = NULL
      WHERE id = $1
      `,
      [jobId]
    );
  }

  private async markJobFailed(jobId: string, error: string) {
    await this.db.query(
      `
      UPDATE market_data_jobs
      SET status = 'failed', completed_at = now(), updated_at = now(), error = $2
      WHERE id = $1
      `,
      [jobId, error.slice(0, 1000)]
    );
  }

  private async upsertStock(overview: AlphaVantageOverview): Promise<string> {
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
      [randomUUID(), overview.ticker, overview.name, overview.exchange, overview.sector]
    );

    return result.rows[0].id;
  }

  private async upsertQuote(stockId: string, quote: AlphaVantageQuote) {
    const openPrice = quote.changePercent === -100 ? null : quote.price / (1 + quote.changePercent / 100);

    await this.db.query(
      `
      INSERT INTO stock_prices (
        id,
        stock_id,
        price_date,
        open_price,
        close_price,
        volume
      )
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (stock_id, price_date) DO UPDATE
      SET
        open_price = EXCLUDED.open_price,
        close_price = EXCLUDED.close_price,
        volume = EXCLUDED.volume
      `,
      [randomUUID(), stockId, quote.tradingDay, openPrice, quote.price, quote.volume]
    );
  }

  private async upsertMetrics(stockId: string, periodEnd: string, overview: AlphaVantageOverview) {
    await this.db.query(
      `
      INSERT INTO financial_metrics (
        id,
        stock_id,
        period_end,
        revenue,
        gross_margin,
        pe_ratio,
        market_cap
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (stock_id, period_end) DO UPDATE
      SET
        revenue = EXCLUDED.revenue,
        gross_margin = EXCLUDED.gross_margin,
        pe_ratio = EXCLUDED.pe_ratio,
        market_cap = EXCLUDED.market_cap
      `,
      [
        randomUUID(),
        stockId,
        periodEnd,
        overview.revenue,
        overview.grossMargin,
        overview.peRatio,
        overview.marketCap
      ]
    );
  }

  private async markFetched(ticker: string) {
    await this.db.query(
      `
      INSERT INTO market_data_cache (ticker, fetched_at)
      VALUES ($1, now())
      ON CONFLICT (ticker) DO UPDATE
      SET fetched_at = EXCLUDED.fetched_at
      `,
      [ticker]
    );
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
