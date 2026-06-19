# Query Patterns

Use these patterns when calling `execute_readonly_sql`.

## Schema discovery first

If the table or columns are uncertain:

1. `list_tables`
2. `describe_table`
3. then `execute_readonly_sql`

## Game lookup before analytics

If the user gives a game name:

1. `find_games`
2. identify the likely `unified_app_id`
3. write the analytics query after the identifier is clear

## Readable output defaults

- Prefer `g.name as game_name` for game-level output.
- Prefer `a.name as app_name` for app-level output.
- Include technical IDs only when needed for disambiguation.
- Prefer aliases that explain the metric:
  - `total_revenue_usd`
  - `total_revenue_cent`
  - `total_downloads`
  - `report_year`
  - `report_month`

## Common PostgreSQL patterns

- Case-insensitive text match:
  - `where g.name ilike '%' || $term || '%'`
- Year bucketing:
  - `date_trunc('year', f.date)::date`
- Safe aggregation:
  - `sum(coalesce(..., 0))`
- Distinct rollups:
  - `string_agg(distinct value, ', ' order by value)`

## Common project tables

- `core.dim_game_info`: game metadata
- `core.dim_app_info`: app metadata
- `core.fact_app_performance_daily`: daily mobile performance
- `steam.dim_steam_game_info`: Steam metadata
- `steam.fact_steam_game_performance_monthly`: Steam monthly performance

## Grain rules

- `core.fact_app_performance_daily` is app/day grain.
- For game-level questions, join:
  - `core.fact_app_performance_daily f`
  - `core.dim_app_info a on a.app_id = f.app_id`
  - `core.dim_game_info g on g.unified_app_id = a.unified_app_id`
- Group by game grain with:
  - `g.unified_app_id`
  - `g.name`

## Performance rules

- Filter the date range in the fact table before grouping.
- Aggregate early for yearly or monthly summaries.
- Avoid returning raw rows from the daily fact table when the user asked for aggregated analytics.
- Prefer the dedicated business tool when available.

## Things to avoid

- MySQL-only syntax
- SQL Server-only syntax
- Write statements
- Guessing columns without inspecting schema
- Returning `app_id` alone when a readable name is available
