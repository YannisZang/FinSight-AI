import { Module } from "@nestjs/common";
import { HealthController } from "./health/health.controller";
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
  providers: [StocksService, WatchlistService]
})
export class AppModule {}
