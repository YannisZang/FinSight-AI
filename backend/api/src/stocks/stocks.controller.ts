import { Body, Controller, Get, Param, Post, Query } from "@nestjs/common";
import { StocksService } from "./stocks.service";

@Controller("stocks")
export class StocksController {
  constructor(private readonly stocksService: StocksService) {}

  @Get()
  search(@Query("q") query?: string) {
    return this.stocksService.search(query);
  }

  @Get(":ticker")
  getStock(@Param("ticker") ticker: string) {
    return this.stocksService.getProfile(ticker);
  }

  @Get(":ticker/profile")
  getProfile(@Param("ticker") ticker: string) {
    return this.stocksService.getProfile(ticker);
  }

  @Post(":ticker/refresh")
  refreshProfile(@Param("ticker") ticker: string) {
    return this.stocksService.refreshProfile(ticker);
  }

  @Post("classify")
  classify(@Body("ticker") ticker: string) {
    return this.stocksService.classify(ticker);
  }
}
