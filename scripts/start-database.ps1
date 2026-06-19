$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$dataSqlDir = Join-Path $projectRoot "data_sql"

Write-Host "Starting PostgreSQL container from $dataSqlDir..."
Push-Location $dataSqlDir
try {
  docker compose up -d
} finally {
  Pop-Location
}

Write-Host "Waiting for PostgreSQL to become ready..."
docker exec strategy-data-system pg_isready -U postgres -d mydb

Write-Host ""
Write-Host "PostgreSQL is online."
Write-Host "Host: localhost"
Write-Host "Port: 5432"
Write-Host "Database: mydb"
Write-Host "User: postgres"
Write-Host "Password: postgres"
