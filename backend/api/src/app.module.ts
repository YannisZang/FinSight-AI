import { Module } from "@nestjs/common";
import { DatabaseService } from "./database/database.service";
import { HealthController } from "./health/health.controller";
import { AlphaVantageService } from "./market-data/alpha-vantage.service";
import { PortfolioController } from "./portfolio/portfolio.controller";
import { MarketDataQueueService } from "./queue/market-data-queue.service";
import { ReportsController } from "./reports/reports.controller";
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
    StocksService,
    WatchlistService
  ]
})
export class AppModule {}
