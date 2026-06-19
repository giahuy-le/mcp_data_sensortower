\set ON_ERROR_STOP on
\pset pager off

\echo Refreshing core.fact_game_revenue_yearly

BEGIN;

CREATE SCHEMA IF NOT EXISTS core;

CREATE TABLE IF NOT EXISTS core.fact_game_revenue_yearly (
  unified_app_id TEXT NOT NULL,
  report_year INTEGER NOT NULL,
  total_revenue_android_cent NUMERIC NOT NULL DEFAULT 0,
  total_revenue_ios_cent NUMERIC NOT NULL DEFAULT 0,
  total_revenue_all_cent NUMERIC NOT NULL DEFAULT 0,
  total_downloads_android BIGINT NOT NULL DEFAULT 0,
  total_downloads_ios BIGINT NOT NULL DEFAULT 0,
  total_downloads_all BIGINT NOT NULL DEFAULT 0,
  app_count INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (unified_app_id, report_year)
);

ALTER TABLE core.fact_game_revenue_yearly
  ADD COLUMN IF NOT EXISTS total_downloads_android BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_downloads_ios BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS total_downloads_all BIGINT NOT NULL DEFAULT 0;

DROP TABLE IF EXISTS pg_temp.fact_game_revenue_yearly_stage;

CREATE TEMP TABLE fact_game_revenue_yearly_stage AS
SELECT
  a.unified_app_id,
  EXTRACT(YEAR FROM f.date)::INTEGER AS report_year,
  SUM(COALESCE(f.revenue_android, 0))::NUMERIC AS total_revenue_android_cent,
  SUM(COALESCE(f.revenue_iphone, 0) + COALESCE(f.revenue_ipad, 0))::NUMERIC AS total_revenue_ios_cent,
  SUM(
    COALESCE(f.revenue_android, 0)
    + COALESCE(f.revenue_iphone, 0)
    + COALESCE(f.revenue_ipad, 0)
  )::NUMERIC AS total_revenue_all_cent,
  SUM(COALESCE(f.downloads_android, 0))::BIGINT AS total_downloads_android,
  SUM(COALESCE(f.downloads_iphone, 0) + COALESCE(f.downloads_ipad, 0))::BIGINT AS total_downloads_ios,
  SUM(
    COALESCE(f.downloads_android, 0)
    + COALESCE(f.downloads_iphone, 0)
    + COALESCE(f.downloads_ipad, 0)
  )::BIGINT AS total_downloads_all,
  COUNT(DISTINCT f.app_id)::INTEGER AS app_count,
  now() AS updated_at
FROM core.fact_app_performance_daily f
JOIN core.dim_app_info a
  ON a.app_id = f.app_id
WHERE a.unified_app_id IS NOT NULL
  AND btrim(a.unified_app_id) <> ''
GROUP BY
  a.unified_app_id,
  EXTRACT(YEAR FROM f.date)::INTEGER;

TRUNCATE TABLE core.fact_game_revenue_yearly;

INSERT INTO core.fact_game_revenue_yearly (
  unified_app_id,
  report_year,
  total_revenue_android_cent,
  total_revenue_ios_cent,
  total_revenue_all_cent,
  total_downloads_android,
  total_downloads_ios,
  total_downloads_all,
  app_count,
  updated_at
)
SELECT
  unified_app_id,
  report_year,
  total_revenue_android_cent,
  total_revenue_ios_cent,
  total_revenue_all_cent,
  total_downloads_android,
  total_downloads_ios,
  total_downloads_all,
  app_count,
  updated_at
FROM fact_game_revenue_yearly_stage;

COMMIT;

SELECT
  COUNT(*) AS yearly_rows,
  MIN(report_year) AS min_year,
  MAX(report_year) AS max_year
FROM core.fact_game_revenue_yearly;

\echo core.fact_game_revenue_yearly refresh complete
