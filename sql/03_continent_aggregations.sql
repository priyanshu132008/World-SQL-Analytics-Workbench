-- ============================================================================
-- WorldScope Analytics — 03_continent_aggregations.sql
-- Objective 3: Continent-level roll-ups for the executive brief.
--
-- Business intent: answer "how big is each continent?" from three angles —
-- country count, total population and average country size — and flag the
-- continents that together hold over half a billion people.
--
-- Edge-case guarantee: Antarctica holds 5 territories with SUM(Population)=0.
-- Every percentage denominator below is wrapped in NULLIF(..., 0).
--
-- Idempotent: read-only SELECTs, safe to run any number of times.
-- ============================================================================

USE world;

-- ---------------------------------------------------------------------------
-- Task 3.1 — Number of countries per continent
-- Ground truth: Africa 58, Asia 51, Europe 46, North America 37,
--               Oceania 28, South America 14, Antarctica 5.
-- ---------------------------------------------------------------------------
SELECT
  Continent,
  COUNT(*) AS country_count
FROM country
GROUP BY Continent
ORDER BY country_count DESC, Continent;

-- ---------------------------------------------------------------------------
-- Task 3.2 — Total population per continent
-- Asia carries the majority of the world's population (3.7 bn).
-- ---------------------------------------------------------------------------
SELECT
  Continent,
  SUM(Population) AS total_population
FROM country
GROUP BY Continent
ORDER BY total_population DESC;

-- ---------------------------------------------------------------------------
-- Task 3.3 — Average country population per continent
-- Shows how unevenly population is spread: Asia's average country is huge,
-- Oceania's is small; Antarctica averages 0 by definition.
-- ---------------------------------------------------------------------------
SELECT
  Continent,
  ROUND(AVG(Population), 0) AS avg_country_population
FROM country
GROUP BY Continent
ORDER BY avg_country_population DESC;

-- ---------------------------------------------------------------------------
-- Task 3.4 — Continents with population above 500,000,000
-- Exactly 3 continents qualify: Asia, Africa, Europe.
-- ---------------------------------------------------------------------------
SELECT
  Continent,
  SUM(Population) AS total_population
FROM country
GROUP BY Continent
HAVING SUM(Population) > 500000000
ORDER BY total_population DESC;

-- ---------------------------------------------------------------------------
-- Combined executive summary — one row per continent with every KPI plus
-- the continent's share of world population (denominator guarded because
-- a zero world population would otherwise divide by zero).
-- ---------------------------------------------------------------------------
SELECT
  Continent,
  COUNT(*)                    AS country_count,
  SUM(Population)             AS total_population,
  ROUND(AVG(Population), 0)   AS avg_country_population,
  MAX(Population)             AS largest_country_population,
  MIN(Population)             AS smallest_country_population,
  ROUND(SUM(Population) * 100.0
        / NULLIF((SELECT SUM(Population) FROM country), 0), 2) AS world_share_pct
FROM country
GROUP BY Continent
ORDER BY total_population DESC;
