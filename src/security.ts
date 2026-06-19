const BLOCKED_KEYWORDS = [
  "insert",
  "update",
  "delete",
  "drop",
  "alter",
  "truncate",
  "create",
  "grant",
  "revoke",
  "comment",
  "copy",
  "call",
  "refresh",
  "vacuum",
  "analyze",
  "do",
  "merge",
];

function normalizeSql(sql: string): string {
  return sql.replace(/\s+/g, " ").trim().toLowerCase();
}

export function ensureReadOnlySql(sql: string): void {
  const trimmed = sql.trim();
  const normalized = normalizeSql(trimmed);

  if (!trimmed) {
    throw new Error("SQL must not be empty.");
  }

  if (!/^(select|with)\b/i.test(trimmed)) {
    throw new Error("Only SELECT or WITH queries are allowed.");
  }

  if (trimmed.includes(";")) {
    throw new Error("Semicolons are not allowed. Submit a single statement only.");
  }

  for (const keyword of BLOCKED_KEYWORDS) {
    const pattern = new RegExp(`\\b${keyword}\\b`, "i");
    if (pattern.test(normalized)) {
      throw new Error(`Blocked SQL keyword detected: ${keyword}`);
    }
  }
}

export function clampLimit(limit: number | undefined, fallback: number, hardMax: number): number {
  if (!limit || !Number.isFinite(limit) || limit <= 0) {
    return fallback;
  }

  return Math.min(Math.floor(limit), hardMax);
}
