-- ============================================================================
-- WorldScope Analytics — 02_relational_joins.sql
-- Objective 2: Relating the three tables — countries, cities, languages.
--
-- Business intent: connect the entity tables into the relational reports the
-- brief needs, while making the edge cases explicit and survivable:
--   * 7 uninhabited territories have Capital IS NULL and zero city rows
--     (ATA, ATF, BVT, HMD, IOT, SGS, UMI) — LEFT JOIN keeps them visible.
--   * 6 territories have zero language rows — the raw 3-way INNER JOIN
--     drops them, so the GROUP_CONCAT summary shows the deduplicated view
--     alongside the raw relational expansion.
--
-- Idempotent: read-only SELECTs, safe to run any number of times.
-- ============================================================================

USE world;

-- ---------------------------------------------------------------------------
-- Task 2.1 — Every city with its country and continent (INNER JOIN)
-- 4,079 rows expected: each city belongs to exactly one country.
-- ---------------------------------------------------------------------------
SELECT
  ci.ID,
  ci.Name         AS City,
  co.Name         AS Country,
  co.Continent,
  ci.District,
  ci.Population
FROM city ci
INNER JOIN country co ON ci.CountryCode = co.Code
ORDER BY co.Continent, co.Name, ci.Population DESC;

-- ---------------------------------------------------------------------------
-- Task 2.2 — Each country with its capital city (LEFT JOIN + COALESCE)
-- 239 rows expected. The 7 uninhabited territories (ATA, ATF, BVT, HMD,
-- IOT, SGS, UMI) have no capital on record and must still appear —
-- labelled 'No Capital Listed' rather than silently dropped.
-- ---------------------------------------------------------------------------
SELECT
  co.Code,
  co.Name         AS Country,
  co.Continent,
  COALESCE(c.Name, 'No Capital Listed') AS Capital,
  co.Population
FROM country co
LEFT JOIN city c ON co.Capital = c.ID
ORDER BY co.Name;

-- ---------------------------------------------------------------------------
-- Task 2.3 (a) — Raw 3-table relational report (30,670 rows)
-- countries x cities x languages, joined on the shared country code.
-- Kept raw on purpose: it shows how the relational model EXPANDS one country
-- into city x language combinations. Compare with the deduplicated summary
-- below before quoting any number to stakeholders.
-- ---------------------------------------------------------------------------
SELECT
  co.Code,
  co.Name         AS Country,
  ci.Name         AS City,
  ci.District,
  cl.Language,
  cl.IsOfficial,
  cl.Percentage
FROM country co
INNER JOIN city ci             ON ci.CountryCode     = co.Code
INNER JOIN countrylanguage cl  ON cl.CountryCode     = co.Code
ORDER BY co.Code, ci.Name, cl.Language;

-- ---------------------------------------------------------------------------
-- Task 2.3 (b) — Deduplicated country summary (GROUP_CONCAT)
-- One row per country: how many cities are recorded, how many languages are
-- spoken, and the comma-separated lists themselves. Territories with no
-- language rows drop out of this INNER-JOIN summary by design.
-- ---------------------------------------------------------------------------
SELECT
  co.Code,
  co.Name         AS Country,
  COUNT(DISTINCT ci.ID)      AS cities_recorded,
  COUNT(DISTINCT cl.Language) AS languages_spoken,
  GROUP_CONCAT(DISTINCT ci.Name  ORDER BY ci.Name  SEPARATOR ', ') AS cities,
  GROUP_CONCAT(DISTINCT cl.Language ORDER BY cl.Language SEPARATOR ', ') AS languages
FROM country co
INNER JOIN city ci             ON ci.CountryCode     = co.Code
INNER JOIN countrylanguage cl  ON cl.CountryCode     = co.Code
GROUP BY co.Code, co.Name
ORDER BY co.Name;

-- ---------------------------------------------------------------------------
-- Task 2.4 — Countries with zero recorded cities
-- Exactly 7 rows expected (ATA, ATF, BVT, HMD, IOT, SGS, UMI):
-- uninhabited territories where no urban settlement exists in the dataset.
-- ---------------------------------------------------------------------------
SELECT
  co.Code,
  co.Name     AS Country,
  co.Continent,
  co.Region,
  co.Population
FROM country co
LEFT JOIN city c ON c.CountryCode = co.Code
WHERE c.ID IS NULL
ORDER BY co.Code;
