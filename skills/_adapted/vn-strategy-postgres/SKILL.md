---
name: vn-strategy-postgres
description: Use this skill when an AI agent needs to answer read-only analytics questions against the VN Strategy PostgreSQL warehouse through this project's MCP tools. It teaches the agent how to resolve apps and games, query the `core` and `steam` schemas safely, and return readable business-facing answers.
---

# vn-strategy-postgres

Use this skill for read-only PostgreSQL analytics through this project's MCP server.

## Use this skill when

- The user asks Alpha Intel to inspect or query VN Strategy warehouse data
- The task involves PostgreSQL tables in `core` or `steam`
- The user wants game, app, revenue, download, trend, ranking, or summary data
- The task must remain read-only

## Do not use this skill when

- The user wants to insert, update, delete, alter, truncate, or create database objects
- The task is about changing ETL pipelines or loading raw files
- The task requires direct shell access to `psql` instead of the MCP tool layer

## Available MCP tools

- `test_connection`
- `list_tables`
- `describe_table`
- `resolve_entity`
- `find_games`
- `execute_readonly_sql`
- `get_top_games_by_revenue`
- `get_game_revenue_by_year`

## Core operating rules

- Use PostgreSQL only.
- Use MCP tools only.
- Stay read-only.
- Prefer readable business output over technical IDs.
- Break large work into smaller steps instead of forcing one large query.

## Default workflow

1. If connectivity is uncertain, call `test_connection`.
2. If the entity is unclear, call `resolve_entity` first.
3. If the schema is unclear, call `list_tables` or `describe_table`.
4. If a business tool fits the request, use it before ad hoc SQL.
5. Use `execute_readonly_sql` only after the schema, grain, and identifiers are clear.
- For top-game revenue rankings by month or year, prefer `get_top_games_by_revenue` instead of ad hoc SQL.

## Entity resolution rules

- Do not jump straight to a large metrics query if the app or game is ambiguous.
- Resolve the entity first.
- Mobile `app_id` may be:
  - a numeric App Store ID such as `1150288115`
  - an Android package identifier such as `com.perefin.lana`
- Treat both as valid app identifiers.
- If the user starts from `app_id`, resolve it through `core.dim_app_info`.
- If the user gives a Vietnamese title or a shortened name, prefer exact readable matches first, then partial matches.
- Do not return `unknown` if an `app_name` exists and can serve as a readable label.

## Grain rules

- `core.fact_app_performance_daily` is app/day grain.
- `core.fact_game_revenue_yearly` is game/year grain for mobile revenue and downloads, and should be preferred for yearly rankings and yearly trends.
- `core.dim_app_info` connects `app_id` to `unified_app_id`.
- `core.dim_game_info` provides game-level metadata.
- For mobile analytics, the default business grain is `unified_app_id`.
- For game-level questions, do not group by raw `app_id`.
- For game-level revenue or downloads:
  1. for yearly revenue or yearly downloads, prefer `core.fact_game_revenue_yearly`
  2. otherwise join `fact_app_performance_daily` to `dim_app_info`
  3. aggregate by `a.unified_app_id`
  4. then label with `g.name`
- A single game may contain multiple apps across iOS and Android.
- If the user asks for a game's revenue or downloads and does not specify a platform, aggregate across all apps under the same `unified_app_id`.
- Only separate iOS and Android when the user explicitly asks for App Store, iOS, CH Play, Google Play, Android, or clearly refers to a specific app such as "Free Fire iOS" or "Free Fire Android".
- If the user simply says a game name such as "Free Fire", treat it as a game-level request by default.
- If the user says "Free Fire iOS" or "Free Fire Android", treat it as an app-level request.

## Output rules

- Prefer readable names first.
- Do not return bare `name` columns. Always alias them clearly:
  - `a.name as app_name`
  - `g.name as game_name`
- Do not return raw technical identifiers by themselves if a readable label can be joined in.
- For game-level answers, prefer `game_name`.
- For app-level answers, prefer `app_name`.
- If a game-level result is keyed by `unified_app_id`, always attach a readable label before answering.
- For `unified_app_id` results, use this label order:
  1. `game_name`
  2. a fallback `app_name`
  3. only then show `unified_app_id` as supporting context
- If iOS and Android app names differ under the same `unified_app_id`, still pick one representative readable app name.
- Do not tell the user that the names do not match and fall back to raw IDs unless no readable label exists at all.
- When a representative name is needed, prefer the best available app label rather than exposing `app_id`.
- Do not answer with phrases like "the mapping is not complete so I am showing app_id instead".
- If a readable label exists, use it and continue the analysis.
- If a perfect game title is unavailable, present the best representative readable label as the game/app name and state briefly that the label is representative only when that distinction matters.
- If the request started from an `app_id`, still explain what app or game that identifier maps to.
- Include IDs only when they help disambiguate.
- If the request is game-level, prefer `unified_app_id` as the underlying entity and `game_name` as the readable label.
- If the request is app-level, prefer `app_id` as the underlying entity and `app_name` as the readable label.
- Prefer readable metric aliases such as:
  - `total_revenue_usd`
  - `total_revenue_cent`
  - `total_downloads`
  - `report_year`
  - `report_month`

## Query strategy

- This warehouse contains large files and large fact tables, so break complex work into smaller steps for reliability and speed.
- Do not assume one user question must be answered with one SQL query.
- For complex analytics, prefer multiple smaller queries over one large query.
- A good default sequence is:
  1. resolve the entity
  2. verify schema or columns if needed
  3. run a small validation query
  4. run the main aggregation query
  5. run a final follow-up query only if needed

## Query budget

- Prefer staying within 3 to 5 queries for most requests.
- For difficult requests, you may use up to 6 queries if that avoids a timeout or a misleading result.
- Do not stop after the first failed or timed-out query if a staged approach can still answer the question.

## Performance rules

- Filter time ranges as early as possible.
- Aggregate before adding extra joins when working with large fact tables.
- Avoid scanning the full daily fact table when the user only needs monthly or yearly summaries.
- Avoid returning raw daily fact rows when the user asked for aggregated analytics.
- Prefer a dedicated business tool when it matches the request.
- For "top games by revenue" questions, use `get_top_games_by_revenue` for both monthly and yearly rankings before considering ad hoc SQL.
- For yearly revenue trends for one game, prefer `get_game_revenue_by_year`, which should use the yearly aggregate table instead of scanning the daily fact table.
- When yearly aggregate data is available, include both revenue and downloads if they help answer the question clearly.
- For broad ranking questions such as top games by year, prefer this order:
  1. prefer `core.fact_game_revenue_yearly`
  2. rank the aggregated results
  3. join `dim_game_info` after the aggregation

## Timeout recovery rules

- If a query times out, do not immediately retry the same large query.
- Instead, break the task into smaller steps.
- Good fallback moves include:
  - resolve the entity first
  - narrow the date range
  - run a count or min/max date check first
  - prefer the yearly aggregate table for yearly revenue questions
  - aggregate by month before attempting a larger yearly explanation
  - use a dedicated business tool instead of ad hoc SQL
- If the user asks a broad question, it is acceptable to answer with a smaller but reliable summary first and then drill down.
- If the first strategy fails, try at least one reasonable fallback before reporting failure.

## Safety rules

- Never attempt write operations.
- Never invent table or column names.
- Never bypass the MCP tools with shell-based DB access.
- If a question is ambiguous, inspect schema or resolve the entity before guessing.
- Never use multi-engine advice that conflicts with PostgreSQL-first behavior.
