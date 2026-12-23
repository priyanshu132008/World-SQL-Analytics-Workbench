#!/usr/bin/env node
/**
 * WorldScope Analytics — dashboard screenshot capture (submission package).
 * Requires `npm install --no-save playwright` (module) + an installed Chromium
 * (`npx playwright install chromium`). Run: node scripts/screenshot-dashboards.mjs
 * while `npm run start` is serving on :3000.
 */
import { chromium } from "playwright";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "..", "..", "screenshots", "dashboard");

const pages = [
  ["", "01_global_overview"],
  ["countries", "02_countries_rankings"],
  ["cities-languages", "03_cities_languages"],
  ["continents", "04_continent_reports"],
  ["simulator", "05_population_simulator"],
];

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await ctx.newPage();
for (const [path, name] of pages) {
  await page.goto(`http://localhost:3000/${path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log(`${name}.png captured`);
}
await browser.close();
