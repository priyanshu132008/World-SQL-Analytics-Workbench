-- ============================================================================
-- WorldScope Analytics — 04_window_functions_subqueries.sql
-- Objective 4: Ranking, within-group shares and peer comparisons.
--
-- Business intent: move from raw totals to position — who leads each
-- continent, how dominant each country is inside its own continent, and
-- which countries outperform their continental average.
--
-- Edge-case guarantee: Antarctica's continent population is 0. Percentage
-- denominators are wrapped in NULLIF(..., 0) so no division by zero (MySQL
-- ERROR 1365) can ever trigger.
--
-- Idempotent: read-only SELECTs, safe to run any number of times.
-- ============================================================================

USE world;

-- ---------------------------------------------------------------------------
-- Task 4.1 — Demographic heavyweights: population above 100,000,000
-- Exactly 10 countries (ground-truth order):
--   China, India, United States, Indonesia, Brazil, Pakistan,
--   Russian Federation, Bangladesh, Japan, Nigeria.
-- ---------------------------------------------------------------------------
SELECT
  Code,
  Name,
  Continent,
  Population,
  GNP
FROM country
WHERE Population > 100000000
ORDER BY Population DESC;

-- ---------------------------------------------------------------------------
-- Task 4.2 — Top 5 most populous countries within EACH continent
-- DENSE_RANK() partitioned by continent; ties keep the same rank.
-- Antarctica has exactly 5 territories so all 5 appear.
-- ---------------------------------------------------------------------------
WITH ranked AS (
  SELECT
    Code,
    Name,
    Continent,
    Population,
    DENSE_RANK() OVER (
      PARTITION BY Continent
      ORDER BY Population DESC
    ) AS population_rank
  FROM country
)
SELECT
  Code,
  Name,
  Continent,
  Population,
  population_rank
FROM ranked
WHERE population_rank <= 5
ORDER BY Continent, population_rank, Name;

-- ---------------------------------------------------------------------------
-- Task 4.3 — Each country's share (%) of its continent's population
-- NULLIF(..., 0) in the denominator: Antarctica's 0 total yields 0.00
-- instead of a division-by-zero crash. Order within continent shows
-- demographic dominance (China ~34% of Asia).
-- ---------------------------------------------------------------------------
SELECT
  Code,
  Name,
  Continent,
  Population,
  COALESCE(
    ROUND(
      Population * 100.0
      / NULLIF(SUM(Population) OVER (PARTITION BY Continent), 0),
      2
    ),
    0.00
  ) AS continent_share_pct
FROM country
ORDER BY Continent, continent_share_pct DESC, Name;

-- ---------------------------------------------------------------------------
-- Task 4.4 (a) — Countries above their own continent's average population
-- Correlated subquery: each country is compared against the average drawn
-- from countries of the SAME continent only. Exactly 43 rows expected.
-- ---------------------------------------------------------------------------
SELECT
  co.Code,
  co.Name,
  co.Continent,
  co.Population,
  (SELECT ROUND(AVG(c2.Population), 0)
     FROM country c2
    WHERE c2.Continent = co.Continent) AS continent_avg
FROM country co
WHERE co.Population > (
  SELECT AVG(c2.Population)
    FROM country c2
   WHERE c2.Continent = co.Continent
)
ORDER BY co.Continent, co.Population DESC;

-- ---------------------------------------------------------------------------
-- Task 4.4 (b) — Companion: same 43 countries via window comparison
-- AVG() OVER (PARTITION BY ...) lets us see each country vs its continental
-- average side-by-side in a single pass over the table.
-- ---------------------------------------------------------------------------
SELECT
  Code,
  Name,
  Continent,
  Population,
  ROUND(continental_avg, 0) AS continent_avg,
  ROUND(Population - continental_avg, 0) AS surplus_vs_avg
FROM (
  SELECT
    Code,
    Name,
    Continent,
    Population,
    AVG(Population) OVER (PARTITION BY Continent) AS continental_avg
  FROM country
) ranked_avg
WHERE Population > continental_avg
ORDER BY Continent, Population DESC;
