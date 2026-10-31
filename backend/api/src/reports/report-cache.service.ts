import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { createClient, RedisClientType } from "redis";
import { AnalysisReport } from "./report.types";

@Injectable()
export class ReportCacheService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ReportCacheService.name);
  private readonly redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379/0";
  private readonly client: RedisClientType = createClient({ url: this.redisUrl });
  private readonly ttlSeconds = positiveInteger(process.env.REPORT_CACHE_TTL_SECONDS, 900);

  async onModuleInit() {
    this.client.on("error", (error) => {
      this.logger.warn(`Report cache Redis error: ${formatError(error)}`);
    });

    try {
      await this.client.connect();
    } catch (error) {
      this.logger.warn(`Report cache disabled: ${formatError(error)}`);
    }
  }

  async onModuleDestroy() {
    if (this.client.isOpen) {
      await this.client.quit();
    }
  }

  async get(ticker: string): Promise<AnalysisReport | null> {
    if (!this.client.isReady) {
      return null;
    }

    try {
      const cached = await this.client.get(this.key(ticker));
      return cached ? (JSON.parse(cached) as AnalysisReport) : null;
    } catch (error) {
      this.logger.warn(`Unable to read cached report for ${ticker}: ${formatError(error)}`);
      return null;
    }
  }

  async set(ticker: string, report: AnalysisReport): Promise<void> {
    if (!this.client.isReady) {
      return;
    }

    try {
      await this.client.set(this.key(ticker), JSON.stringify(report), { EX: this.ttlSeconds });
    } catch (error) {
      this.logger.warn(`Unable to cache report for ${ticker}: ${formatError(error)}`);
    }
  }

  private key(ticker: string): string {
    return `analysis-report:${ticker.toUpperCase()}`;
  }
}

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function formatError(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
