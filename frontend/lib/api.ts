export interface StockSummary {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  price: number;
  changePercent: number;
  classification: "BUY" | "HOLD" | "WATCH" | "AVOID";
}

export interface StockProfile extends StockSummary {
  marketCap: number;
  peRatio: number;
  revenueGrowth: number;
  grossMargin: number;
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
  summary: string;
  risks: string[];
  catalysts: string[];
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
