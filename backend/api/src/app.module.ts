import { Module } from "@nestjs/common";
import { DatabaseService } from "./database/database.service";
import { HealthController } from "./health/health.controller";
import { AlphaVantageService } from "./market-data/alpha-vantage.service";
import { PortfolioController } from "./portfolio/portfolio.controller";
import { ReportsController } from "./reports/reports.controller";
import { StocksController } from "./stocks/stocks.controller";
import { StocksService } from "./stocks/stocks.service";
import { WatchlistController } from "./watchlist/watchlist.controller";
import { WatchlistService } from "./watchlist/watchlist.service";

@Module({
  controllers: [
    HealthController,
    PortfolioController,
    ReportsController,
    StocksController,
    WatchlistController
  ],
  providers: [AlphaVantageService, DatabaseService, StocksService, WatchlistService]
})
export class AppModule {}
