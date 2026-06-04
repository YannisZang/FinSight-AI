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
  classification: "BUY" | "HOLD" | "WATCH" | "AVOID";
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
  modelVersion: string;
  confidence: number;
  topFeatures: string[];
}

export interface StockProfileLookup {
  ticker: string;
  status: "ready" | "stale" | "queued" | "refreshing" | "failed";
  profile?: StockProfile;
  jobId?: string;
  error?: string;
}

export interface AnalysisReport {
  id: string;
  ticker: string;
  recommendation: "BUY" | "HOLD" | "WATCH" | "AVOID";
  confidence: number;
  summary: string;
  rationale: string[];
  risks: string[];
  catalysts: string[];
  disclaimer: string;
  generatedAt: string;
}

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, {
    ...init,
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      ...init?.headers
    }
  });

  if (!response.ok) {
    let message = `API request failed: ${response.status}`;
    try {
      const body = (await response.json()) as { message?: string };
      message = body.message ?? message;
    } catch {
      // Keep the status-based message when the server does not return JSON.
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export function searchStocks(query = "") {
  const suffix = query ? `?q=${encodeURIComponent(query)}` : "";
  return request<StockSummary[]>(`/stocks${suffix}`);
}

export function getStockProfile(ticker: string) {
  return request<StockProfileLookup>(`/stocks/${ticker}/profile`);
}

export function refreshStockProfile(ticker: string) {
  return request<StockProfileLookup>(`/stocks/${ticker}/refresh`, {
    method: "POST"
  });
}

export function generateReport(ticker: string) {
  return request<AnalysisReport>("/reports/generate", {
    method: "POST",
    body: JSON.stringify({ ticker })
  });
}
