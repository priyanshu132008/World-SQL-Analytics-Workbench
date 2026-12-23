/**
 * WorldScope Analytics — world-engine.ts
 *
 * Self-contained in-memory relational engine for the World dataset.
 *
 * Two interchangeable providers behind one interface:
 *  - Embedded (default): sql.js (SQLite WASM) seeded at process start from
 *    src/data/world-seed.json — which is generated from Data/raw/world.sql by
 *    scripts/generate-seed.mjs at build time. Fully self-contained; this is
 *    the Netlify/Vercel deployment path.
 *  - Live MySQL (optional): when MYSQL_URL is set, whitelist-authored SQL
 *    runs against a real MySQL 8.x server that already has the sql/ suite
 *    applied (procedures + audit trigger live).
 *
 * Every statement executed here is authored server-side in lib/tasks.ts and
 * lib/procedures.ts — client input can only select among whitelisted
 * statements, never compose arbitrary SQL.
 */
import seed from "@/data/world-seed.json";
import { TASKS } from "@/lib/tasks";
import { PROCEDURES } from "@/lib/procedures";
import { CONTINENTS } from "@/lib/constants";
export { CONTINENTS };
export type Continent = (typeof CONTINENTS)[number];

export type Cell = string | number | null;
export type QueryResult = { columns: string[]; rows: Cell[][] };
export type PagedResult = QueryResult & { total: number; page: number; pageSize: number };

export const DATASET_COUNTS = seed.meta.counts;
export const WORLD_POPULATION = 6078749450;
export const BACKEND_LABEL = process.env.MYSQL_URL
  ? `Live MySQL 8.x (MYSQL_URL)`
  : `Embedded sql.js seeded from Data/raw/world.sql`;

/* ------------------------------------------------------------------ */
/* Provider primitives                                                */
/* ------------------------------------------------------------------ */

type RawResult = { columns: string[]; rows: Cell[][] };

let sqlJsDb: import("sql.js").Database | null = null;
let sqlJsInit: Promise<import("sql.js").Database> | null = null;

async function getSqlite(): Promise<import("sql.js").Database> {
  if (sqlJsDb) return sqlJsDb;
  if (!sqlJsInit) sqlJsInit = initSqlite();
  return sqlJsInit;
}

async function initSqlite() {
  const initSqlJs = (await import("sql.js")).default;
  const SQL = await initSqlJs();
  const db = new SQL.Database();

  db.exec(`
    CREATE TABLE country (Code TEXT PRIMARY KEY, Name TEXT, Continent TEXT, Region TEXT,
      SurfaceArea REAL, IndepYear INTEGER, Population INTEGER, LifeExpectancy REAL,
      GNP REAL, GNPOld REAL, LocalName TEXT, GovernmentForm TEXT, HeadOfState TEXT,
      Capital INTEGER, Code2 TEXT);
    CREATE TABLE city (ID INTEGER PRIMARY KEY, Name TEXT, CountryCode TEXT,
      District TEXT, Population INTEGER);
    CREATE TABLE countrylanguage (CountryCode TEXT, Language TEXT, IsOfficial TEXT,
      Percentage REAL, PRIMARY KEY (CountryCode, Language));
    CREATE TABLE city_population_audit (
      audit_id INTEGER PRIMARY KEY AUTOINCREMENT,
      city_id INTEGER NOT NULL, city_name TEXT NOT NULL, country_code TEXT NOT NULL,
      old_population INTEGER NOT NULL, new_population INTEGER NOT NULL,
      population_delta INTEGER NOT NULL, changed_by TEXT NOT NULL,
      changed_at TEXT NOT NULL DEFAULT (datetime('now')));
  `);

  const insert = (table: string, rows: Cell[][]) => {
    const placeholders = rows[0].map(() => "?").join(",");
    const stmt = db.prepare(`INSERT INTO ${table} VALUES (${placeholders})`);
    for (const row of rows) {
      stmt.run(row as never);
    }
    stmt.free();
  };
  insert("country", seed.country as Cell[][]);
  insert("city", seed.city as Cell[][]);
  insert("countrylanguage", seed.countrylanguage as Cell[][]);
  db.exec("CREATE INDEX idx_city_cc ON city(CountryCode); CREATE INDEX idx_lang_cc ON countrylanguage(CountryCode);");

  sqlJsDb = db;
  return db;
}

const mysqlPool: { p: import("mysql2/promise").Pool | null } = { p: null };

async function getMysql() {
  if (!mysqlPool.p) {
    const mysql = await import("mysql2/promise");
    const url = new URL(process.env.MYSQL_URL as string);
    mysqlPool.p = mysql.createPool({
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace("/", ""),
      connectionLimit: 4,
    });
  }
  return mysqlPool.p;
}

/* ------------------------------------------------------------------ */
/* Query execution (SELECT-only helpers)                              */
/* ------------------------------------------------------------------ */

async function execSqlite(sql: string, params: Cell[] = []): Promise<RawResult> {
  const db = await getSqlite();
  const stmt = db.prepare(sql);
  stmt.bind(params as never);
  const columns: string[] = [];
  const rows: Cell[][] = [];
  while (stmt.step()) {
    if (columns.length === 0) stmt.getColumnNames().forEach((c) => columns.push(c));
    rows.push(stmt.get() as Cell[]);
  }
  stmt.free();
  return { columns, rows };
}

async function execMysql(sql: string, params: Cell[] = []): Promise<RawResult> {
  const pool = await getMysql();
  const [rrows, fields] = await pool.query(sql, params as never);
  const frows = rrows as Record<string, Cell>[];
  const columns = (fields as { name: string }[]).map((f) => f.name);
  const rows = frows.map((r) => columns.map((c) => {
    const v = r[c];
    return v === undefined ? null : (typeof v === "object" && v !== null ? String(v) : (v as Cell));
  }));
  return { columns, rows };
}

function exec(sql: string, params: Cell[] = []): Promise<RawResult> {
  return process.env.MYSQL_URL ? execMysql(sql, params) : execSqlite(sql, params);
}

/* ------------------------------------------------------------------ */
/* Whitelisted operations                                             */
/* ------------------------------------------------------------------ */

export async function runTask(taskId: string, page = 0, pageSize = 250): Promise<PagedResult> {
  const task = TASKS.find((t) => t.id === taskId);
  if (!task) throw new Error(`Unknown task ${taskId}`);
  const totalRows = await exec(`SELECT COUNT(*) AS n FROM (${task.sql}) counted`, []);
  const total = Number(totalRows.rows[0][0]);
  const res = await exec(`${task.sql} LIMIT ? OFFSET ?`, [pageSize, page * pageSize]);
  // sqlite: LIMIT/OFFSET appended after final ORDER BY — always valid here.
  return { columns: res.columns, rows: res.rows, total, page, pageSize };
}

export async function callProcedure(
  name: string,
  params: { continent?: string; countryCode?: string }
): Promise<RawResult> {
  const proc = PROCEDURES[name];
  if (!proc) throw new Error(`Unknown procedure ${name}`);

  if (process.env.MYSQL_URL) {
    // Prefer the real stored procedure; degrade to the equivalent SELECT.
    try {
      const args = params.continent ?? params.countryCode;
      return args
        ? await execMysql(`CALL ${name}(?)`, [args])
        : await execMysql(`CALL ${name}()`, []);
    } catch {
      const q = proc.sql(params);
      return await execMysql(q.sql, q.params);
    }
  }
  const q = proc.sql(params);
  return exec(q.sql, q.params);
}

export type AuditRow = {
  audit_id: number; city_name: string; country: string; country_code: string;
  old_population: number; new_population: number; population_delta: number;
  changed_by: string; changed_at: string;
};

const AUDIT_SQL = `
  SELECT a.audit_id, a.city_name, co.Name AS country, a.country_code,
         a.old_population, a.new_population, a.population_delta,
         a.changed_by, a.changed_at
  FROM city_population_audit a
  LEFT JOIN country co ON co.Code = a.country_code
  ORDER BY a.changed_at DESC, a.audit_id DESC`;

export async function getAudit(): Promise<AuditRow[]> {
  const res = await exec(AUDIT_SQL, []);
  return res.rows.map((r) => ({
    audit_id: Number(r[0]),
    city_name: String(r[1]),
    country: String(r[2]),
    country_code: String(r[3]),
    old_population: Number(r[4]),
    new_population: Number(r[5]),
    population_delta: Number(r[6]),
    changed_by: String(r[7]),
    changed_at: String(r[8]),
  }));
}

export async function updateCityPopulation(cityId: number, newPopulation: number): Promise<{
  changed: boolean; city: { id: number; name: string; population: number } | null;
  audit: AuditRow[]; message?: string;
}> {
  const before = await exec(
    "SELECT ID, Name, CountryCode, Population FROM city WHERE ID = ?", [cityId]);
  if (before.rows.length === 0) {
    throw new Error(`City ${cityId} not found`);
  }
  const [, name, , oldPop] = before.rows[0];

  if (Number(oldPop) === newPopulation) {
    return {
      changed: false, city: { id: cityId, name: String(name), population: Number(oldPop) },
      audit: await getAudit(), message: "New population equals the current value — nothing to audit.",
    };
  }

  if (process.env.MYSQL_URL) {
    // Live provider: the real AFTER UPDATE trigger fired on the actual UPDATE.
    await exec("UPDATE city SET Population = ? WHERE ID = ?", [newPopulation, cityId]);
    return { changed: true, city: { id: cityId, name: String(name), population: newPopulation }, audit: await getAudit() };
  }

  await exec("UPDATE city SET Population = ? WHERE ID = ?", [newPopulation, cityId]);
  await exec(
    `INSERT INTO city_population_audit
       (city_id, city_name, country_code, old_population, new_population,
        population_delta, changed_by)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [cityId, name, before.rows[0][2], oldPop, newPopulation,
     newPopulation - Number(oldPop), "web-workbench@" + (process.env.HOSTNAME || "workbench")]);

  const city = await exec("SELECT ID, Name, Population FROM city WHERE ID = ?", [cityId]);
  return {
    changed: true,
    city: { id: Number(city.rows[0][0]), name: String(city.rows[0][1]), population: Number(city.rows[0][2]) },
    audit: await getAudit(),
  };
}

export async function resetAuditBaseline(): Promise<{ reset: boolean; audit: AuditRow[]; message: string }> {
  if (process.env.MYSQL_URL) {
    // Restore every audited city to its oldest recorded previous population,
    // then clear the audit log (mirrors the sql/06 restore cycle).
    const oldest = await exec(
      `SELECT city_id, (SELECT old_population FROM city_population_audit a2
        WHERE a2.city_id = a.city_id ORDER BY a2.audit_id ASC LIMIT 1) AS old_pop
       FROM city_population_audit a GROUP BY city_id`, []);
    for (const [cid, oldPop] of oldest.rows) {
      await exec("UPDATE city SET Population = ? WHERE ID = ?", [oldPop, cid]);
    }
    try {
      await exec("TRUNCATE TABLE city_population_audit", []);
    } catch {
      await exec("DELETE FROM city_population_audit", []);
    }
    return { reset: true, audit: [], message: `Restored ${oldest.rows.length} audited cities to their baseline populations.` };
  }
  sqlJsDb = null;
  sqlJsInit = null;
  await getSqlite();
  return { reset: true, audit: [], message: "Simulated dataset restored to the world.sql baseline." };
}

export async function getBackendLabel(): Promise<string> {
  if (!process.env.MYSQL_URL) return BACKEND_LABEL;
  try {
    const res = await exec("SELECT COALESCE(@@version, 'n/a')", []);
    return `Live MySQL ${res.rows[0][0]}`;
  } catch {
    return BACKEND_LABEL;
  }
}

/** Server-rendered feed for the Executive Overview workspace. */
export async function getOverview() {
  const continents = await exec(
    `SELECT Continent, COUNT(*) AS countries, SUM(Population) AS total_population,
       ROUND(AVG(Population), 0) AS avg_country_population,
       ROUND(SUM(Population) * 100.0 /
             NULLIF((SELECT SUM(Population) FROM country), 0), 2) AS world_share_pct
     FROM country GROUP BY Continent ORDER BY total_population DESC`, []);
  const top10 = await exec(
    `SELECT co.Name, co.Continent, co.Population,
       ROUND(co.Population * 100.0 /
             NULLIF((SELECT SUM(Population) FROM country c2
                      WHERE c2.Continent = co.Continent), 0), 2)
         AS continent_share_pct
     FROM country co
     WHERE co.Population > 100000000
     ORDER BY co.Population DESC`, []);
  const megaCount = await exec(
    `SELECT COUNT(*) FROM city WHERE Population > 5000000`, []);
  const megacities = await exec(
    `SELECT ci.Name AS City, co.Name AS Country, co.Continent, ci.Population
     FROM city ci JOIN country co ON ci.CountryCode = co.Code
     WHERE ci.Population > 5000000 ORDER BY ci.Population DESC LIMIT 8`, []);
  return {
    continents: continents.rows as Cell[][],
    top10: top10.rows as Cell[][],
    worldPopulation: WORLD_POPULATION,
    megacitiesCount: Number(megaCount.rows[0][0]),
    megacities: megacities.rows as Cell[][],
  };
}

/* Re-export types the UI consumes */
export { TASKS } from "@/lib/tasks";
export { PROCEDURES } from "@/lib/procedures";
