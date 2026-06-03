import { Injectable, OnModuleDestroy, OnModuleInit, ServiceUnavailableException } from "@nestjs/common";
import { createClient, RedisClientType } from "redis";

export interface MarketDataJobPayload {
  jobId: string;
  ticker: string;
}

@Injectable()
export class MarketDataQueueService implements OnModuleInit, OnModuleDestroy {
  private readonly queueName = "market-data:jobs";
  private readonly redisUrl = process.env.REDIS_URL ?? "redis://localhost:6379/0";
  private readonly client: RedisClientType = createClient({ url: this.redisUrl });

  async onModuleInit() {
    await this.client.connect();
  }

  async onModuleDestroy() {
    if (this.client.isOpen) {
      await this.client.quit();
    }
  }

  async enqueue(payload: MarketDataJobPayload) {
    try {
      await this.client.lPush(this.queueName, JSON.stringify(payload));
    } catch (error) {
      throw new ServiceUnavailableException("Unable to enqueue market data job");
    }
  }
}
