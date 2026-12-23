/**
 * WorldScope Analytics — tasks.ts
 *
 * The whitelisted analytical query catalogue (Objectives 1-4, plus the
 * deduplicated companion view for Task 2.3). Every statement here is authored
 * server-side only — the client can never inject SQL.
 *
 * SQL is written to execute identically on SQLite (sql.js) and MySQL 8.x.
 */

export type TaskObjective = {
  id: string;
  name: string;
  question: string;
  takeaway: string;
};

export type TaskDef = TaskObjective & {
  /** the authentic MySQL 8.x statement (also runs on the embedded SQLite engine) */
  sql: string;
  /** true when the result set is large enough to need server pagination */
  paginated?: boolean;
};

export const TASKS: TaskDef[] = [
  {
    id: "1.1",
    name: "1.1 — Country registry",
    question: "What does the full country register look like?",
    takeaway:
      "The master list of all 239 states, territories and dependencies — every other report reconciles against it.",
    sql: `SELECT Code, Name, Continent, Region, Population, SurfaceArea, LifeExpectancy, GNP
FROM country
ORDER BY Name`,
  },
  {
    id: "1.2",
    name: "1.2 — Top 10 most populous countries",
    question: "Which countries carry the world's population?",
    takeaway:
      "Ten countries hold over 100 million residents each; China and India alone account for about one in three people.",
    sql: `SELECT Code, Name, Continent, Population
FROM country
ORDER BY Population DESC
LIMIT 10`,
  },
  {
    id: "1.2b",
    name: "1.2 (companion) — First 10 rows, raw table order",
    question: "What does the raw register look like before any sorting?",
    takeaway:
      "Viewed in primary-key (clustered) order, the register opens alphabetically — a reminder that business order is applied by queries, not storage.",
    sql: `SELECT Code, Name, Continent, Population
FROM country
ORDER BY Code
LIMIT 10`,
  },
  {
    id: "1.3",
    name: "1.3 — Asia, Europe & Africa focus",
    question: "Which countries sit in the three headline continents?",
    takeaway:
      "155 states across Asia, Europe and Africa — the focus geographies of the executive brief.",
    sql: `SELECT Code, Name, Continent, Region, Population
FROM country
WHERE Continent IN ('Asia', 'Europe', 'Africa')
ORDER BY Continent, Population DESC, Name`,
  },
  {
    id: "1.4",
    name: "1.4 — Megacities above 5 million",
    question: "Which cities top five million residents?",
    takeaway:
      "Exactly 24 megacities, led by Mumbai (Bombay) at 10.50M, Seoul at 9.98M and São Paulo at 9.97M.",
    sql: `SELECT ci.ID, ci.Name AS City, co.Name AS Country, co.Continent, ci.Population
FROM city ci
INNER JOIN country co ON ci.CountryCode = co.Code
WHERE ci.Population > 5000000
ORDER BY ci.Population DESC`,
  },
  {
    id: "2.1",
    name: "2.1 — Cities with their countries (inner join)",
    question: "How do cities relate to their countries and continents?",
    takeaway:
      "Every one of the 4,079 cities maps to exactly one country — the inner join preserves the full city table.",
    sql: `SELECT ci.ID, ci.Name AS City, co.Name AS Country, co.Continent,
       ci.District, ci.Population
FROM city ci
INNER JOIN country co ON ci.CountryCode = co.Code
ORDER BY co.Continent, co.Name, ci.Population DESC`,
  },
  {
    id: "2.2",
    name: "2.2 — Countries with their capitals (outer join)",
    question: "Which countries show which capitals — including the ones without any?",
    takeaway:
      "Seven uninhabited territories (ATA, ATF, BVT, HMD, IOT, SGS, UMI) list no capital; the outer join keeps them visible as \"No Capital Listed\".",
    sql: `SELECT co.Code, co.Name AS Country, co.Continent,
       COALESCE(c.Name, 'No Capital Listed') AS Capital, co.Population
FROM country co
LEFT JOIN city c ON co.Capital = c.ID
ORDER BY co.Name`,
  },
  {
    id: "2.3",
    name: "2.3 (raw) — Countries × cities × languages",
    question: "What happens when one country meets its cities AND its languages?",
    takeaway:
      "The relational model EXPANDS: 30,670 rows covering 232 countries — one row per city-and-language combination. Read with care; the summary view is the stakeholder-friendly cut.",
    sql: `SELECT co.Code, co.Name AS Country, ci.Name AS City, ci.District,
       cl.Language, cl.IsOfficial, cl.Percentage
FROM country co
INNER JOIN city ci ON ci.CountryCode = co.Code
INNER JOIN countrylanguage cl ON cl.CountryCode = co.Code
ORDER BY co.Code, ci.Name, cl.Language`,
    paginated: true,
  },
  {
    id: "2.3_dedup",
    name: "2.3 (summary) — One row per country",
    question: "How big is each country's city-and-language footprint?",
    takeaway:
      "The same story, collapsed: one row per country with recorded city and language counts plus the comma-separated lists.",
    sql: `SELECT co.Code, co.Name AS Country,
       COUNT(DISTINCT ci.ID) AS cities_recorded,
       COUNT(DISTINCT cl.Language) AS languages_spoken,
       GROUP_CONCAT(DISTINCT ci.Name) AS cities,
       GROUP_CONCAT(DISTINCT cl.Language) AS languages
FROM country co
INNER JOIN city ci ON ci.CountryCode = co.Code
INNER JOIN countrylanguage cl ON cl.CountryCode = co.Code
GROUP BY co.Code, co.Name
ORDER BY co.Name`,
  },
  {
    id: "2.4",
    name: "2.4 — Countries with zero recorded cities",
    question: "Which countries have no cities on the books at all?",
    takeaway:
      "Exactly 7 rows — the uninhabited territories ATA, ATF, BVT, HMD, IOT, SGS and UMI.",
    sql: `SELECT co.Code, co.Name AS Country, co.Continent, co.Region, co.Population
FROM country co
LEFT JOIN city c ON c.CountryCode = co.Code
WHERE c.ID IS NULL
ORDER BY co.Code`,
  },
  {
    id: "3.1",
    name: "3.1 — Countries per continent",
    question: "How many countries sit on each continent?",
    takeaway:
      "Africa (58) edges out Asia (51); Antarctica's five territories complete the register.",
    sql: `SELECT Continent, COUNT(*) AS country_count
FROM country
GROUP BY Continent
ORDER BY country_count DESC, Continent`,
  },
  {
    id: "3.2",
    name: "3.2 — Total population per continent",
    question: "How many people live on each continent?",
    takeaway:
      "Asia's 3.71B residents are 60.95% of the world; the next two continents (Africa, Europe) are an order of magnitude smaller.",
    sql: `SELECT Continent, SUM(Population) AS total_population
FROM country
GROUP BY Continent
ORDER BY total_population DESC`,
  },
  {
    id: "3.3",
    name: "3.3 — Average country population per continent",
    question: "How big is the average country on each continent?",
    takeaway:
      "The average Asian country is 5x the size of the average Oceanian one; Antarctica averages zero.",
    sql: `SELECT Continent, ROUND(AVG(Population), 0) AS avg_country_population
FROM country
GROUP BY Continent
ORDER BY avg_country_population DESC`,
  },
  {
    id: "3.4",
    name: "3.4 — Continents above 500 million",
    question: "Which continents hold more than half a billion people?",
    takeaway:
      "Exactly three qualify: Asia, Africa and Europe — the demographic core of the brief.",
    sql: `SELECT Continent, SUM(Population) AS total_population
FROM country
GROUP BY Continent
HAVING SUM(Population) > 500000000
ORDER BY total_population DESC`,
  },
  {
    id: "4.1",
    name: "4.1 — Countries above 100 million",
    question: "Who are the ten demographic heavyweights?",
    takeaway:
      "China (1.28B), India (1.01B) and the United States (278.36M) lead a list of exactly ten.",
    sql: `SELECT Code, Name, Continent, Population, GNP
FROM country
WHERE Population > 100000000
ORDER BY Population DESC`,
  },
  {
    id: "4.2",
    name: "4.2 — Top 5 within each continent (analytic ranking)",
    question: "Who leads each continent, not just the world?",
    takeaway:
      "Dense ranking within continents surfaces regional leaders — Antarctica's five territories all rank because all five are listed.",
    sql: `WITH ranked AS (
  SELECT Code, Name, Continent, Population,
         DENSE_RANK() OVER (PARTITION BY Continent
                            ORDER BY Population DESC) AS population_rank
  FROM country
)
SELECT Code, Name, Continent, Population, population_rank
FROM ranked
WHERE population_rank <= 5
ORDER BY Continent, population_rank, Name`,
  },
  {
    id: "4.3",
    name: "4.3 — Share of continent population",
    question: "How dominant is each country inside its own continent?",
    takeaway:
      "China alone holds 34.48% of Asia; the zero-population denominator guard keeps Antarctica at 0.00% instead of crashing.",
    sql: `SELECT Code, Name, Continent, Population,
       COALESCE(ROUND(Population * 100.0
         / NULLIF(SUM(Population) OVER (PARTITION BY Continent), 0), 2), 0.00)
         AS continent_share_pct
FROM country
ORDER BY Continent, continent_share_pct DESC, Name`,
  },
  {
    id: "4.4",
    name: "4.4 — Above their own continent's average",
    question: "Which countries outperform their continental average?",
    takeaway:
      "Exactly 43 countries beat their own continent's average country size — a peer-group comparison, not a global one.",
    sql: `SELECT co.Code, co.Name, co.Continent, co.Population,
       (SELECT ROUND(AVG(c2.Population), 0) FROM country c2
         WHERE c2.Continent = co.Continent) AS continent_avg
FROM country co
WHERE co.Population > (
  SELECT AVG(c2.Population) FROM country c2
   WHERE c2.Continent = co.Continent
)
ORDER BY co.Continent, co.Population DESC`,
  },
  {
    id: "4.5",
    name: "4.5 — Top 5 per continent, share of continent",
    question: "Who leads each continent, and by what margin?",
    takeaway:
      "The regional leaderboard: the five most populous states of every continent with each one's share of the continent.",
    sql: `WITH ranked AS (
  SELECT Code, Name, Continent, Population,
         DENSE_RANK() OVER (PARTITION BY Continent
                            ORDER BY Population DESC) AS population_rank
  FROM country
)
SELECT Code, Name, Continent, Population,
       ROUND(Population * 100.0 /
             NULLIF((SELECT SUM(c2.Population) FROM country c2
                      WHERE c2.Continent = ranked.Continent), 0), 2)
         AS continent_share_pct
FROM ranked
WHERE population_rank <= 5
ORDER BY Continent, Population DESC`,
  },
];

export const TASK_IDS = new Set(TASKS.map((t) => t.id));
