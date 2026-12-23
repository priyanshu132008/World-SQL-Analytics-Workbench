-- ============================================================================
-- WorldScope Analytics — 01_data_exploration.sql
-- Objective 1: First-contact exploration of the world dataset.
--
-- Business intent: give stakeholders a fast, readable view of (a) the full
-- country roster, (b) the demographic heavyweights, (c) the three continents
-- the executive brief focuses on, and (d) every megacity on the planet.
--
-- Idempotent: read-only SELECTs, safe to run any number of times.
-- ============================================================================

USE world;

-- ---------------------------------------------------------------------------
-- Task 1.1 — Full country roster (registry view)
-- The master list every downstream report reconciles against.
-- 239 rows expected.
-- ---------------------------------------------------------------------------
SELECT
  Code,
  Name,
  Continent,
  Region,
  Population,
  SurfaceArea,
  LifeExpectancy,
  GNP
FROM country
ORDER BY Name;

-- ---------------------------------------------------------------------------
-- Task 1.2 (a) — Top 10 most populous countries
-- Who actually carries the world's population. Population DESC, top 10.
-- ---------------------------------------------------------------------------
SELECT
  Code,
  Name,
  Continent,
  Population,
  ROUND(GNP / NULLIF(Population / 1000000, 0), 2) AS GNP_per_capita_M
FROM country
ORDER BY Population DESC
LIMIT 10;

-- ---------------------------------------------------------------------------
-- Task 1.2 (b) — Companion: first 10 rows in table (primary key) order
-- Shows what the raw table looks like before any business sorting —
-- useful when stakeholders want to see "the database as stored".
-- InnoDB is a clustered index, so table order == alphabetical PK order.
-- ---------------------------------------------------------------------------
SELECT
  Code,
  Name,
  Continent,
  Population
FROM country
ORDER BY Code
LIMIT 10;

-- ---------------------------------------------------------------------------
-- Task 1.3 — Countries in the three headline continents
-- Asia, Europe and Africa are the focus geographies of this quarter's brief.
-- ---------------------------------------------------------------------------
SELECT
  Code,
  Name,
  Continent,
  Region,
  Population
FROM country
WHERE Continent IN ('Asia', 'Europe', 'Africa')
ORDER BY Continent, Population DESC, Name;

-- ---------------------------------------------------------------------------
-- Task 1.4 — Every megacity: population above 5,000,000
-- Exactly 24 cities qualify. Top 3 ground truth:
--   Mumbai (Bombay)  10,500,000
--   Seoul             9,981,619
--   São Paulo         9,968,485
-- ---------------------------------------------------------------------------
SELECT
  ci.ID,
  ci.Name AS City,
  co.Name AS Country,
  co.Continent,
  ci.Population
FROM city ci
INNER JOIN country co ON ci.CountryCode = co.Code
WHERE ci.Population > 5000000
ORDER BY ci.Population DESC;
