$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$dataSqlDir = Join-Path $projectRoot "data_sql"

Write-Host "Ensuring PostgreSQL container is running..."
Push-Location $dataSqlDir
try {
  docker compose up -d
} finally {
  Pop-Location
}

Write-Host "Applying core schema..."
docker exec -i strategy-data-system psql -U postgres -d mydb -f /sql/schema.sql

Write-Host "Applying steam schema..."
docker exec -i strategy-data-system psql -U postgres -d mydb -f /sql/steam_schema.sql

Write-Host ""
Write-Host "Database schemas are ready."
Write-Host "You can verify with:"
Write-Host "docker exec -it strategy-data-system psql -U postgres -d mydb"
