export type ClassificationLabel = "BUY" | "HOLD" | "WATCH" | "AVOID";

export interface StockSummary {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: number;
  changePercent: number;
  classification?: ClassificationLabel;
}

export interface StockProfile extends StockSummary {
  marketCap: number;
  peRatio: number;
  revenueGrowth: number;
  grossMargin: number;
  modelVersion?: string;
  confidence?: number;
  topFeatures?: string[];
}

export interface AnalysisReport {
  id: string;
  ticker: string;
  summary: string;
  risks: string[];
  catalysts: string[];
  generatedAt: string;
}

export interface WatchlistItem {
  id: string;
  ticker: string;
  addedAt: string;
  stock: StockSummary;
}
