import { Injectable } from "@nestjs/common";
import { StocksService } from "../stocks/stocks.service";

@Injectable()
export class WatchlistService {
  private readonly tickers = new Set(["AAPL", "MSFT"]);

  constructor(private readonly stocksService: StocksService) {}

  async list() {
    return Promise.all(Array.from(this.tickers).map(async (ticker) => ({
      id: `watchlist-${ticker.toLowerCase()}`,
      ticker,
      addedAt: new Date().toISOString(),
      marketData: await this.stocksService.getProfile(ticker)
    })));
  }

  async add(ticker: string) {
    this.tickers.add(ticker.toUpperCase());
    return this.list();
  }
}
