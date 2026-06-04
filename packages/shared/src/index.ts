export type ClassificationLabel = "BUY" | "HOLD" | "WATCH" | "AVOID";

export interface StockSummary {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: number;
  priceDate?: string | null;
  openPrice?: number;
  highPrice?: number;
  lowPrice?: number;
  previousClose?: number;
  changeAmount?: number;
  changePercent: number;
  volume?: number;
  classification?: ClassificationLabel;
}

export interface StockProfile extends StockSummary {
  marketCap: number;
  ebitda: number;
  peRatio: number;
  pegRatio: number;
  bookValue: number;
  dividendPerShare: number;
  revenue: number;
  grossProfit: number;
  revenueGrowth: number;
  grossMargin: number;
  eps: number;
  dilutedEpsTtm: number;
  revenuePerShareTtm: number;
  dividendYield: number;
  beta: number;
  profitMargin: number;
  operatingMargin: number;
  returnOnEquity: number;
  returnOnAssets: number;
  quarterlyEarningsGrowth: number;
  analystTargetPrice: number;
  analystRatingStrongBuy: number;
  analystRatingBuy: number;
  analystRatingHold: number;
  analystRatingSell: number;
  analystRatingStrongSell: number;
  trailingPe: number;
  forwardPe: number;
  priceToSalesRatioTtm: number;
  priceToBookRatio: number;
  evToRevenue: number;
  evToEbitda: number;
  week52High: number;
  week52Low: number;
  movingAverage50Day: number;
  movingAverage200Day: number;
  sharesOutstanding: number;
  sharesFloat: number;
  percentInsiders: number;
  percentInstitutions: number;
  dividendDate: string | null;
  exDividendDate: string | null;
  modelVersion?: string;
  confidence?: number;
  topFeatures?: string[];
}

export interface AnalysisReport {
  id: string;
  ticker: string;
  recommendation: ClassificationLabel;
  confidence: number;
  summary: string;
  rationale: string[];
  risks: string[];
  catalysts: string[];
  disclaimer: string;
  generatedAt: string;
}

export interface WatchlistItem {
  id: string;
  ticker: string;
  addedAt: string;
  stock: StockSummary;
}
