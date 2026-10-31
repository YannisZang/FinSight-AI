import { Injectable, ServiceUnavailableException } from "@nestjs/common";
import { readRootEnvValue } from "../config/load-env";

export interface AlphaVantageSearchMatch {
  symbol: string;
  name: string;
  exchange: string;
}

export interface AlphaVantageQuote {
  ticker: string;
  open: number;
  high: number;
  low: number;
  price: number;
  previousClose: number;
  change: number;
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
  ebitda: number;
  peRatio: number;
  pegRatio: number;
  bookValue: number;
  dividendPerShare: number;
  revenue: number | null;
  grossProfit: number | null;
  grossMargin: number;
  eps: number;
  revenuePerShareTtm: number;
  dividendYield: number;
  dilutedEpsTtm: number;
  beta: number;
  profitMargin: number;
  operatingMargin: number;
  returnOnEquity: number;
  returnOnAssets: number;
  quarterlyRevenueGrowth: number;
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
  sharesOutstanding: number | null;
  sharesFloat: number | null;
  percentInsiders: number;
  percentInstitutions: number;
  dividendDate: string | null;
  exDividendDate: string | null;
}

export interface AlphaVantageNewsArticle {
  title: string;
  summary: string;
  source: string;
  url: string;
  publishedAt: string | null;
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
      open: parseNumber(quote["02. open"]),
      high: parseNumber(quote["03. high"]),
      low: parseNumber(quote["04. low"]),
      price: parseNumber(quote["05. price"]),
      previousClose: parseNumber(quote["08. previous close"]),
      change: parseNumber(quote["09. change"]),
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
      ebitda: parseNumber(data.EBITDA),
      peRatio: parseNumber(data.PERatio),
      pegRatio: parseNumber(data.PEGRatio),
      bookValue: parseNumber(data.BookValue),
      dividendPerShare: parseNumber(data.DividendPerShare),
      revenue,
      grossProfit,
      grossMargin,
      eps: parseNumber(data.EPS),
      revenuePerShareTtm: parseNumber(data.RevenuePerShareTTM),
      dividendYield: parseNumber(data.DividendYield),
      dilutedEpsTtm: parseNumber(data.DilutedEPSTTM),
      beta: parseNumber(data.Beta),
      profitMargin: parseNumber(data.ProfitMargin),
      operatingMargin: parseNumber(data.OperatingMarginTTM),
      returnOnEquity: parseNumber(data.ReturnOnEquityTTM),
      returnOnAssets: parseNumber(data.ReturnOnAssetsTTM),
      quarterlyRevenueGrowth: parseNumber(data.QuarterlyRevenueGrowthYOY),
      quarterlyEarningsGrowth: parseNumber(data.QuarterlyEarningsGrowthYOY),
      analystTargetPrice: parseNumber(data.AnalystTargetPrice),
      analystRatingStrongBuy: parseNumber(data.AnalystRatingStrongBuy),
      analystRatingBuy: parseNumber(data.AnalystRatingBuy),
      analystRatingHold: parseNumber(data.AnalystRatingHold),
      analystRatingSell: parseNumber(data.AnalystRatingSell),
      analystRatingStrongSell: parseNumber(data.AnalystRatingStrongSell),
      trailingPe: parseNumber(data.TrailingPE),
      forwardPe: parseNumber(data.ForwardPE),
      priceToSalesRatioTtm: parseNumber(data.PriceToSalesRatioTTM),
      priceToBookRatio: parseNumber(data.PriceToBookRatio),
      evToRevenue: parseNumber(data.EVToRevenue),
      evToEbitda: parseNumber(data.EVToEBITDA),
      week52High: parseNumber(data["52WeekHigh"]),
      week52Low: parseNumber(data["52WeekLow"]),
      movingAverage50Day: parseNumber(data["50DayMovingAverage"]),
      movingAverage200Day: parseNumber(data["200DayMovingAverage"]),
      sharesOutstanding: parseNullableNumber(data.SharesOutstanding),
      sharesFloat: parseNullableNumber(data.SharesFloat),
      percentInsiders: parseNumber(data.PercentInsiders),
      percentInstitutions: parseNumber(data.PercentInstitutions),
      dividendDate: parseDate(data.DividendDate),
      exDividendDate: parseDate(data.ExDividendDate)
    };
  }

  async searchCompanyNews(ticker: string, days = 30, limit = 8): Promise<AlphaVantageNewsArticle[]> {
    const from = new Date(Date.now() - clamp(days, 1, 30) * 86_400_000);
    const data = await this.request<Record<string, unknown>>({
      function: "NEWS_SENTIMENT",
      tickers: ticker.toUpperCase(),
      time_from: toAlphaVantageTime(from),
      sort: "LATEST",
      limit: String(clamp(limit, 1, 50))
    });

    const feed = Array.isArray(data.feed) ? data.feed : [];
    return feed
      .map((value) => value as Record<string, unknown>)
      .map((article) => ({
        title: String(article.title ?? "").trim(),
        summary: String(article.summary ?? "").trim(),
        source: String(article.source ?? "Unknown publisher").trim(),
        url: normalizeHttpUrl(article.url),
        publishedAt: parseAlphaVantageTime(article.time_published)
      }))
      .filter((article) => article.title && article.url)
      .slice(0, clamp(limit, 1, 8));
  }

  private async request<T>(params: Record<string, string>): Promise<T> {
    const apiKey = readRootEnvValue("ALPHA_VANTAGE_API_KEY");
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

function parseDate(value: string | undefined): string | null {
  if (!value || value === "None") {
    return null;
  }

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : value;
}

function toAlphaVantageTime(value: Date): string {
  return value.toISOString().replace(/[-:]/g, "").slice(0, 13);
}

function parseAlphaVantageTime(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{8}T\d{6}$/.test(value)) {
    return null;
  }
  const iso = `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15)}Z`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

function normalizeHttpUrl(value: unknown): string {
  if (typeof value !== "string") {
    return "";
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}
