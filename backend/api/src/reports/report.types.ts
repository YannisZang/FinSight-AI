export type Recommendation = "BUY" | "HOLD" | "WATCH" | "AVOID";
export type NewsStatus = "fresh" | "cached" | "unavailable";
export type NewsImpact = "positive" | "negative" | "neutral" | "mixed";

export interface ReportSource {
  id: string;
  title: string;
  publisher: string;
  url: string;
}

export interface AnalysisPoint {
  text: string;
  sourceIds: string[];
}

export interface NewsEvidence {
  id: string;
  headline: string;
  summary: string;
  publishedAt: string | null;
  eventDate: string | null;
  impact: NewsImpact;
  sourceIds: string[];
}

export interface InvestmentSuggestion {
  recommendation: Recommendation;
  confidence: number;
  summary: string;
  summarySourceIds: string[];
  rationale: AnalysisPoint[];
  risks: AnalysisPoint[];
  catalysts: AnalysisPoint[];
  newsStatus: NewsStatus;
  newsAsOf: string | null;
  news: NewsEvidence[];
  sources: ReportSource[];
}

export interface AnalysisReport extends InvestmentSuggestion {
  id: string;
  ticker: string;
  disclaimer: string;
  generatedAt: string;
}
