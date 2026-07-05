import { Body, Controller, Logger, Post } from "@nestjs/common";
import { readRootEnvValue } from "../config/load-env";
import { StockProfile } from "../stocks/stocks.service";
import { StocksService } from "../stocks/stocks.service";

type Recommendation = "BUY" | "HOLD" | "WATCH" | "AVOID";

interface InvestmentSuggestion {
  recommendation: Recommendation;
  confidence: number;
  summary: string;
  rationale: string[];
  risks: string[];
  catalysts: string[];
}

@Controller("reports")
export class ReportsController {
  private readonly logger = new Logger(ReportsController.name);

  constructor(private readonly stocksService: StocksService) {}

  @Post("generate")
  async generate(@Body("ticker") ticker = "AAPL") {
    const normalizedTicker = ticker.toUpperCase();
    const profileLookup = await this.stocksService.getProfile(normalizedTicker);
    const stockProfile = profileLookup.profile;

    if (stockProfile) {
      const suggestion = await this.generateInvestmentSuggestion(stockProfile);
      return {
        id: `report-${normalizedTicker.toLowerCase()}-${Date.now()}`,
        ticker: normalizedTicker,
        ...suggestion,
        disclaimer: "Educational analysis only. This is not personalized financial advice.",
        generatedAt: new Date().toISOString()
      };
    }

    return {
      id: `report-${normalizedTicker.toLowerCase()}-${Date.now()}`,
      ticker: normalizedTicker,
      recommendation: "WATCH",
      confidence: 0.3,
      summary: `${normalizedTicker} market data is ${profileLookup.status}. Wait for the profile refresh to complete before generating an investment suggestion.`,
      rationale: ["No complete quote and overview profile is available yet."],
      risks: ["Market volatility", "This output is not personalized financial advice"],
      catalysts: ["Fresh market data refresh", "Completed stock profile ingestion"],
      disclaimer: "Educational analysis only. This is not personalized financial advice.",
      generatedAt: new Date().toISOString()
    };
  }

  private async generateInvestmentSuggestion(profile: StockProfile): Promise<InvestmentSuggestion> {
    const fallback = this.fallbackSuggestion(profile);
    const apiKey = readRootEnvValue("OPENAI_API_KEY");
    if (!apiKey) {
      this.logger.warn(`OpenAI suggestion skipped for ${profile.ticker}: OPENAI_API_KEY is not configured`);
      return fallback;
    }

    try {
      const model = getOpenAIModel();
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json"
        },
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content:
                "You are an equity research assistant. Return JSON only. Provide educational investment analysis, not personalized financial advice. Base the suggestion only on the supplied quote and overview data."
            },
            {
              role: "user",
              content: JSON.stringify({
                task: "Generate an investment suggestion from this stock quote and company overview data.",
                allowedRecommendations: ["BUY", "HOLD", "WATCH", "AVOID"],
                stockProfile: profile
              })
            }
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "investment_suggestion",
              strict: true,
              schema: {
                type: "object",
                additionalProperties: false,
                properties: {
                  recommendation: { type: "string", enum: ["BUY", "HOLD", "WATCH", "AVOID"] },
                  confidence: { type: "number", minimum: 0, maximum: 1 },
                  summary: { type: "string" },
                  rationale: {
                    type: "array",
                    minItems: 2,
                    maxItems: 5,
                    items: { type: "string" }
                  },
                  risks: {
                    type: "array",
                    minItems: 2,
                    maxItems: 5,
                    items: { type: "string" }
                  },
                  catalysts: {
                    type: "array",
                    minItems: 1,
                    maxItems: 5,
                    items: { type: "string" }
                  }
                },
                required: ["recommendation", "confidence", "summary", "rationale", "risks", "catalysts"]
              }
            }
          }
        })
      });

      if (!response.ok) {
        const errorBody = await safeResponseText(response);
        this.logger.warn(
          `OpenAI suggestion failed for ${profile.ticker}: status=${response.status} model=${model} body=${errorBody}`
        );
        return fallback;
      }

      const completion = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = completion.choices?.[0]?.message?.content;
      if (!content) {
        this.logger.warn(`OpenAI suggestion failed for ${profile.ticker}: empty completion content`);
        return fallback;
      }

      try {
        return this.normalizeSuggestion(JSON.parse(content), fallback);
      } catch (error) {
        this.logger.warn(
          `OpenAI suggestion failed for ${profile.ticker}: invalid JSON content; ${formatError(error)}`
        );
        return fallback;
      }
    } catch (error) {
      this.logger.warn(`OpenAI suggestion failed for ${profile.ticker}: ${formatError(error)}`);
      return fallback;
    }
  }

  private normalizeSuggestion(value: unknown, fallback: InvestmentSuggestion): InvestmentSuggestion {
    const suggestion = value as Partial<InvestmentSuggestion>;
    if (!["BUY", "HOLD", "WATCH", "AVOID"].includes(String(suggestion.recommendation))) {
      return fallback;
    }

    return {
      recommendation: suggestion.recommendation as Recommendation,
      confidence: clamp(Number(suggestion.confidence), 0, 1),
      summary: String(suggestion.summary || fallback.summary),
      rationale: toStringList(suggestion.rationale, fallback.rationale),
      risks: toStringList(suggestion.risks, fallback.risks),
      catalysts: toStringList(suggestion.catalysts, fallback.catalysts)
    };
  }

  private fallbackSuggestion(profile: StockProfile): InvestmentSuggestion {
    return {
      recommendation: profile.classification,
      confidence: profile.confidence,
      summary: `${profile.ticker} is classified as ${profile.classification} from the baseline model using cached quote and overview data. Set OPENAI_API_KEY to generate a richer LLM investment suggestion.`,
      rationale: [
        `Latest price is ${profile.price} with ${profile.changePercent.toFixed(2)}% daily change.`,
        `Market cap is ${profile.marketCap}, trailing P/E is ${profile.trailingPe}, and profit margin is ${(profile.profitMargin * 100).toFixed(1)}%.`
      ],
      risks: ["Market conditions can change quickly", "This analysis is not personalized financial advice"],
      catalysts: ["Updated earnings growth", "Analyst target price revisions", "Improved revenue or margin trends"]
    };
  }
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.min(max, Math.max(min, value));
}

function toStringList(value: unknown, fallback: string[]): string[] {
  if (!Array.isArray(value)) {
    return fallback;
  }

  const items = value.map((item) => String(item)).filter(Boolean).slice(0, 5);
  return items.length > 0 ? items : fallback;
}

function getOpenAIModel(): string {
  const configured = process.env.OPENAI_MODEL?.trim();
  if (configured && /^[a-z0-9][a-z0-9._-]*$/.test(configured)) {
    return configured;
  }

  return "gpt-4o-mini";
}

async function safeResponseText(response: Response): Promise<string> {
  try {
    return truncate(await response.text(), 1000);
  } catch (error) {
    return `unable to read error body: ${formatError(error)}`;
  }
}

function formatError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }

  return String(error);
}

function truncate(value: string, maxLength: number): string {
  return value.length > maxLength ? `${value.slice(0, maxLength)}...` : value;
}
