/**
 * WorldScope Analytics — procedures.ts
 *
 * Parameterised, whitelisted equivalents of the four Objective 5 stored
 * procedures. On the live-MySQL backend the actual `CALL name(?)` is
 * attempted first; the SELECT below is the portable fallback the embedded
 * (sql.js) engine always uses.
 */

import type { Cell } from "@/lib/world-engine";

export const PROCEDURE_NAMES = new Set([
  "sp_countries_by_continent",
  "sp_top_cities_by_country",
  "sp_official_languages_per_country",
  "sp_continent_kpi_summary",
]);

export const PROCEDURES: Record<
  string,
  {
    label: string;
    purpose: string;
    /** accepted parameter shape */
    param: "continent" | "countryCode" | "none";
    createSql: string;
    sql: (params: { continent?: string; countryCode?: string }) => { sql: string; params: Cell[]; columns?: string[] };
  }
> = {
  sp_countries_by_continent: {
    label: "Continent roster",
    purpose: "Lists every state & territory of one continent, largest population first.",
    param: "continent",
    createSql: `CREATE PROCEDURE sp_countries_by_continent(IN p_continent VARCHAR(30))
BEGIN
  IF p_continent NOT IN ('Asia','Europe','North America','Africa',
                         'Oceania','Antarctica','South America') THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Invalid continent';
  END IF;

  SELECT Code, Name, Region, Population, LifeExpectancy, GNP
  FROM country
  WHERE Continent = p_continent
  ORDER BY Population DESC, Name;
END`,
    sql: ({ continent }) => ({
      sql: `SELECT Code, Name, Region, Population, LifeExpectancy, GNP
FROM country
WHERE Continent = ?
ORDER BY Population DESC, Name`,
      params: [continent ?? ""],
    }),
  },

  sp_top_cities_by_country: {
    label: "Country's five largest cities",
    purpose: "Returns a country's top 5 urban centres, with each city's share of the national population.",
    param: "countryCode",
    createSql: `CREATE PROCEDURE sp_top_cities_by_country(IN p_country_code CHAR(3))
BEGIN
  DECLARE v_count INT;
  SELECT COUNT(*) INTO v_count FROM country WHERE Code = p_country_code;

  IF v_count = 0 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Unknown country code';
  END IF;

  SELECT ci.ID, ci.Name AS City, ci.District, ci.Population
  FROM city ci
  WHERE ci.CountryCode = p_country_code
  ORDER BY ci.Population DESC
  LIMIT 5;
END`,
    sql: ({ countryCode }) => ({
      sql: `SELECT ci.ID, ci.Name AS City, ci.District, ci.Population,
       ROUND(100.0 * ci.Population /
             (SELECT SUM(c2.Population) FROM city c2
               WHERE c2.CountryCode = ci.CountryCode), 2) AS share_of_country_pct
FROM city ci
WHERE ci.CountryCode = ?
ORDER BY ci.Population DESC
LIMIT 5`,
      params: [countryCode ?? ""],
    }),
  },

  sp_official_languages_per_country: {
    label: "Official-language coverage",
    purpose: "Counts official languages per country — 'ALL' for the full register or one 3-letter code.",
    param: "countryCode",
    createSql: `CREATE PROCEDURE sp_official_languages_per_country(IN p_country_code CHAR(3))
BEGIN
  IF p_country_code = 'ALL' THEN
    SELECT co.Code, co.Name AS Country,
           COALESCE(SUM(CASE WHEN cl.IsOfficial = 'T' THEN 1 ELSE 0 END), 0)
             AS official_language_count
    FROM country co
    LEFT JOIN countrylanguage cl ON cl.CountryCode = co.Code
    GROUP BY co.Code, co.Name
    ORDER BY official_language_count DESC, co.Name;
  ELSE
    SELECT co.Code, co.Name AS Country,
           COALESCE(SUM(CASE WHEN cl.IsOfficial = 'T' THEN 1 ELSE 0 END), 0)
             AS official_language_count
    FROM country co
    LEFT JOIN countrylanguage cl ON cl.CountryCode = co.Code
    WHERE co.Code = p_country_code
    GROUP BY co.Code, co.Name
    ORDER BY official_language_count DESC;
  END IF;
END`,
    sql: ({ countryCode }) =>
      countryCode === "ALL"
        ? {
            sql: `SELECT co.Code, co.Name AS Country,
       COALESCE(SUM(CASE WHEN cl.IsOfficial = 'T' THEN 1 ELSE 0 END), 0)
         AS official_language_count
FROM country co
LEFT JOIN countrylanguage cl ON cl.CountryCode = co.Code
GROUP BY co.Code, co.Name
ORDER BY official_language_count DESC, co.Name`,
            params: [],
          }
        : {
            sql: `SELECT co.Code, co.Name AS Country,
       COALESCE(SUM(CASE WHEN cl.IsOfficial = 'T' THEN 1 ELSE 0 END), 0)
         AS official_language_count
FROM country co
LEFT JOIN countrylanguage cl ON cl.CountryCode = co.Code
WHERE co.Code = ?
GROUP BY co.Code, co.Name
ORDER BY official_language_count DESC`,
            params: [countryCode ?? ""],
          },
  },

  sp_continent_kpi_summary: {
    label: "Continent key figures",
    purpose: "One row per continent: countries, total, average, largest & smallest country populations.",
    param: "none",
    createSql: `CREATE PROCEDURE sp_continent_kpi_summary()
BEGIN
  SELECT Continent, COUNT(*) AS countries,
         SUM(Population) AS total_population,
         ROUND(AVG(Population), 0) AS avg_country_population,
         MAX(Population) AS max_country_population,
         MIN(Population) AS min_country_population
  FROM country
  GROUP BY Continent
  ORDER BY total_population DESC;
END`,
    sql: () => ({
      sql: `SELECT Continent, COUNT(*) AS countries,
       SUM(Population) AS total_population,
       ROUND(AVG(Population), 0) AS avg_country_population,
       MAX(Population) AS max_country_population,
       MIN(Population) AS min_country_population,
       (SELECT c3.Name FROM country c3 WHERE c3.Continent = co.Continent
         ORDER BY c3.Population DESC LIMIT 1) AS largest_country,
       (SELECT c3.Name FROM country c3 WHERE c3.Continent = co.Continent
         ORDER BY c3.Population ASC LIMIT 1) AS smallest_country
FROM country co
GROUP BY Continent
ORDER BY total_population DESC`,
      params: [],
    }),
  },
};
