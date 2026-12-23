#!/usr/bin/env node
/**
 * WorldScope Analytics — generate-seed.mjs
 *
 * Parses ../Data/raw/world.sql into web/src/data/world-seed.json so the
 * deployed Next.js app needs no database server: the embedded sql.js engine
 * is seeded from this JSON at runtime (see src/lib/world-engine.ts).
 *
 * Runs automatically before every `next build` (package.json "prebuild").
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const WORLD_SQL = resolve(here, "..", "..", "Data", "raw", "world.sql");
const OUT = resolve(here, "..", "src", "data", "world-seed.json");

// Table schemas in the dump's column order.
const TABLES = {
  country: {
    columns: ["Code", "Name", "Continent", "Region", "SurfaceArea", "IndepYear",
      "Population", "LifeExpectancy", "GNP", "GNPOld", "LocalName",
      "GovernmentForm", "HeadOfState", "Capital", "Code2"],
  },
  city: {
    columns: ["ID", "Name", "CountryCode", "District", "Population"],
  },
  countrylanguage: {
    columns: ["CountryCode", "Language", "IsOfficial", "Percentage"],
  },
};

/** Parse one VALUES (...) payload into typed cells, honouring 'strings',
 *  MySQL \' escapes and bare numbers/NULL. */
function parseValues(payload) {
  const cells = [];
  let cur = "";
  let inStr = false;
  for (let i = 0; i < payload.length; i++) {
    const ch = payload[i];
    if (inStr) {
      if (ch === "\\") {                    // MySQL escape: \' \\ etc — take next char literally
        cur += payload[++i];
      } else if (ch === "'") {
        inStr = false;
      } else {
        cur += ch;
      }
    } else if (ch === "'") {
      inStr = true;
    } else if (ch === ",") {
      cells.push(finishCell(cur.trim()));
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(finishCell(cur.trim()));
  return cells;
}

function finishCell(raw) {
  if (raw === "" || raw.toUpperCase() === "NULL") return null;
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

const rows = { country: [], city: [], countrylanguage: [] };
let inserted = 0;

const text = readFileSync(WORLD_SQL, "utf8");
const re = /^INSERT INTO `(city|country|countrylanguage)` VALUES \((.*)\);$/;
for (const line of text.split("\n")) {
  const m = re.exec(line.trim());
  if (!m) continue;
  const values = parseValues(m[2]);
  const cols = TABLES[m[1]].columns.length;
  if (values.length !== cols) {
    throw new Error(`${m[1]}: parsed ${values.length} values, expected ${cols}: ${line.slice(0, 80)}`);
  }
  rows[m[1]].push(values);
  inserted++;
}

const out = {
  meta: {
    generatedFrom: "Data/raw/world.sql",
    counts: {
      country: rows.country.length,
      city: rows.city.length,
      countrylanguage: rows.countrylanguage.length,
    },
  },
  country: rows.country,
  city: rows.city,
  countrylanguage: rows.countrylanguage,
};

if (rows.country.length !== 239 || rows.city.length !== 4079 ||
    rows.countrylanguage.length !== 984) {
  throw new Error(`Seed ground truth mismatch: ${JSON.stringify(out.meta.counts)}`);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(out));
console.log(`world-seed.json: ${inserted} rows -> ${OUT} (${out.meta.counts.country} countries / ${out.meta.counts.city} cities / ${out.meta.counts.countrylanguage} languages)`);
