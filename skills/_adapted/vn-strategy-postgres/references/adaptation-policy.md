# Adaptation Policy

Use this checklist when adapting third-party skills into this project.

## Keep

- Clear read-only safety rules
- PostgreSQL-specific query guidance
- Good schema discovery workflows
- Helpful examples for filtering, grouping, aggregation, and pagination
- Rules that prefer readable business output over technical IDs

## Rewrite

- Tool names so they match this project:
  - `test_connection`
  - `list_tables`
  - `describe_table`
  - `execute_readonly_sql`
  - `find_games`
  - `get_game_revenue_by_year`
  - `get_top_games_by_revenue`
- References to generic databases so they become PostgreSQL-first
- Generic example schemas so they use `core` and `steam`
- Any mention of executing shell scripts directly
- Generic output columns so they prefer names over IDs

## Remove

- Any write flow: `INSERT`, `UPDATE`, `DELETE`, `ALTER`, `DROP`, `TRUNCATE`, migrations
- Any requirement to pass DB credentials through skill-specific env vars
- Any shell script that talks directly to the database outside MCP
- Any multi-database content that would confuse the agent away from PostgreSQL

## Accept only if true

1. The adapted skill is read-only.
2. The adapted skill is PostgreSQL-first.
3. The adapted skill teaches MCP tools, not raw shell execution.
4. The adapted skill references real project schemas and tables.
5. The adapted skill improves consistency without replacing necessary exploration.
6. The adapted skill teaches readable output defaults such as `game_name` instead of `app_id`.
