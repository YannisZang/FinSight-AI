import { Injectable } from "@nestjs/common";
import { StocksService } from "../stocks/stocks.service";

@Injectable()
export class WatchlistService {
  private readonly tickers = new Set(["AAPL", "MSFT"]);

  constructor(private readonly stocksService: StocksService) {}

  list() {
    return Array.from(this.tickers).map((ticker) => ({
      id: `watchlist-${ticker.toLowerCase()}`,
      ticker,
      addedAt: new Date().toISOString(),
      stock: this.stocksService.getProfile(ticker)
    }));
  }

  add(ticker: string) {
    this.tickers.add(ticker.toUpperCase());
    return this.list();
  }
}
