import { Body, Controller, Post } from "@nestjs/common";
import { StocksService } from "../stocks/stocks.service";
import { OpenAiNewsService } from "./openai-news.service";
import { ReportCacheService } from "./report-cache.service";
import { AnalysisPoint, AnalysisReport } from "./report.types";

const disclaimer = "Educational analysis only. This is not personalized financial advice.";

@Controller("reports")
export class ReportsController {
  constructor(
    private readonly stocksService: StocksService,
    private readonly openAiNews: OpenAiNewsService,
    private readonly reportCache: ReportCacheService
  ) {}

  @Post("generate")
  async generate(@Body("ticker") ticker = "AAPL"): Promise<AnalysisReport> {
    const normalizedTicker = ticker.trim().toUpperCase();
    const cached = await this.reportCache.get(normalizedTicker);
    if (cached) {
      return { ...cached, newsStatus: cached.newsStatus === "unavailable" ? "unavailable" : "cached" };
    }

    const profileLookup = await this.stocksService.getProfile(normalizedTicker);
    if (!profileLookup.profile) {
      return unavailableProfileReport(normalizedTicker, profileLookup.status);
    }

    const { suggestion, cacheable } = await this.openAiNews.generate(profileLookup.profile);
    const report: AnalysisReport = {
      id: `report-${normalizedTicker.toLowerCase()}-${Date.now()}`,
      ticker: normalizedTicker,
      ...suggestion,
      disclaimer,
      generatedAt: new Date().toISOString()
    };

    if (cacheable) {
      await this.reportCache.set(normalizedTicker, report);
    }
    return report;
  }
}

function unavailableProfileReport(ticker: string, status: string): AnalysisReport {
  const point = (text: string): AnalysisPoint => ({ text, sourceIds: [] });
  return {
    id: `report-${ticker.toLowerCase()}-${Date.now()}`,
    ticker,
    recommendation: "WATCH",
    confidence: 0.3,
    summary: `${ticker} market data is ${status}. Wait for the profile refresh to complete before generating an investment suggestion.`,
    summarySourceIds: [],
    rationale: [point("No complete quote and overview profile is available yet.")],
    risks: [point("Market volatility"), point("This output is not personalized financial advice")],
    catalysts: [point("Fresh market data refresh"), point("Completed stock profile ingestion")],
    newsStatus: "unavailable",
    newsAsOf: null,
    news: [],
    sources: [],
    disclaimer,
    generatedAt: new Date().toISOString()
  };
}
