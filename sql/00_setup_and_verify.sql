-- ============================================================================
-- WorldScope Analytics — Global Demographic & Urban Intelligence
-- 00_setup_and_verify.sql — Database bootstrapping & row-count verification
--
-- CORE PROJECT SUMMARY:
--   Global Population & Geographic Insights Using SQL is a WorldScope
--   Analytics project that analyses the MySQL World Database to understand
--   countries, cities, continents, populations and languages. Using SQL, it
--   finds the most populated countries and cities and shows how population is
--   spread across continents. It also covers joining tables, building
--   reports, automating them with stored procedures, and tracking data
--   changes with triggers. The result is clear insights that help management
--   make better decisions.
--
-- Business intent: make sure the `world` analytical base dataset is present
-- and complete BEFORE any reporting runs. An incomplete dataset silently
-- produces wrong executive numbers; these counts are the tripwire.
--
-- Expected ground truth (verified against Data/raw/world.sql):
--   country          = 239 rows  (states, territories & dependencies)
--   city             = 4,079 rows
--   countrylanguage  = 984 rows
--   SUM(Population)  = 6,078,749,450
--
-- Idempotent: safe to run top-to-bottom any number of times.
-- ============================================================================

CREATE DATABASE IF NOT EXISTS world
  DEFAULT CHARACTER SET utf8mb4
  COLLATE utf8mb4_0900_ai_ci;

USE world;

-- ---------------------------------------------------------------------------
-- Row-count verification gate — the workbench refuses to trust any downstream
-- KPI while these numbers do not match the ground truth above.
-- ---------------------------------------------------------------------------
SELECT
  'country_rows'                AS check_name,
  (SELECT COUNT(*) FROM country)         AS check_value,
  239                                    AS expected_value
UNION ALL
SELECT 'city_rows',
  (SELECT COUNT(*) FROM city),           4079
UNION ALL
SELECT 'language_rows',
  (SELECT COUNT(*) FROM countrylanguage), 984
UNION ALL
SELECT 'world_population',
  (SELECT SUM(Population) FROM country),  6078749450;
