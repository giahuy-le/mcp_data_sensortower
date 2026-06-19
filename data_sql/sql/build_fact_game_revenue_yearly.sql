\set ON_ERROR_STOP on
\pset pager off

\echo Creating core.fact_game_revenue_yearly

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

CREATE INDEX IF NOT EXISTS idx_fact_game_revenue_yearly_report_year
  ON core.fact_game_revenue_yearly(report_year);

CREATE INDEX IF NOT EXISTS idx_fact_game_revenue_yearly_total_revenue_all_cent
  ON core.fact_game_revenue_yearly(report_year, total_revenue_all_cent DESC);

COMMIT;

\echo core.fact_game_revenue_yearly is ready
