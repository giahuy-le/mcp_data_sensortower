function parseNumber(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseCsv(value: string | undefined): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export const config = {
  databaseUrl: process.env.DATABASE_URL ?? "",
  pgSslMode: process.env.PGSSLMODE ?? "disable",
  queryTimeoutMs: parseNumber(process.env.QUERY_TIMEOUT_MS, 10_000),
  maxRows: parseNumber(process.env.MAX_ROWS, 200),
  allowedSchemas: parseCsv(process.env.ALLOWED_SCHEMAS),
  allowedTables: parseCsv(process.env.ALLOWED_TABLES),
  mcpHttpHost: process.env.MCP_HTTP_HOST ?? "127.0.0.1",
  mcpHttpPort: parseNumber(process.env.MCP_HTTP_PORT, 3000),
};

export function requireDatabaseUrl(): string {
  if (!config.databaseUrl) {
    throw new Error("Missing DATABASE_URL environment variable.");
  }

  return config.databaseUrl;
}
