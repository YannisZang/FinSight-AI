import { Injectable, ServiceUnavailableException } from "@nestjs/common";

export interface AlphaVantageSearchMatch {
  symbol: string;
  name: string;
  exchange: string;
}

export interface AlphaVantageQuote {
  ticker: string;
  price: number;
  changePercent: number;
  tradingDay: string;
  volume: number | null;
}

export interface AlphaVantageOverview {
  ticker: string;
  name: string;
  exchange: string;
  sector: string;
  marketCap: number;
  peRatio: number;
  revenue: number | null;
  grossMargin: number;
}

@Injectable()
export class AlphaVantageService {
  private readonly baseUrl = "https://www.alphavantage.co/query";

  async searchSymbols(query: string): Promise<AlphaVantageSearchMatch[]> {
    const data = await this.request<Record<string, unknown>>({
      function: "SYMBOL_SEARCH",
      keywords: query
    });

    const matches = Array.isArray(data.bestMatches) ? data.bestMatches : [];

    return matches
      .map((match) => {
        const item = match as Record<string, string>;
        return {
          symbol: item["1. symbol"]?.toUpperCase() ?? "",
          name: item["2. name"] ?? "",
          exchange: item["4. region"] ?? item["3. type"] ?? "Unknown"
        };
      })
      .filter((match) => match.symbol && match.name)
      .slice(0, 8);
  }

  async getQuote(ticker: string): Promise<AlphaVantageQuote> {
    const data = await this.request<Record<string, unknown>>({
      function: "GLOBAL_QUOTE",
      symbol: ticker
    });

    const quote = data["Global Quote"] as Record<string, string> | undefined;
    if (!quote || Object.keys(quote).length === 0) {
      throw new ServiceUnavailableException(`Alpha Vantage returned no quote for ${ticker}`);
    }

    return {
      ticker: (quote["01. symbol"] ?? ticker).toUpperCase(),
      price: parseNumber(quote["05. price"]),
      changePercent: parsePercent(quote["10. change percent"]),
      tradingDay: quote["07. latest trading day"] ?? new Date().toISOString().slice(0, 10),
      volume: parseNullableNumber(quote["06. volume"])
    };
  }

  async getOverview(ticker: string): Promise<AlphaVantageOverview> {
    const data = await this.request<Record<string, string>>({
      function: "OVERVIEW",
      symbol: ticker
    });

    if (!data.Symbol && !data.Name) {
      throw new ServiceUnavailableException(`Alpha Vantage returned no overview for ${ticker}`);
    }

    const revenue = parseNullableNumber(data.RevenueTTM);
    const grossProfit = parseNullableNumber(data.GrossProfitTTM);
    const grossMargin =
      revenue && grossProfit !== null && revenue > 0 ? grossProfit / revenue : parseNumber(data.GrossMarginTTM);

    return {
      ticker: (data.Symbol ?? ticker).toUpperCase(),
      name: data.Name || ticker.toUpperCase(),
      exchange: data.Exchange || "Unknown",
      sector: data.Sector || "Unknown",
      marketCap: parseNumber(data.MarketCapitalization),
      peRatio: parseNumber(data.PERatio),
      revenue,
      grossMargin
    };
  }

  private async request<T>(params: Record<string, string>): Promise<T> {
    const apiKey = process.env.ALPHA_VANTAGE_API_KEY;
    if (!apiKey) {
      throw new ServiceUnavailableException("ALPHA_VANTAGE_API_KEY is not configured");
    }

    const url = new URL(this.baseUrl);
    for (const [key, value] of Object.entries({ ...params, apikey: apiKey })) {
      url.searchParams.set(key, value);
    }

    const response = await fetch(url);
    if (!response.ok) {
      throw new ServiceUnavailableException(`Alpha Vantage request failed: ${response.status}`);
    }

    const data = (await response.json()) as Record<string, unknown>;
    if (typeof data.Note === "string" || typeof data.Information === "string") {
      throw new ServiceUnavailableException(data.Note ?? data.Information);
    }

    if (typeof data["Error Message"] === "string") {
      throw new ServiceUnavailableException(data["Error Message"]);
    }

    return data as T;
  }
}

function parseNumber(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function parseNullableNumber(value: string | undefined): number | null {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function parsePercent(value: string | undefined): number {
  return parseNumber(value?.replace("%", ""));
}
