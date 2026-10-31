import { Module } from "@nestjs/common";
import { DatabaseService } from "./database/database.service";
import { HealthController } from "./health/health.controller";
import { AlphaVantageService } from "./market-data/alpha-vantage.service";
import { MlClassificationService } from "./ml/ml-classification.service";
import { PortfolioController } from "./portfolio/portfolio.controller";
import { MarketDataQueueService } from "./queue/market-data-queue.service";
import { ReportsController } from "./reports/reports.controller";
import { OpenAiNewsService } from "./reports/openai-news.service";
import { ReportCacheService } from "./reports/report-cache.service";
import { StocksController } from "./stocks/stocks.controller";
import { StocksService } from "./stocks/stocks.service";
import { WatchlistController } from "./watchlist/watchlist.controller";
import { WatchlistService } from "./watchlist/watchlist.service";
import { MarketDataWorkerService } from "./workers/market-data-worker.service";

@Module({
  controllers: [
    HealthController,
    PortfolioController,
    ReportsController,
    StocksController,
    WatchlistController
  ],
  providers: [
    AlphaVantageService,
    DatabaseService,
    MarketDataQueueService,
    MarketDataWorkerService,
    MlClassificationService,
    OpenAiNewsService,
    ReportCacheService,
    StocksService,
    WatchlistService
  ]
})
export class AppModule {}
