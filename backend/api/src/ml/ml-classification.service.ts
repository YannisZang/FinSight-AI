import { Injectable, Logger } from "@nestjs/common";

export interface MlClassification {
  ticker: string;
  label: "BUY" | "HOLD" | "WATCH" | "AVOID";
  confidence: number;
  modelVersion: string;
  topFeatures: string[];
  predictedReturn4w: number;
  asOfDate: string;
}

interface MlClassificationResponse {
  ticker: string;
  label: MlClassification["label"];
  confidence: number;
  model_version: string;
  top_features: string[];
  predicted_return_4w: number;
  as_of_date: string;
}

@Injectable()
export class MlClassificationService {
  private readonly logger = new Logger(MlClassificationService.name);
  private readonly baseUrl = (process.env.ML_SERVICE_URL ?? "http://localhost:8000").replace(/\/$/, "");

  async classify(ticker: string): Promise<MlClassification | null> {
    try {
      const response = await fetch(`${this.baseUrl}/stocks/classify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ticker }),
        signal: AbortSignal.timeout(30_000)
      });

      if (!response.ok) {
        this.logger.warn(`ML classification unavailable for ${ticker}: status=${response.status}`);
        return null;
      }

      const value = (await response.json()) as MlClassificationResponse;
      if (!["BUY", "HOLD", "WATCH", "AVOID"].includes(value.label)) {
        return null;
      }

      return {
        ticker: value.ticker,
        label: value.label,
        confidence: clamp(Number(value.confidence), 0, 1),
        modelVersion: value.model_version,
        topFeatures: Array.isArray(value.top_features) ? value.top_features.map(String).slice(0, 5) : [],
        predictedReturn4w: Number(value.predicted_return_4w),
        asOfDate: value.as_of_date
      };
    } catch (error) {
      this.logger.warn(`ML classification unavailable for ${ticker}: ${formatError(error)}`);
      return null;
    }
  }
}

function clamp(value: number, min: number, max: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}

function formatError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
