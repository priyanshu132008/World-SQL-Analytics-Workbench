# WorldScope Analytics — Global Population & Geographic Insights Using SQL

**Student:** Priyanshu Sawant  |  **Tools used:** MySQL 8.x (SQL) · Python 3.11 (verification & charts) · Next.js 15 (dashboard) · NVIDIA NIM (AI analyst)

**Live dashboard:** https://worldscope-analytics.netlify.app

Global Population & Geographic Insights Using SQL is a WorldScope Analytics project that analyses the MySQL World Database to understand countries, cities, continents, populations and languages. Using SQL, it finds the most populated countries and cities and shows how population is spread across continents. It also covers joining tables, building reports, automating them with stored procedures, and tracking data changes with triggers. The result is clear insights that help management make better decisions.

## 1. Project overview

The database holds the full register of the world's countries, territories, cities and languages, but the raw tables answer no management questions. This project turns them into a decision tool: a 24-task SQL suite (aggregations, joins, window functions, 4 stored procedures, a live audit trigger), an automated 33-check Python verification gate, and an interactive dashboard that non-technical stakeholders can click through. It is built for management and policy readers who need population, urbanisation and language-coverage facts — with every number traceable to a verified SQL statement.

## 2. Dataset

Source: the original, unedited `world.sql` MySQL dump — kept untouched in `Data/raw/world.sql`.

| Table | Rows | Columns | Content |
|---|---|---|---|
| `country` | 239 | 15 | 239 states, territories & dependencies (code, name, continent, region, population, surface area, life expectancy, GNP, capital…) |
| `city` | 4,079 | 5 | 4,079 recorded cities (name, country, district, population) |
| `countrylanguage` | 984 | 4 | 984 spoken-language records (% of population, official flag) |

Global ground truth: **6,078,749,450** people across 239 entries. The dataset is a static census snapshot (no time dimension), so no date range applies. Every section of the brief asked for is delivered by `sql/00`–`sql/06`: data exploration, relational joins, continent aggregations, window functions & subqueries, 4 stored procedures, and a live audit trigger.

## 3. Data preparation and checks

All checks are automated — `python-audit/verify_sql_suite.py` runs every query against a live MySQL 8.0 instance and asserts the ground truths; current result **33/33 passed**.

- **Row-count gates:** every run asserts `country = 239`, `city = 4,079`, `countrylanguage = 984`, `SUM(Population) = 6,078,749,450` before any report is produced.
- **Duplicate/consistency checks:** the 30,670-row 3-table join is reconciled against its deduplicated country summary (232 countries with cities AND language records) and against independently derived counts.
- **Data-quality gaps treated explicitly (not hidden):**
  - 7 uninhabited territories (ATA, ATF, BVT, HMD, IOT, SGS, UMI) have no capital and no cities → kept visible via `LEFT JOIN` + `COALESCE` as *"No Capital Listed"*, and isolated by `WHERE c.ID IS NULL`.
  - 49 territories list no official language (and 6 have no language rows at all) → `LEFT JOIN + COALESCE(SUM(CASE…), 0)` keeps all 239 countries with an honest count of 0.
  - Antarctica's 5 territories hold population 0 → all percentage denominators are wrapped in `NULLIF(..., 0)` so no division-by-zero can occur; Antarctica shows 0.00%.
- **Audit verification:** a controlled +1/−1 update-then-restore cycle proves `trg_city_population_after_update` logs `OLD.Population`, `NEW.Population`, delta, user and timestamp for every real change.
- The dashboard never edits the base data: the simulator applies updates in the engine layer and a **Reset baseline** restores the `world.sql` snapshot.

## 4. KPI definitions

| KPI | Definition (SQL) |
|---|---|
| Countries & Territories | `COUNT(*) FROM country` → **239** |
| Recorded Cities | `COUNT(*) FROM city` → **4,079** |
| Language Records | `COUNT(*) FROM countrylanguage` → **984** |
| Global Population | `SUM(country.Population)` → **6,078,749,450 (6.08B)** |
| Megacities over 5M | `COUNT(*) FROM city WHERE Population > 5000000` → **24** |
| Share of world (%) | continent `SUM(Population) × 100 / SUM(Population)` over all countries (e.g. Asia **60.95%**) |
| Share of continent (%) | country `Population × 100 / SUM(Population OF ITS continent)`, `NULLIF`-guarded |
| Avg country population | `ROUND(AVG(Population), 0)` per continent (e.g. Asia **72,647,563**) |
| Above continent average | `WHERE Population > (SELECT AVG(c2.Population) WHERE same Continent)` → **43 countries** |

## 5. Dashboard preview

**Executive Overview** *(also live at https://worldscope-analytics.netlify.app)*

![Dashboard — Global Overview](screenshots/dashboard/01_global_overview.png)

**Population Change Simulator — live audit trigger at work**

![Dashboard — Population Simulator](screenshots/dashboard/05_population_simulator.png)

**Real MySQL 8.0 console outputs** *(full set in `screenshots/mysql-outputs/01…06*.png`, verbatim logs beside each)*

![MySQL outputs](screenshots/mysql-outputs/05_stored_procedures.png)

The complete 4-page executive report is included as a PDF: `screenshots/World_SQL_Analytics_Report.pdf`.

## 6. Key findings

1. **Asia holds nearly two of every three people.** Its 3,705,025,700 residents equal **60.95%** of the world's 6.08B people across just 51 states — 5x more than second-place Africa.
2. **Three continents carry 85.87% of humanity.** Asia (60.95%), Africa (12.91%) and Europe (12.01%) are the only continents above 500M; the remaining four continents combined hold just 14.13%.
3. **Ten countries exceed 100 million residents**, led by China (1,277,558,000 — 34.48% of Asia) and India (1,013,662,000 — 27.36% of Asia); 43 countries sit above their continent's average country size.
4. **Urban concentration is real but narrow.** Exactly 24 cities top 5 million residents — led by Mumbai (Bombay) 10.50M, Seoul 9.98M and São Paulo 9.97M — while 4,055 recorded cities stay below that line.
5. **Language records are patchy at the edges.** 49 of 239 territories list **0 official languages**, 6 have no language records at all, and Switzerland leads the register with 4 official languages.

## 7. Recommendations

1. **Prioritise Asia in population-weighted planning.** Any capacity, service or market-sizing decision that treats continents equally would misallocate — Asia alone carries 60.95% of people (finding 1), so share weights should drive budgets and forecasts.
2. **Focus urban policy on the top 24 megacities.** They concentrate the largest populations on record (Mumbai 10.50M at the top) — infrastructure, healthcare and transport programmes should be sized for these 24 urban centres, not the 4,079-city average (finding 4).
3. **Close the register's blind spots before the next planning cycle.** 49 territories with no official language and 7 with no capital or cities make localisation and logistics estimates incomplete (finding 5) — commission data collection there, using Switzerland's 4-language coverage as the model for multilingual markets.

## 8. How to use the dashboard

Open https://worldscope-analytics.netlify.app (or run it locally, §10). Four things you can do, all without writing SQL:

- **Global Overview** — headline KPI cards, the continent comparison (highlighting the 3 continents above 500M), the top-10 leaderboard with continent-share bars, and the largest megacities.
- **Countries & Rankings** — filter the register five ways (all 239 · Asia/Europe/Africa · above 100M · above continent average · single continent), search any name, download the current view as CSV, and read the top-5-per-continent leaderboard.
- **Cities & Languages** — pick a country for its five largest cities with population-share bars, review official-language coverage, and browse the capitals directory (unrecorded territories flagged red), plus the deduplicated country–city–language table.
- **Continent Reports** — one continent roster + a full seven-continent scorecard (countries, totals, averages, largest & smallest entries).
- **Population Simulator** — search any city, press `+100,000` / `+5%` / `−100,000` or set a figure, and **Apply Population Update**: the audit log records Audit ID, city, country, previous/new population and net change the instant the change happens. **Reset baseline** restores the original `world.sql` numbers.
- **Ask Data Analyst** — the AI assistant button in the sidebar: plain-English questions about the dataset, answered with grounded, verified figures (four one-click questions included).

## 9. How to run

```bash
# 1. SQL suite against a live MySQL 8.x with world.sql loaded
cd sql && mysql -u root -p < 00_setup_and_verify.sql   # then 01…06 in order

# 2. Automated verification (33 checks)
python3 python-audit/verify_sql_suite.py

# 3. Executive report (charts + PDF)
pip install -r python-audit/requirements.txt
python3 python-audit/generate_executive_report.py

# 4. Dashboard (self-contained — no MySQL needed, an embedded SQL engine is seeded at build)
cd dashboard && npm install && npm run dev      # http://localhost:3000
npm run build                                   # zero-error production build
```

## 10. Repository structure

| File | Required? | What it contains |
|---|---|---|
| `README.md` | Yes | This file — summary, findings and recommendations |
| `Data/raw/world.sql` | Yes | The original dataset, exactly as received — never edited |
| `sql/00_setup_and_verify.sql` … `sql/06_audit_triggers.sql` | Yes | The 24 SQL tasks, 4 stored procedures, audit trigger — all idempotent MySQL 8.x |
| `dashboard/` | Yes | The finished Next.js dashboard app (deployed at the live URL) |
| `screenshots/dashboard/01…05*.png` | Yes | Full-page screenshots of the 5 finished dashboard views |
| `screenshots/mysql-outputs/01…06*.png` (+ `.txt`) | Extra | Real MySQL 8.0 console captures of every script — with verbatim session logs |
| `screenshots/World_SQL_Analytics_Report.pdf` | Reccom. | 4-page executive report PDF with charts |
| `python-audit/verify_sql_suite.py` | Extra | Automated 33-check verification of every query & edge case |
| `python-audit/generate_executive_report.py` | Extra | Chart + PDF report generator |
| `python-audit/requirements.txt` | Extra | Python dependencies for the tooling |

---

*Authored by Priyanshu Sawant. Every figure quoted above is a verified dataset fact — 33/33 automated checks passed against a live MySQL 8.0 instance.*
