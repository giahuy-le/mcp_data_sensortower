import { z } from "zod";
import { config } from "./config.js";
import { runQuery, testConnection } from "./db.js";
import { clampLimit, ensureReadOnlySql } from "./security.js";

const listTablesSchema = z.object({
  schema: z.string().optional(),
});

const describeTableSchema = z.object({
  schema: z.string().min(1),
  table: z.string().min(1),
});

const executeSqlSchema = z.object({
  sql: z.string().min(1),
  limit: z.number().int().positive().optional(),
});

const getTopGamesByRevenueSchema = z.object({
  year: z.number().int().min(2010).max(2100),
  month: z.number().int().min(1).max(12).optional(),
  limit: z.number().int().positive().optional(),
});

const getGameRevenueByYearSchema = z.object({
  unifiedAppId: z.string().min(1).optional(),
  gameName: z.string().min(1).optional(),
  appId: z.union([z.string().min(1), z.number().int().positive()]).optional(),
}).refine((value) => Boolean(value.unifiedAppId || value.gameName || value.appId), {
  message: "Provide unifiedAppId, gameName, or appId.",
});

const resolveEntitySchema = z.object({
  query: z.string().min(1).optional(),
  appId: z.union([z.string().min(1), z.number().int().positive()]).optional(),
  limit: z.number().int().positive().optional(),
}).refine((value) => Boolean(value.query || value.appId), {
  message: "Provide query or appId.",
});

const findGamesSchema = z.object({
  name: z.string().optional(),
  subgenre: z.string().optional(),
  genre: z.string().optional(),
  gameClass: z.string().optional(),
  publisher: z.string().optional(),
  limit: z.number().int().positive().optional(),
});

function assertSchemaAllowed(schema: string): void {
  if (config.allowedSchemas.length > 0 && !config.allowedSchemas.includes(schema)) {
    throw new Error(`Schema "${schema}" is not allowed.`);
  }
}

function assertTableAllowed(schema: string, table: string): void {
  const qualifiedName = `${schema}.${table}`;
  if (config.allowedTables.length > 0 && !config.allowedTables.includes(qualifiedName)) {
    throw new Error(`Table "${qualifiedName}" is not allowed.`);
  }
}

export async function handleTestConnection(): Promise<object> {
  return testConnection();
}

export async function handleListTables(input: unknown): Promise<object> {
  const { schema } = listTablesSchema.parse(input ?? {});

  if (schema) {
    assertSchemaAllowed(schema);
  }

  const rows = await runQuery<{
    table_schema: string;
    table_name: string;
  }>(
    `
      select table_schema, table_name
      from information_schema.tables
      where table_type = 'BASE TABLE'
        and table_schema not in ('pg_catalog', 'information_schema')
        and ($1::text is null or table_schema = $1)
        and (
          cardinality($2::text[]) = 0
          or table_schema = any($2::text[])
        )
      order by table_schema, table_name
    `,
    [schema ?? null, config.allowedSchemas],
  );

  return { tables: rows };
}

export async function handleDescribeTable(input: unknown): Promise<object> {
  const { schema, table } = describeTableSchema.parse(input);
  assertSchemaAllowed(schema);
  assertTableAllowed(schema, table);

  const columns = await runQuery<{
    column_name: string;
    data_type: string;
    is_nullable: string;
  }>(
    `
      select column_name, data_type, is_nullable
      from information_schema.columns
      where table_schema = $1
        and table_name = $2
      order by ordinal_position
    `,
    [schema, table],
  );

  return {
    schema,
    table,
    columns,
  };
}

export async function handleExecuteReadonlySql(input: unknown): Promise<object> {
  const { sql, limit } = executeSqlSchema.parse(input);
  ensureReadOnlySql(sql);

  const finalLimit = clampLimit(limit, config.maxRows, 1000);
  const wrappedSql = `select * from (${sql}) as query_result limit ${finalLimit}`;
  const rows = await runQuery<Record<string, unknown>>(wrappedSql);

  return {
    rowCount: rows.length,
    limitedTo: finalLimit,
    rows,
  };
}

async function loadUnifiedAppLabels(unifiedAppIds: string[]): Promise<
  Map<
    string,
    {
      game_name: string | null;
      fallback_app_name: string | null;
      representative_app_id: string | null;
      representative_os: string | null;
      display_name: string | null;
    }
  >
> {
  if (unifiedAppIds.length === 0) {
    return new Map();
  }

  const labelRows = await runQuery<{
    unified_app_id: string;
    game_name: string | null;
    fallback_app_name: string | null;
    representative_app_id: string | null;
    representative_os: string | null;
  }>(
    `
      select
        u.unified_app_id,
        g.name as game_name,
        app_labels.fallback_app_name,
        app_labels.representative_app_id,
        app_labels.representative_os
      from unnest($1::text[]) as u(unified_app_id)
      left join core.dim_game_info g
        on g.unified_app_id = u.unified_app_id
      left join lateral (
        select
          a.app_id::text as representative_app_id,
          a.os as representative_os,
          coalesce(nullif(btrim(a.humanized_name), ''), nullif(btrim(a.name), '')) as fallback_app_name
        from core.dim_app_info a
        where a.unified_app_id = u.unified_app_id
          and coalesce(nullif(btrim(a.humanized_name), ''), nullif(btrim(a.name), '')) is not null
        order by
          coalesce(a.active, false) desc,
          case
            when lower(coalesce(a.os, '')) = 'ios' then 1
            when lower(coalesce(a.os, '')) = 'android' then 2
            else 3
          end,
          coalesce(a.global_rating_count, 0) desc,
          coalesce(a.updated_date, a.release_date) desc nulls last,
          a.app_id::text
        limit 1
      ) as app_labels on true
    `,
    [unifiedAppIds],
  );

  return new Map(
    labelRows.map((row) => [
      row.unified_app_id,
      {
        game_name: row.game_name,
        fallback_app_name: row.fallback_app_name,
        representative_app_id: row.representative_app_id,
        representative_os: row.representative_os,
        display_name: row.game_name ?? row.fallback_app_name ?? null,
      },
    ]),
  );
}

export async function handleGetTopGamesByRevenue(input: unknown): Promise<object> {
  const { year, month, limit } = getTopGamesByRevenueSchema.parse(input);
  const finalLimit = clampLimit(limit, 10, 100);
  if (!month) {
    const yearlyRows = await runQuery<{
      unified_app_id: string;
      total_revenue_all_cent: string;
      total_downloads_all: string;
    }>(
      `
        select
          y.unified_app_id,
          y.total_revenue_all_cent::text as total_revenue_all_cent,
          y.total_downloads_all::text as total_downloads_all
        from core.fact_game_revenue_yearly y
        where y.report_year = $1
        order by y.total_revenue_all_cent desc
        limit $2
      `,
      [year, finalLimit],
    );

    const topUnifiedIds = yearlyRows.map((row) => row.unified_app_id);
    const labels = await loadUnifiedAppLabels(topUnifiedIds);
    const rows = yearlyRows.map((row) => ({
      unified_app_id: row.unified_app_id,
      game_name: labels.get(row.unified_app_id)?.game_name ?? null,
      app_name: labels.get(row.unified_app_id)?.fallback_app_name ?? null,
      display_name: labels.get(row.unified_app_id)?.display_name ?? null,
      representative_app_id: labels.get(row.unified_app_id)?.representative_app_id ?? null,
      representative_os: labels.get(row.unified_app_id)?.representative_os ?? null,
      total_revenue_usd: (Number(row.total_revenue_all_cent) / 100).toFixed(2),
      total_downloads: Number(row.total_downloads_all),
    }));

    return {
      reportYear: year,
      reportMonth: null,
      platformScope: "all",
      strategy: "yearly aggregate table",
      rowCount: rows.length,
      rows,
    };
  }

  const totals = new Map<string, number>();

  const monthsToQuery = month ? [month] : Array.from({ length: 12 }, (_, index) => index + 1);

  for (const currentMonth of monthsToQuery) {
    const startDate = `${year}-${String(currentMonth).padStart(2, "0")}-01`;
    const endDate =
      currentMonth === 12
        ? `${year + 1}-01-01`
        : `${year}-${String(currentMonth + 1).padStart(2, "0")}-01`;

    const monthlyRows = await runQuery<{
      unified_app_id: string;
      monthly_revenue_cent: string;
    }>(
      `
        select
          a.unified_app_id,
          sum(
            coalesce(f.revenue_android, 0)
            + coalesce(f.revenue_iphone, 0)
            + coalesce(f.revenue_ipad, 0)
          )::numeric as monthly_revenue_cent
        from core.fact_app_performance_daily f
        join core.dim_app_info a
          on a.app_id = f.app_id
        where f.date >= $1::date
          and f.date < $2::date
          and a.unified_app_id is not null
        group by a.unified_app_id
      `,
      [startDate, endDate],
    );

    for (const row of monthlyRows) {
      const current = totals.get(row.unified_app_id) ?? 0;
      totals.set(row.unified_app_id, current + Number(row.monthly_revenue_cent));
    }
  }

  const ranked = [...totals.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, finalLimit);

  if (ranked.length === 0) {
    return {
      reportYear: year,
      reportMonth: month ?? null,
      platformScope: "all",
      strategy: month ? "single-month unified aggregation" : "monthly chunked aggregation",
      rowCount: 0,
      rows: [],
    };
  }

  const topUnifiedIds = ranked.map(([unifiedAppId]) => unifiedAppId);
  const labels = await loadUnifiedAppLabels(topUnifiedIds);
  const rows = ranked.map(([unifiedAppId, totalRevenueCent]) => ({
    unified_app_id: unifiedAppId,
    game_name: labels.get(unifiedAppId)?.game_name ?? null,
    app_name: labels.get(unifiedAppId)?.fallback_app_name ?? null,
    display_name: labels.get(unifiedAppId)?.display_name ?? null,
    representative_app_id: labels.get(unifiedAppId)?.representative_app_id ?? null,
    representative_os: labels.get(unifiedAppId)?.representative_os ?? null,
    total_revenue_usd: (totalRevenueCent / 100).toFixed(2),
  }));

  return {
    reportYear: year,
    reportMonth: month ?? null,
    platformScope: "all",
    strategy: month ? "single-month unified aggregation" : "monthly chunked aggregation",
    rowCount: rows.length,
    rows,
  };
}

export async function handleGetGameRevenueByYear(input: unknown): Promise<object> {
  const { unifiedAppId, gameName, appId } = getGameRevenueByYearSchema.parse(input);
  const resolvedFromApp =
    appId === undefined
      ? null
      : (
          await runQuery<{
            app_id: string;
            app_name: string | null;
            unified_app_id: string | null;
          }>(
            `
              select
                a.app_id::text as app_id,
                a.name as app_name,
                a.unified_app_id
              from core.dim_app_info a
              where a.app_id::text = $1
              limit 1
            `,
            [String(appId)],
          )
        )[0] ?? null;

  const resolvedGame =
    unifiedAppId
      ? null
      : (
          await runQuery<{
            unified_app_id: string;
            game_name: string;
          }>(
            `
              select
                g.unified_app_id,
                g.name as game_name
              from core.dim_game_info g
              where g.name ilike '%' || $1 || '%'
              order by g.name
              limit 1
            `,
            [gameName ?? null],
          )
        )[0] ?? null;

  const effectiveUnifiedAppId =
    unifiedAppId ??
    resolvedFromApp?.unified_app_id ??
    resolvedGame?.unified_app_id;

  if (!effectiveUnifiedAppId) {
    throw new Error("No matching game found.");
  }

  const labels = await loadUnifiedAppLabels([effectiveUnifiedAppId]);
  const label = labels.get(effectiveUnifiedAppId) ?? {
    game_name: null,
    fallback_app_name: null,
    representative_app_id: null,
    representative_os: null,
    display_name: null,
  };

  const rows = await runQuery<{
    report_year: string;
    app_name: string | null;
    total_revenue_usd: string;
    total_downloads: string;
  }>(
    `
      with representative_app_names as (
        select
          a.unified_app_id,
          max(a.name) as app_name
        from core.dim_app_info a
        where a.unified_app_id = $1
        group by a.unified_app_id
      )
      select
        y.report_year::text as report_year,
        r.app_name,
        round(y.total_revenue_all_cent / 100.0, 2) as total_revenue_usd,
        y.total_downloads_all::text as total_downloads
      from core.fact_game_revenue_yearly y
      left join representative_app_names r
        on r.unified_app_id = y.unified_app_id
      where y.unified_app_id = $1
      order by y.report_year
    `,
    [effectiveUnifiedAppId],
  );

  return {
    unifiedAppId: effectiveUnifiedAppId,
    matchedAppId: resolvedFromApp?.app_id ?? null,
    matchedAppName: resolvedFromApp?.app_name ?? null,
    matchedByName: resolvedGame?.game_name ?? null,
    gameName: label.game_name,
    fallbackAppName: label.fallback_app_name,
    representativeAppId: label.representative_app_id,
    representativeOs: label.representative_os,
    displayName: label.display_name,
    platformScope: "all",
    rowCount: rows.length,
    rows: rows.map((row) => ({
      report_year: row.report_year,
      game_name: label.game_name,
      app_name: row.app_name ?? label.fallback_app_name,
      display_name: label.game_name ?? row.app_name ?? label.fallback_app_name,
      representative_app_id: label.representative_app_id,
      representative_os: label.representative_os,
      total_revenue_usd: row.total_revenue_usd,
      total_downloads: Number(row.total_downloads),
    })),
  };
}

export async function handleResolveEntity(input: unknown): Promise<object> {
  const { query, appId, limit } = resolveEntitySchema.parse(input);
  const finalLimit = clampLimit(limit, 10, 25);

  const rows = await runQuery<{
    app_id: string;
    app_name: string | null;
    unified_app_id: string | null;
    game_name: string | null;
    cleaned_publisher_name: string | null;
    match_source: string;
  }>(
    `
      with candidates as (
        select
          a.app_id::text as app_id,
          a.name as app_name,
          a.unified_app_id,
          g.name as game_name,
          a.cleaned_publisher_name,
          case
            when $1::text is not null and a.app_id::text = $1 then 'app_id'
            when $2::text is not null and a.bundle_id = $2 then 'bundle_id_exact'
            when $2::text is not null and a.name ilike $2 then 'app_name_exact'
            when $2::text is not null and g.name ilike $2 then 'game_name_exact'
            when $2::text is not null and a.bundle_id ilike '%' || $2 || '%' then 'bundle_id_partial'
            when $2::text is not null and a.name ilike '%' || $2 || '%' then 'app_name_partial'
            when $2::text is not null and g.name ilike '%' || $2 || '%' then 'game_name_partial'
            when $2::text is not null and a.cleaned_publisher_name ilike '%' || $2 || '%' then 'publisher_partial'
            else 'other'
          end as match_source,
          case
            when $1::text is not null and a.app_id::text = $1 then 1
            when $2::text is not null and a.bundle_id = $2 then 2
            when $2::text is not null and a.name ilike $2 then 3
            when $2::text is not null and g.name ilike $2 then 4
            when $2::text is not null and a.bundle_id ilike '%' || $2 || '%' then 5
            when $2::text is not null and a.name ilike '%' || $2 || '%' then 6
            when $2::text is not null and g.name ilike '%' || $2 || '%' then 7
            when $2::text is not null and a.cleaned_publisher_name ilike '%' || $2 || '%' then 8
            else 99
          end as match_rank
        from core.dim_app_info a
        left join core.dim_game_info g
          on g.unified_app_id = a.unified_app_id
        where ($1::text is not null and a.app_id::text = $1)
           or ($2::text is not null and (
                a.bundle_id = $2
                or a.name ilike $2
                or g.name ilike $2
                or a.bundle_id ilike '%' || $2 || '%'
                or a.name ilike '%' || $2 || '%'
                or g.name ilike '%' || $2 || '%'
                or a.cleaned_publisher_name ilike '%' || $2 || '%'
              ))
      )
      select
        app_id,
        app_name,
        unified_app_id,
        game_name,
        cleaned_publisher_name,
        match_source
      from candidates
      order by match_rank, game_name nulls last, app_name nulls last, app_id
      limit $3
    `,
    [appId !== undefined ? String(appId) : null, query ?? null, finalLimit],
  );

  return {
    rowCount: rows.length,
    rows,
  };
}

export async function handleFindGames(input: unknown): Promise<object> {
  const { name, subgenre, genre, gameClass, publisher, limit } = findGamesSchema.parse(input ?? {});
  const finalLimit = clampLimit(limit, 20, 100);

  const rows = await runQuery<{
    app_id: string | null;
    app_name: string | null;
    unified_app_id: string;
    game_name: string | null;
    game_class: string | null;
    game_genre: string | null;
    game_subgenre: string | null;
    cleaned_publishers: string | null;
  }>(
    `
      select
        min(a.app_id::text) as app_id,
        min(a.name) as app_name,
        g.unified_app_id,
        g.name as game_name,
        g.game_class,
        g.game_genre,
        g.game_subgenre,
        string_agg(distinct a.cleaned_publisher_name, ', ' order by a.cleaned_publisher_name)
          filter (
            where a.cleaned_publisher_name is not null
              and btrim(a.cleaned_publisher_name) <> ''
          ) as cleaned_publishers
      from core.dim_game_info g
      left join core.dim_app_info a
        on a.unified_app_id = g.unified_app_id
      where (
          $1::text is null
          or g.name ilike '%' || $1 || '%'
          or a.name ilike '%' || $1 || '%'
        )
        and ($2::text is null or g.game_subgenre = $2)
        and ($3::text is null or g.game_genre = $3)
        and ($4::text is null or g.game_class = $4)
        and (
          $5::text is null
          or exists (
            select 1
            from core.dim_app_info a2
            where a2.unified_app_id = g.unified_app_id
              and a2.cleaned_publisher_name ilike '%' || $5 || '%'
          )
        )
      group by
        g.unified_app_id,
        g.name,
        g.game_class,
        g.game_genre,
        g.game_subgenre
      order by g.name nulls last, min(a.name) nulls last
      limit $6
    `,
    [name ?? null, subgenre ?? null, genre ?? null, gameClass ?? null, publisher ?? null, finalLimit],
  );

  return {
    rowCount: rows.length,
    rows,
  };
}

export const toolDefinitions = [
  {
    name: "test_connection",
    description:
      "Check whether this MCP server can connect to the VN Strategy PostgreSQL warehouse and return basic database metadata.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "list_tables",
    description:
      "List read-only analytics tables visible to the AI, optionally filtered to a single schema such as core or steam.",
    inputSchema: {
      type: "object",
      properties: {
        schema: {
          type: "string",
          description: "Optional schema name. Prefer core for mobile analytics and steam for Steam analytics.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "describe_table",
    description:
      "Describe the columns of a known table in an allowed schema. Use this before writing complex SQL if the column names are uncertain.",
    inputSchema: {
      type: "object",
      properties: {
        schema: {
          type: "string",
          description: "Schema name, usually core or steam.",
        },
        table: {
          type: "string",
          description: "Table name without schema, for example dim_game_info or fact_app_performance_daily.",
        },
      },
      required: ["schema", "table"],
      additionalProperties: false,
    },
  },
  {
    name: "execute_readonly_sql",
    description:
      "Run a PostgreSQL read-only analytics query against allowed schemas. Use only for SELECT or WITH queries after the relevant schema and columns are known.",
    inputSchema: {
      type: "object",
      properties: {
        sql: {
          type: "string",
          description:
            "A single PostgreSQL SELECT or WITH query. Do not include semicolons or write operations.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          description: "Optional maximum number of rows returned to the AI.",
        },
      },
      required: ["sql"],
      additionalProperties: false,
    },
  },
  {
    name: "get_top_games_by_revenue",
    description:
      "Return the top-performing mobile games by revenue for a given year or month with readable labels. For full-year results this also includes yearly download totals from the aggregate table. By default this aggregates all apps under each unified game across iOS and Android.",
    inputSchema: {
      type: "object",
      properties: {
        year: {
          type: "integer",
          description: "Calendar year to analyze, for example 2025.",
        },
        month: {
          type: "integer",
          minimum: 1,
          maximum: 12,
          description: "Optional calendar month from 1 to 12. If omitted, the tool returns a full-year ranking.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          description: "Optional number of rows to return.",
        },
      },
      required: ["year"],
      additionalProperties: false,
    },
  },
  {
    name: "get_game_revenue_by_year",
    description:
      "Return yearly game-level revenue for a single game with readable output. This yearly view also includes download totals from the aggregate table. By default this aggregates all apps under the same unified game across iOS and Android unless the user explicitly requests one platform only.",
    inputSchema: {
      type: "object",
      properties: {
        unifiedAppId: {
          type: "string",
          description: "Known unified_app_id for the game, if available.",
        },
        gameName: {
          type: "string",
          description: "Game name to resolve when unified_app_id is not known.",
        },
        appId: {
          oneOf: [
            { type: "string" },
            { type: "integer" },
          ],
          description: "App identifier to resolve through dim_app_info when the request starts from a specific app.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "resolve_entity",
    description:
      "Resolve a user-facing app or game reference into readable labels and identifiers. Use this first when the user gives an app_id, a partial game title, or a Vietnamese title and the entity is ambiguous.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "App name, game name, publisher hint, Android package identifier, iOS numeric app ID, or partial title to resolve.",
        },
        appId: {
          oneOf: [{ type: "string" }, { type: "integer" }],
          description: "App identifier to resolve directly through dim_app_info. Supports both numeric iOS IDs and Android-style package identifiers stored in app_id.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          description: "Optional maximum number of candidate matches.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "find_games",
    description:
      "Find likely matching games in the mobile warehouse before writing analytics queries. Useful when the user knows a game name, app name, publisher, genre, or subgenre but not the exact identifiers.",
    inputSchema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description: "Partial or full game name or app name to search for.",
        },
        subgenre: {
          type: "string",
          description: "Exact game_subgenre filter when known.",
        },
        genre: {
          type: "string",
          description: "Exact game_genre filter when known.",
        },
        gameClass: {
          type: "string",
          description: "Exact game_class filter when known.",
        },
        publisher: {
          type: "string",
          description: "Partial publisher name to match against cleaned publisher names.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          description: "Optional maximum number of candidate games to return.",
        },
      },
      additionalProperties: false,
    },
  },
] as const;
