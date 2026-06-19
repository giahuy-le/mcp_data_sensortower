# VN Strategy PostgreSQL MCP Server

MCP Server nay cho AI truy cap PostgreSQL theo huong an toan, uu tien cho data warehouse co cau truc `core.dim_*` va `core.fact_*` nhu trong file spec cua ban.

## Muc tieu ban dau

- Ket noi den PostgreSQL bang `DATABASE_URL`
- Cho AI xem schema va mo ta bang
- Cho AI chay truy van phan tich read-only
- Chan cac lenh nguy hiem nhu `INSERT`, `UPDATE`, `DELETE`, `DROP`, multi-statement
- Gioi han timeout va so dong tra ve

## Tools duoc expose

- `test_connection`
- `list_tables`
- `describe_table`
- `execute_readonly_sql`
- `find_games`

## Cau hinh

Tao file `.env` dua tren `.env.example`:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mydb
PGSSLMODE=disable
QUERY_TIMEOUT_MS=10000
MAX_ROWS=200
ALLOWED_SCHEMAS=core
ALLOWED_TABLES=
```

## Cai dat

```bash
npm install
npm run build
```

## Dua PostgreSQL len online

Repo nay da co san stack database trong [data_sql/docker-compose.yml](c:/Users/giahuy.le_ctv/Desktop/Projects/MCP%20Server/data_sql/docker-compose.yml:1).

### Cach nhanh nhat tren Windows PowerShell

```powershell
cd .\data_sql
docker compose up -d
docker exec -it strategy-data-system pg_isready -U postgres -d mydb
```

Hoac dung script:

```powershell
.\scripts\start-database.ps1
```

Sau khi online, PostgreSQL se nghe tren:

- Host: `localhost`
- Port: `5432`
- Database: `mydb`
- User: `postgres`
- Password: `postgres`

### Khoi tao schema

De tao cac schema `core` va `steam` tu file SQL da co trong repo:

```powershell
.\scripts\init-database.ps1
```

Neu muon chay tay:

```powershell
cd .\data_sql
docker exec -it strategy-data-system psql -U postgres -d mydb -f /sql/schema.sql
docker exec -it strategy-data-system psql -U postgres -d mydb -f /sql/steam_schema.sql
```

### Kiem tra DB da san sang

```powershell
docker exec -it strategy-data-system psql -U postgres -d mydb
```

Trong `psql`, chay:

```sql
select current_database(), current_user, version();
\dn
\dt core.*
\dt steam.*
```

### Connection string cho MCP Server

Khi database da online, MCP Server co the connect bang:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/mydb
ALLOWED_SCHEMAS=core,steam
```

## Chay local

```bash
npm run dev
```

hoac:

```bash
npm run build
npm start
```

## Chay MCP bang URL cho Alpha Intel

Server hien ho tro 2 kieu:

- `stdio` cho client local tu spawn process
- `HTTP` cho client doi mot URL MCP

### Cau hinh `.env`

```env
DATABASE_URL=postgresql://postgres:postgres@172.30.138.255:5432/mydb
ALLOWED_SCHEMAS=core,steam
QUERY_TIMEOUT_MS=10000
MAX_ROWS=200
MCP_HTTP_HOST=127.0.0.1
MCP_HTTP_PORT=3000
```

### Chay HTTP MCP server

```bash
npm install
npm run dev:http
```

Neu chay thanh cong, URL de dien vao Alpha Intel la:

```text
http://127.0.0.1:3000/mcp
```

Health check:

```text
http://127.0.0.1:3000/health
```

## Vi du cau hinh MCP client

```json
{
  "mcpServers": {
    "vn-strategy-postgres": {
      "command": "node",
      "args": ["C:/path/to/project/dist/index.js"],
      "env": {
        "DATABASE_URL": "postgresql://postgres:postgres@localhost:5432/mydb",
        "QUERY_TIMEOUT_MS": "10000",
        "MAX_ROWS": "200",
        "ALLOWED_SCHEMAS": "core"
      }
    }
  }
}
```

Ban cung co the copy truc tiep tu file [mcp-config.example.json](c:/Users/giahuy.le_ctv/Desktop/Projects/MCP%20Server/mcp-config.example.json:1).

## Goi y workflow cho schema cua ban

Ban nen cho AI lam theo thu tu sau:

1. `list_tables` de xem cac bang trong schema `core`
2. `describe_table` voi:
   - `core.dim_game_info`
   - `core.dim_app_info`
   - `core.fact_app_performance_daily`
3. `find_games` de tim game theo ten, genre, subgenre, publisher
4. `execute_readonly_sql` cho cac truy van tong hop phuc tap

## Luu y bao mat

- Ban dau chi nen mo read-only account trong PostgreSQL
- Nen cap quyen chi tren schema `core`
- Khong nen cho AI toan quyen tren database
- Neu can them tool write, nen tach server khac hoac them approval layer rieng

## Schema rat hop de bat dau

Tu workbook cua ban, schema toi thieu cho AI analytics nen uu tien:

- `core.dim_game_info`
- `core.dim_app_info`
- `core.fact_app_performance_daily`
- `core.dim_steam_game_info`
- `core.fact_steam_game_performance_mon`

## Buoc tiep theo nen lam

1. Tao user PostgreSQL read-only
2. Ket noi thu bang `test_connection`
3. Xac nhan ten schema thuc te (`core`, `raw`, `steam`, ...)
4. Test 3 query mau trong workbook
5. Sau do moi them tool domain-specific nhu `get_top_games`, `get_subgenre_performance`
