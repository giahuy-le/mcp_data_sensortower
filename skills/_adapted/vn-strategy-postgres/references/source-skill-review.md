# Source Skill Review

## `db-readonly`

Source:

- https://github.com/openclaw/skills/tree/main/skills/reed1898/db-readonly
- https://clawhub.ai/skills/db-readonly

Useful parts:

- Strong read-only scope
- Explicit blocking of risky SQL
- Good reminder to prefer `LIMIT`
- Good framing for schema inspection and reporting

Problems for this project:

- Uses shell scripts and raw DB env vars (`PGHOST`, `PGDATABASE`, `PGUSER`, `PGPASSWORD`)
- Supports MySQL as well as PostgreSQL, which adds unnecessary ambiguity
- Bypasses this project's MCP tool layer
- Registry audit flags it as `Suspicious`

Adaptation decision:

- Keep the read-only posture
- Remove direct credential handling
- Remove shell execution workflow
- Rewrite all execution guidance around MCP tools only

## `sql-query-generator`

Source:

- https://github.com/openclaw/skills/tree/main/skills/cerbug45/sql-query-generator
- https://clawskills.sh/skills/cerbug45-sql-query-generator

Useful parts:

- Good emphasis on secure SQL generation
- Good framing for parameterization, validation, and pagination
- Good idea of returning structured query intent instead of hand-wavy SQL

Problems for this project:

- Covers six database engines, which is too broad
- Includes use cases for write statements and migrations
- Oriented toward generating SQL snippets for apps, not calling an MCP tool catalog
- Can encourage the agent to over-focus on generation instead of schema discovery

Adaptation decision:

- Keep SQL safety and PostgreSQL syntax discipline
- Keep the idea of explicit filters, limits, and documented assumptions
- Remove multi-engine guidance
- Remove write-oriented examples
- Rewrite the workflow to start with `list_tables`, `describe_table`, and `find_games`
