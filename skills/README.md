# Skills Workspace

Dung thu muc nay de quan ly cac skill/knowledge ban lay ve tu OpenClaw hoac nguon khac.

## Cau truc

- `_incoming/`: bo skill goc ban tai ve, giu nguyen de doi chieu
- `_adapted/`: bo skill da duoc chinh sua de khop MCP server va business logic cua du an nay

## Cach dung

1. Copy moi skill vua tai ve vao `skills/_incoming/<ten-skill>/`
2. Giu nguyen file goc, dac biet la `SKILL.md`
3. Khi san sang chinh sua, tao ban adapted trong `skills/_adapted/<ten-skill-hoac-ten-moi>/`
4. Chi sua trong `_adapted`, khong sua truc tiep ban goc trong `_incoming`

## Muc tieu cua bo adapted

Bo adapted sau cung phai khop voi:

- MCP URL cua du an
- tool names hien co:
  - `test_connection`
  - `list_tables`
  - `describe_table`
  - `execute_readonly_sql`
  - `find_games`
- schema chinh:
  - `core`
  - `steam`
- nguyen tac read-only analytics

## Goi y dat ten

- Skill goc: giu ten nguon, vi du `postgres`, `sql`, `postgres-mcp`
- Skill adapted: uu tien dat ten theo du an, vi du `vn-strategy-postgres`
