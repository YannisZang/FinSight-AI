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
    await this.db.query(
      `
      INSERT INTO stock_prices (
        id,
        stock_id,
        price_date,
        open_price,
        high_price,
        low_price,
        close_price,
        previous_close,
        change_amount,
        change_percent,
        volume
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      ON CONFLICT (stock_id, price_date) DO UPDATE
      SET
        open_price = EXCLUDED.open_price,
        high_price = EXCLUDED.high_price,
        low_price = EXCLUDED.low_price,
        close_price = EXCLUDED.close_price,
        previous_close = EXCLUDED.previous_close,
        change_amount = EXCLUDED.change_amount,
        change_percent = EXCLUDED.change_percent,
        volume = EXCLUDED.volume
      `,
      [
        randomUUID(),
        stockId,
        quote.tradingDay,
        quote.open,
        quote.high,
        quote.low,
        quote.price,
        quote.previousClose,
        quote.change,
        quote.changePercent,
        quote.volume
      ]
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
        gross_profit,
        gross_margin,
        pe_ratio,
        peg_ratio,
        market_cap,
        ebitda,
        eps,
        diluted_eps_ttm,
        revenue_per_share_ttm,
        book_value,
        dividend_per_share,
        dividend_yield,
        beta,
        profit_margin,
        operating_margin,
        return_on_equity,
        return_on_assets,
        quarterly_revenue_growth,
        quarterly_earnings_growth,
        analyst_target_price,
        analyst_rating_strong_buy,
        analyst_rating_buy,
        analyst_rating_hold,
        analyst_rating_sell,
        analyst_rating_strong_sell,
        trailing_pe,
        forward_pe,
        price_to_sales_ratio_ttm,
        price_to_book_ratio,
        ev_to_revenue,
        ev_to_ebitda,
        week_52_high,
        week_52_low,
        moving_average_50_day,
        moving_average_200_day,
        shares_outstanding,
        shares_float,
        percent_insiders,
        percent_institutions,
        dividend_date,
        ex_dividend_date
      )
      VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10,
        $11, $12, $13, $14, $15, $16, $17, $18, $19, $20,
        $21, $22, $23, $24, $25, $26, $27, $28, $29, $30,
        $31, $32, $33, $34, $35, $36, $37, $38, $39, $40,
        $41, $42, $43, $44, $45
      )
      ON CONFLICT (stock_id, period_end) DO UPDATE
      SET
        revenue = EXCLUDED.revenue,
        gross_profit = EXCLUDED.gross_profit,
        gross_margin = EXCLUDED.gross_margin,
        pe_ratio = EXCLUDED.pe_ratio,
        peg_ratio = EXCLUDED.peg_ratio,
        market_cap = EXCLUDED.market_cap,
        ebitda = EXCLUDED.ebitda,
        eps = EXCLUDED.eps,
        diluted_eps_ttm = EXCLUDED.diluted_eps_ttm,
        revenue_per_share_ttm = EXCLUDED.revenue_per_share_ttm,
        book_value = EXCLUDED.book_value,
        dividend_per_share = EXCLUDED.dividend_per_share,
        dividend_yield = EXCLUDED.dividend_yield,
        beta = EXCLUDED.beta,
        profit_margin = EXCLUDED.profit_margin,
        operating_margin = EXCLUDED.operating_margin,
        return_on_equity = EXCLUDED.return_on_equity,
        return_on_assets = EXCLUDED.return_on_assets,
        quarterly_revenue_growth = EXCLUDED.quarterly_revenue_growth,
        quarterly_earnings_growth = EXCLUDED.quarterly_earnings_growth,
        analyst_target_price = EXCLUDED.analyst_target_price,
        analyst_rating_strong_buy = EXCLUDED.analyst_rating_strong_buy,
        analyst_rating_buy = EXCLUDED.analyst_rating_buy,
        analyst_rating_hold = EXCLUDED.analyst_rating_hold,
        analyst_rating_sell = EXCLUDED.analyst_rating_sell,
        analyst_rating_strong_sell = EXCLUDED.analyst_rating_strong_sell,
        trailing_pe = EXCLUDED.trailing_pe,
        forward_pe = EXCLUDED.forward_pe,
        price_to_sales_ratio_ttm = EXCLUDED.price_to_sales_ratio_ttm,
        price_to_book_ratio = EXCLUDED.price_to_book_ratio,
        ev_to_revenue = EXCLUDED.ev_to_revenue,
        ev_to_ebitda = EXCLUDED.ev_to_ebitda,
        week_52_high = EXCLUDED.week_52_high,
        week_52_low = EXCLUDED.week_52_low,
        moving_average_50_day = EXCLUDED.moving_average_50_day,
        moving_average_200_day = EXCLUDED.moving_average_200_day,
        shares_outstanding = EXCLUDED.shares_outstanding,
        shares_float = EXCLUDED.shares_float,
        percent_insiders = EXCLUDED.percent_insiders,
        percent_institutions = EXCLUDED.percent_institutions,
        dividend_date = EXCLUDED.dividend_date,
        ex_dividend_date = EXCLUDED.ex_dividend_date
      `,
      [
        randomUUID(),
        stockId,
        periodEnd,
        overview.revenue,
        overview.grossProfit,
        overview.grossMargin,
        overview.peRatio,
        overview.pegRatio,
        overview.marketCap,
        overview.ebitda,
        overview.eps,
        overview.dilutedEpsTtm,
        overview.revenuePerShareTtm,
        overview.bookValue,
        overview.dividendPerShare,
        overview.dividendYield,
        overview.beta,
        overview.profitMargin,
        overview.operatingMargin,
        overview.returnOnEquity,
        overview.returnOnAssets,
        overview.quarterlyRevenueGrowth,
        overview.quarterlyEarningsGrowth,
        overview.analystTargetPrice,
        overview.analystRatingStrongBuy,
        overview.analystRatingBuy,
        overview.analystRatingHold,
        overview.analystRatingSell,
        overview.analystRatingStrongSell,
        overview.trailingPe,
        overview.forwardPe,
        overview.priceToSalesRatioTtm,
        overview.priceToBookRatio,
        overview.evToRevenue,
        overview.evToEbitda,
        overview.week52High,
        overview.week52Low,
        overview.movingAverage50Day,
        overview.movingAverage200Day,
        overview.sharesOutstanding,
        overview.sharesFloat,
        overview.percentInsiders,
        overview.percentInstitutions,
        overview.dividendDate,
        overview.exDividendDate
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
