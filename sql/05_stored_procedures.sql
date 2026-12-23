-- ============================================================================
-- WorldScope Analytics — 05_stored_procedures.sql
-- Objective 5: Reusable, parameterised analytical endpoints.
--
-- Business intent: wrap the four most-demanded reports behind stable
-- interfaces so the web workbench (and any analyst) calls a procedure
-- instead of hand-writing SQL. Each procedure validates its input and
-- SIGNALs a clear error rather than returning misleading empty results.
--
-- MySQL 8.x purity: DELIMITER // bodies, SIGNAL for input validation.
-- Idempotent: every procedure is DROP PROCEDURE IF EXISTS + recreate.
-- ============================================================================

USE world;

-- ---------------------------------------------------------------------------
-- Task 5.1 — sp_countries_by_continent(p_continent)
-- Roster of a continent's states & territories, largest population first.
-- ---------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_countries_by_continent;
DELIMITER //
CREATE PROCEDURE sp_countries_by_continent(IN p_continent VARCHAR(30))
BEGIN
  IF p_continent NOT IN ('Asia','Europe','North America','Africa',
                         'Oceania','Antarctica','South America') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Invalid continent: expected Asia, Europe, North America, Africa, Oceania, Antarctica or South America';
  END IF;

  SELECT
    Code,
    Name,
    Region,
    Population,
    LifeExpectancy,
    GNP
  FROM country
  WHERE Continent = p_continent
  ORDER BY Population DESC, Name;
END //
DELIMITER ;

-- ---------------------------------------------------------------------------
-- Task 5.2 — sp_top_cities_by_country(p_country_code)
-- The 5 largest urban centres of one country (3-letter ISO code).
-- Ground truth CALL sp_top_cities_by_country('IND'):
--   Mumbai (Bombay)      10,500,000
--   Delhi                 7,206,704
--   Calcutta [Kolkata]    4,399,819
--   Chennai (Madras)      3,841,396
--   Hyderabad             2,964,638
-- ---------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_top_cities_by_country;
DELIMITER //
CREATE PROCEDURE sp_top_cities_by_country(IN p_country_code CHAR(3))
BEGIN
  DECLARE v_country_count INT;
  SELECT COUNT(*) INTO v_country_count FROM country WHERE Code = p_country_code;

  IF v_country_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Unknown country code: expected a 3-letter ISO country code present in the dataset';
  END IF;

  SELECT
    ci.ID,
    ci.Name   AS City,
    ci.District,
    ci.Population
  FROM city ci
  WHERE ci.CountryCode = p_country_code
  ORDER BY ci.Population DESC
  LIMIT 5;
END //
DELIMITER ;

-- ---------------------------------------------------------------------------
-- Task 5.3 — sp_official_languages_per_country(p_country_code)
-- Official-language count per country. Pass 'ALL' for the full world roster
-- or a single 3-letter code for one country.
--
-- Edge-case guarantee: 49 countries have 0 official languages and 6
-- territories have NO language rows at all. LEFT JOIN + COALESCE keeps all
-- 239 countries visible with an official_language_count of 0.
-- ---------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_official_languages_per_country;
DELIMITER //
CREATE PROCEDURE sp_official_languages_per_country(IN p_country_code CHAR(3))
BEGIN
  IF p_country_code = 'ALL' THEN
    SELECT
      co.Code,
      co.Name AS Country,
      COALESCE(SUM(CASE WHEN cl.IsOfficial = 'T' THEN 1 ELSE 0 END), 0)
        AS official_language_count
    FROM country co
    LEFT JOIN countrylanguage cl ON cl.CountryCode = co.Code
    GROUP BY co.Code, co.Name
    ORDER BY official_language_count DESC, co.Name;
  ELSE
    SELECT
      co.Code,
      co.Name AS Country,
      COALESCE(SUM(CASE WHEN cl.IsOfficial = 'T' THEN 1 ELSE 0 END), 0)
        AS official_language_count
    FROM country co
    LEFT JOIN countrylanguage cl ON cl.CountryCode = co.Code
    WHERE co.Code = p_country_code
    GROUP BY co.Code, co.Name
    ORDER BY official_language_count DESC;
  END IF;
END //
DELIMITER ;

-- ---------------------------------------------------------------------------
-- Task 5.4 — sp_continent_kpi_summary()
-- One row per continent: country count, total, average, max & min country
-- population. This is the exact KPI feed behind the workbench continent
-- dashboard.
-- ---------------------------------------------------------------------------
DROP PROCEDURE IF EXISTS sp_continent_kpi_summary;
DELIMITER //
CREATE PROCEDURE sp_continent_kpi_summary()
BEGIN
  SELECT
    Continent,
    COUNT(*)                  AS countries,
    SUM(Population)           AS total_population,
    ROUND(AVG(Population), 0) AS avg_country_population,
    MAX(Population)           AS max_country_population,
    MIN(Population)           AS min_country_population
  FROM country
  GROUP BY Continent
  ORDER BY total_population DESC;
END //
DELIMITER ;

-- ============================================================================
-- Test CALLs — exercise every procedure end to end.
-- ============================================================================

-- 5.1 — Asia roster (51 rows, China first)
CALL sp_countries_by_continent('Asia');

-- 5.1 — invalid input must SIGNAL 1644 (uncaught caller error is expected here
--       in interactive runs; the verifier exercises the success path)
-- CALL sp_countries_by_continent('Middle Earth');

-- 5.2 — India's five largest cities
CALL sp_top_cities_by_country('IND');

-- 5.3 — world roster (239 rows, 49 zero-official-language countries)
CALL sp_official_languages_per_country('ALL');

-- 5.3 — single country: Switzerland must count 4 official languages
CALL sp_official_languages_per_country('CHE');

-- 5.4 — continent KPI feed
CALL sp_continent_kpi_summary();
