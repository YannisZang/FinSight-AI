import { Body, Controller, Get, Post } from "@nestjs/common";
import { WatchlistService } from "./watchlist.service";

@Controller("watchlist")
export class WatchlistController {
  constructor(private readonly watchlistService: WatchlistService) {}

  @Get()
  list() {
    return this.watchlistService.list();
  }

  @Post()
  add(@Body("ticker") ticker: string) {
    return this.watchlistService.add(ticker);
  }
}
