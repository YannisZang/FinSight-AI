import { Injectable, NotFoundException } from "@nestjs/common";

export interface StockProfile {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: number;
  changePercent: number;
  classification: "BUY" | "HOLD" | "WATCH" | "AVOID";
  marketCap: number;
  peRatio: number;
  revenueGrowth: number;
  grossMargin: number;
  modelVersion: string;
  confidence: number;
  topFeatures: string[];
}

const stocks: StockProfile[] = [
  {
    ticker: "AAPL",
    name: "Apple Inc.",
    exchange: "NASDAQ",
    sector: "Technology",
    price: 193.12,
    changePercent: 0.84,
    classification: "HOLD",
    marketCap: 2980000000000,
    peRatio: 29.8,
    revenueGrowth: 0.06,
    grossMargin: 0.46,
    modelVersion: "baseline-v0",
    confidence: 0.72,
    topFeatures: ["gross_margin", "free_cash_flow", "price_momentum"]
  },
  {
    ticker: "MSFT",
    name: "Microsoft Corporation",
    exchange: "NASDAQ",
    sector: "Technology",
    price: 421.7,
    changePercent: 1.22,
    classification: "BUY",
    marketCap: 3130000000000,
    peRatio: 35.1,
    revenueGrowth: 0.14,
    grossMargin: 0.69,
    modelVersion: "baseline-v0",
    confidence: 0.81,
    topFeatures: ["revenue_growth", "gross_margin", "operating_margin"]
  },
  {
    ticker: "JPM",
    name: "JPMorgan Chase & Co.",
    exchange: "NYSE",
    sector: "Financial Services",
    price: 204.59,
    changePercent: -0.31,
    classification: "WATCH",
    marketCap: 589000000000,
    peRatio: 12.4,
    revenueGrowth: 0.09,
    grossMargin: 0.38,
    modelVersion: "baseline-v0",
    confidence: 0.64,
    topFeatures: ["valuation", "credit_quality", "net_interest_income"]
  }
];

@Injectable()
export class StocksService {
  search(query?: string) {
    if (!query) {
      return stocks.map(this.toSummary);
    }

    const normalized = query.toLowerCase();
    return stocks
      .filter((stock) => {
        return (
          stock.ticker.toLowerCase().includes(normalized) ||
          stock.name.toLowerCase().includes(normalized)
        );
      })
      .map(this.toSummary);
  }

  getProfile(ticker: string) {
    const stock = stocks.find((item) => item.ticker === ticker.toUpperCase());
    if (!stock) {
      throw new NotFoundException(`Unknown ticker ${ticker}`);
    }
    return stock;
  }

  classify(ticker: string) {
    const stock = this.getProfile(ticker);
    return {
      ticker: stock.ticker,
      label: stock.classification,
      confidence: stock.confidence,
      modelVersion: stock.modelVersion,
      topFeatures: stock.topFeatures,
      classifiedAt: new Date().toISOString()
    };
  }

  private toSummary(stock: StockProfile) {
    const {
      ticker,
      name,
      exchange,
      sector,
      price,
      changePercent,
      classification
    } = stock;
    return { ticker, name, exchange, sector, price, changePercent, classification };
  }
}
