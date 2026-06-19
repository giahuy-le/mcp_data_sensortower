import { Pool, type PoolConfig, type QueryResultRow } from "pg";
import { config, requireDatabaseUrl } from "./config.js";

let pool: Pool | null = null;

function createPool(): Pool {
  const connectionString = requireDatabaseUrl();
  const ssl =
    config.pgSslMode === "require"
      ? {
          rejectUnauthorized: false,
        }
      : undefined;

  const poolConfig: PoolConfig = {
    connectionString,
    ssl,
    statement_timeout: config.queryTimeoutMs,
    query_timeout: config.queryTimeoutMs,
  };

  return new Pool(poolConfig);
}

export function getPool(): Pool {
  if (!pool) {
    pool = createPool();
  }

  return pool;
}

export async function testConnection(): Promise<{ now: string; version: string; currentDatabase: string }> {
  const result = await getPool().query<{
    now: string;
    version: string;
    current_database: string;
  }>("select now()::text as now, version() as version, current_database() as current_database");

  const row = result.rows[0];
  return {
    now: row.now,
    version: row.version,
    currentDatabase: row.current_database,
  };
}

export async function runQuery<T extends QueryResultRow>(sql: string, values: unknown[] = []): Promise<T[]> {
  const result = await getPool().query<T>(sql, values);
  return result.rows;
}
