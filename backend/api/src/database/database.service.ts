import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Pool, QueryResult, QueryResultRow } from "pg";

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const connectionString =
      process.env.DATABASE_URL ?? "postgresql://finance:finance@localhost:5432/finance";

    this.pool = new Pool({ connectionString });
  }

  async onModuleInit() {
    await this.query(`
      CREATE TABLE IF NOT EXISTS market_data_cache (
        ticker TEXT PRIMARY KEY,
        fetched_at TIMESTAMPTZ NOT NULL
      )
    `);
  }

  async onModuleDestroy() {
    await this.pool.end();
  }

  query<T extends QueryResultRow = QueryResultRow>(
    text: string,
    params?: unknown[]
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }
}
