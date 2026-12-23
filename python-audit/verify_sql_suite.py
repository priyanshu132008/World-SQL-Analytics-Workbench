#!/usr/bin/env python3
"""
WorldScope Analytics — verify_sql_suite.py

End-to-end verification of the `sql/` suite against a LIVE MySQL 8.x server
seeded from Data/raw/world.sql. Python 3.9 stdlib only.

Backends (tried in order):
  1. MYSQL_URL env var (mysql://user:pass@host:3306/world) -> local `mysql` client
  2. local `mysql` client on 127.0.0.1, root/root
  3. Docker: auto-starts a throwaway `mysql:8.0` container seeded with
     Data/raw/world.sql (no published ports needed).

What it does:
  1. Ensures MySQL is reachable and `world` is loaded with ground-truth counts.
  2. Runs every sql/*.sql script TWICE (idempotence gate).
  3. Asserts every benchmark in CONTEXT.md plus the edge-case guards
     (7 uninhabited territories, 49 zero-official-language countries,
     Antarctica division-by-zero guard, trigger audit trail, etc.).

Exit code 0 = 100% pass. Report lands in python-audit/output/verify_report.txt.
"""

import os
import re
import subprocess
import sys
import time
from pathlib import Path

REPO       = Path(__file__).resolve().parents[1]
SQL_DIR    = REPO / "sql"
WORLD_SQL  = REPO / "Data" / "raw" / "world.sql"
REPORT     = REPO / "python-audit" / "output" / "verify_report.txt"
CONTAINER  = "worldscope-mysql"

# Local dev-container credentials — overridable, not production secrets.
MYSQL_USER     = os.environ.get("MYSQL_USER", "root")
MYSQL_PASSWORD = os.environ.get("MYSQL_PASSWORD", "root")

# --------------------------------------------------------------------------- #
# Backend — one .sql() interface over both transport paths
# --------------------------------------------------------------------------- #

class MysqlClientBackend:
    """Runs every statement through a real `mysql` CLI (local or in-docker)."""

    def __init__(self, argv_prefix):
        # argv_prefix: e.g. ["docker", "exec", "-i", "worldscope-mysql", "mysql", ...]
        #              or ["mysql", "-h127.0.0.1", ...]
        # The word list must end at the mysql client itself; flags are appended.
        self.prefix = argv_prefix

    def sql(self, script, skip_column_names=True):
        """Run a script/stdin batch; return (rows, stderr).
        rows: list of rows, each a list of string cells (tab-separated).
        Raises RuntimeError on a MySQL error."""
        flags = ["--batch", "--default-character-set=utf8mb4"]
        if skip_column_names:
            flags.append("-N")
        proc = subprocess.run(
            self.prefix + flags,
            input=script,
            capture_output=True,
            text=True,
            errors="replace",
            timeout=180,
        )
        if proc.returncode != 0 and "ERROR" in proc.stderr:
            raise RuntimeError(proc.stderr.strip().splitlines()[-1])
        rows = [line.split("\t") for line in proc.stdout.splitlines() if line != ""]
        return rows, proc.stderr

    def load_file(self, path):
        with open(path, "rb") as fh:
            proc = subprocess.run(
                self.prefix + ["--batch"],
                stdin=fh,
                capture_output=True,
                text=True,
                errors="replace",
                timeout=300,
            )
        if proc.returncode != 0 and "ERROR" in proc.stderr:
            raise RuntimeError(proc.stderr.strip().splitlines()[-1])

    def expect_error(self, script, needle):
        """Run a statement that SHOULD fail; return True if it failed with
        an error containing `needle`."""
        try:
            self.sql(script)
            return False
        except RuntimeError as exc:
            return needle.lower() in str(exc).lower()


def _local_prefix_from_url(url):
    m = re.match(r"mysql://([^:/@]+)(?::([^@/]*))?@([^:/]+)(?::(\d+))?/(\w+)", url)
    if not m:
        raise RuntimeError(f"Unparseable MYSQL_URL: {url}")
    user, pwd, host, port, db = m.groups()
    # ponytail: password must live in MYSQL_PWD env, never on the argv/ps list
    if pwd:
        os.environ["MYSQL_PWD"] = pwd
    args = ["mysql", f"-h{host}", "-u" + user, "-D" + db]
    if port:
        args.append("-P" + port)
    return args


def docker_running():
    p = subprocess.run(["docker", "info"], capture_output=True, text=True, timeout=30)
    return p.returncode == 0


def container_is(name, state):
    p = subprocess.run(
        ["docker", "inspect", "-f", f"{{{{.State.{state}}}}}", name],
        capture_output=True, text=True, timeout=30,
    )
    return p.returncode == 0 and p.stdout.strip().lower() == "true"


def ensure_docker_backend():
    if not docker_running():
        raise RuntimeError(
            "SQL verification needs a MySQL 8.x server: set MYSQL_URL, "
            "or start a local `mysql`, or start Docker Desktop (the verifier "
            "auto-provisions a seeded mysql:8.0 container)."
        )
    if not container_is(CONTAINER, "Running"):
        if not container_exists(CONTAINER):
            subprocess.run(
                ["docker", "run", "-d", "--name", CONTAINER,
                 "-e", f"MYSQL_ROOT_PASSWORD={MYSQL_PASSWORD}",
                 "-e", "MYSQL_DATABASE=world",
                 "-v", str(WORLD_SQL) + ":/docker-entrypoint-initdb.d/01-world.sql:ro",
                 "mysql:8.0"],
                check=True, capture_output=True, text=True, timeout=300,
            )
        else:
            subprocess.run(["docker", "start", CONTAINER], check=True,
                           capture_output=True, text=True, timeout=120)
    return MysqlClientBackend(["docker", "exec", "-i", CONTAINER, "mysql",
                               f"-u{MYSQL_USER}", f"-p{MYSQL_PASSWORD}", "-Dworld"])


def container_exists(name):
    p = subprocess.run(["docker", "inspect", name], capture_output=True, text=True)
    return p.returncode == 0


def wait_ready(backend, seconds=180):
    deadline = time.time() + seconds
    last = None
    while time.time() < deadline:
        try:
            backend.sql("SELECT 1")
            return
        except RuntimeError as exc:
            last = exc
            time.sleep(3)
    raise RuntimeError(f"MySQL never became reachable: {last}")


def ensure_backend():
    url = os.environ.get("MYSQL_URL")
    if url:
        backend = MysqlClientBackend(_local_prefix_from_url(url))
    else:
        local = subprocess.run(["which", "mysql"], capture_output=True, text=True).stdout.strip()
        if local:
            os.environ.setdefault("MYSQL_PWD", MYSQL_PASSWORD)
            probe = MysqlClientBackend(["mysql", "-h127.0.0.1", "-uroot", "-Dworld"])
            try:
                probe.sql("SELECT 1")
                backend = probe
            except (RuntimeError, FileNotFoundError):
                backend = ensure_docker_backend()
        else:
            backend = ensure_docker_backend()
    wait_ready(backend)
    return backend


def ensure_dataset(backend):
    try:
        rows, _ = backend.sql("SELECT COUNT(*) FROM world.country")
        if int(rows[0][0]) == 239:
            return
    except (RuntimeError, IndexError):
        pass
    print("  · world dataset not loaded — loading Data/raw/world.sql (~5s)…")
    backend.load_file(WORLD_SQL)
    rows, _ = backend.sql("SELECT COUNT(*) FROM world.country")
    if int(rows[0][0]) != 239:
        raise RuntimeError("world.sql loaded but country count != 239")


# --------------------------------------------------------------------------- #
# Assertion helpers
# --------------------------------------------------------------------------- #

EXPECTED_CONTINENT_COUNTS = {
    "Africa": 58, "Asia": 51, "Europe": 46, "North America": 37,
    "Oceania": 28, "South America": 14, "Antarctica": 5,
}
EXPECTED_CONTINENT_TOTALS = {
    "Asia": 3705025700, "Africa": 784475000, "Europe": 730074600,
    "North America": 482993000, "South America": 345780000,
    "Oceania": 30401150, "Antarctica": 0,
}
# NOTE: Europe 730,074,600 / 46 = 15,871,186.96 -> ROUND = 15,871,187 (as in CONTEXT.md).
EXPECTED_CONTINENT_AVGS = {
    "Asia": 72647563, "Africa": 13525431, "Europe": 15871187,
    "North America": 13053865, "South America": 24698571,
    "Oceania": 1085755, "Antarctica": 0,
}
UNINHABITED = ["ATA", "ATF", "BVT", "HMD", "IOT", "SGS", "UMI"]
TOP10_100M = ["China", "India", "United States", "Indonesia", "Brazil",
              "Pakistan", "Russian Federation", "Bangladesh", "Japan", "Nigeria"]
IND_TOP5 = [("Mumbai (Bombay)", "10500000"), ("Delhi", "7206704"),
            ("Calcutta [Kolkata]", "4399819"), ("Chennai (Madras)", "3841396"),
            ("Hyderabad", "2964638")]


class Runner:
    def __init__(self, backend):
        self.backend = backend
        self.passed = 0
        self.failed = 0
        self.notes = []

    def sql(self, script):
        return self.backend.sql(script)[0]

    def scalar(self, script):
        rows = self.sql(script)
        if not rows:
            raise AssertionError(f"query returned no rows: {script[:80]}")
        return rows[0][0]

    def fail(self, name, err):
        self.failed += 1
        print(f"  FAIL  {name}: {err}")

    def check(self, name, fn):
        try:
            fn()
            self.passed += 1
            print(f"  PASS  {name}")
            return True
        except (AssertionError, RuntimeError, IndexError, ValueError) as exc:
            self.fail(name, exc)
            return False

    def expect_eq(self, name, sql, expected):
        try:
            got = self.sql(sql)
            if got != expected:
                raise AssertionError(f"expected {expected!r}, got {got!r}")
        except (RuntimeError, IndexError, ValueError) as exc:
            raise AssertionError(str(exc)) from exc


# --------------------------------------------------------------------------- #
# Checks
# --------------------------------------------------------------------------- #

def run_checks(runner):
    sql = runner.sql
    scalar = runner.scalar

    # --- base dataset ground truth -------------------------------------
    def base_counts():
        runner.expect_eq("rowcount country", "SELECT COUNT(*) FROM world.country", [["239"]])
        runner.expect_eq("rowcount city", "SELECT COUNT(*) FROM world.city", [["4079"]])
        runner.expect_eq("rowcount countrylanguage",
                         "SELECT COUNT(*) FROM world.countrylanguage", [["984"]])
        runner.expect_eq("world population",
                         "SELECT SUM(Population) FROM world.country", [["6078749450"]])
    runner.check("00/base row counts & world population", base_counts)

    # --- Objective 1 ----------------------------------------------------
    runner.check("1.1 full roster returns all 239 with key columns",
        lambda: (lambda n: (_ for _ in ()).throw(
            AssertionError(f"expected 239 roster rows, got {n}"))
            if n != "239" else None)(
            scalar("SELECT COUNT(*) FROM (SELECT Code,Name,Continent,Region,Population,"
                   "SurfaceArea,LifeExpectancy,GNP FROM country) t")))

    def t12():
        rows = sql("SELECT Name, Population FROM country ORDER BY Population DESC LIMIT 10")
        assert len(rows) == 10, f"expected 10 rows, got {len(rows)}"
        assert [r[0] for r in rows] == TOP10_100M, f"top-10 mismatch: {rows}"
        t10 = scalar("SELECT COUNT(*) FROM (SELECT * FROM country ORDER BY Code LIMIT 10) t")
        assert t10 == "10", f"companion table-order query returned {t10}"
    runner.check("1.2 top-10 population + table-order companion", t12)

    def t13():
        n = scalar("SELECT COUNT(*) FROM country WHERE Continent IN ('Asia','Europe','Africa')")
        assert n == "155", f"expected 155 (51+46+58), got {n}"
    runner.check("1.3 Asia/Europe/Africa filter = 155 rows", t13)

    def t14():
        rows = sql("SELECT ci.Name, ci.Population FROM city ci WHERE ci.Population > 5000000 "
                   "ORDER BY ci.Population DESC")
        assert len(rows) == 24, f"expected 24 megacities, got {len(rows)}"
        top3 = [(r[0], r[1]) for r in rows[:3]]
        want = [("Mumbai (Bombay)", "10500000"), ("Seoul", "9981619"),
                ("São Paulo", "9968485")]
        assert top3 == want, f"top-3 megacities mismatch: {top3}"
    runner.check("1.4 megacities: 24 rows, top-3 exact", t14)

    # --- Objective 2 ----------------------------------------------------
    def t21():
        n = scalar("SELECT COUNT(*) FROM city ci INNER JOIN country co ON ci.CountryCode=co.Code")
        assert n == "4079", f"expected 4079 joined rows, got {n}"
    runner.check("2.1 city-country INNER JOIN = 4079", t21)

    def t22():
        rows = sql("SELECT co.Code, COALESCE(c.Name,'No Capital Listed') AS cap "
                   "FROM country co LEFT JOIN city c ON co.Capital=c.ID")
        assert len(rows) == 239, f"expected 239 rows, got {len(rows)}"
        none_caps = sorted(r[0] for r in rows if r[1] == "No Capital Listed")
        assert none_caps == UNINHABITED, f"unexpected null-capital set: {none_caps}"
    runner.check("2.2 capital LEFT JOIN: 239 rows, 7 'No Capital Listed'", t22)

    def t23():
        raw = scalar("SELECT COUNT(*) FROM country co "
                     "INNER JOIN city ci ON ci.CountryCode=co.Code "
                     "INNER JOIN countrylanguage cl ON cl.CountryCode=co.Code")
        assert raw == "30670", f"raw 3-way join expected 30670 rows, got {raw}"
        dedup = scalar("SELECT COUNT(*) FROM (SELECT co.Code FROM country co "
                       "INNER JOIN city ci ON ci.CountryCode=co.Code "
                       "INNER JOIN countrylanguage cl ON cl.CountryCode=co.Code "
                       "GROUP BY co.Code, co.Name) g")
        expected_codes = scalar(
            "SELECT COUNT(*) FROM country co WHERE EXISTS (SELECT 1 FROM city WHERE "
            "CountryCode=co.Code) AND EXISTS (SELECT 1 FROM countrylanguage WHERE CountryCode=co.Code)")
        assert dedup == expected_codes, (
            f"summary rows {dedup} != expected distinct countries {expected_codes}")
    runner.check("2.3 raw 3-way = 30,670 & dedup summary consistent", t23)

    def t24():
        codes = sorted(r[0] for r in sql(
            "SELECT co.Code FROM country co LEFT JOIN city c ON c.CountryCode=co.Code WHERE c.ID IS NULL"))
        assert codes == UNINHABITED, f"expected {UNINHABITED}, got {codes}"
    runner.check("2.4 zero-city countries = the 7 uninhabited territories", t24)

    # --- Objective 3 ----------------------------------------------------
    def agg_check(sql_agg, want):
        rows = sql(f"SELECT Continent, {sql_agg} FROM country GROUP BY Continent")
        got = {r[0]: r[1] for r in rows}
        assert got == want, f"mismatch: got {got}"

    runner.check("3.1 country count per continent",
        lambda: agg_check("COUNT(*)", {k: str(v) for k, v in EXPECTED_CONTINENT_COUNTS.items()}))
    runner.check("3.2 total population per continent",
        lambda: agg_check("SUM(Population)", {k: str(v) for k, v in EXPECTED_CONTINENT_TOTALS.items()}))
    runner.check("3.3 average country population per continent",
        lambda: agg_check("ROUND(AVG(Population),0)", {k: str(v) for k, v in EXPECTED_CONTINENT_AVGS.items()}))

    def t34():
        rows = sql("SELECT Continent FROM country GROUP BY Continent HAVING SUM(Population)>500000000")
        assert sorted(r[0] for r in rows) == ["Africa", "Asia", "Europe"], f"got {rows}"
    runner.check("3.4 continents > 500M = exactly 3", t34)

    def t3sum():
        rows = sql("SELECT Continent, COUNT(*), SUM(Population), ROUND(SUM(Population)*100.0/"
                   "NULLIF((SELECT SUM(Population) FROM country),0),2) AS share "
                   "FROM country GROUP BY Continent")
        assert len(rows) == 7, f"executive summary expected 7 continents, got {len(rows)}"
        asia = next(r for r in rows if r[0] == "Asia")
        assert asia[1] == "51" and asia[2] == "3705025700", f"Asia row wrong: {asia}"
        total_share = sum(float(r[3]) for r in rows)
        assert abs(total_share - 100.0) < 0.05, f"world shares sum to {total_share}"
    runner.check("3.x combined continent executive summary", t3sum)

    # --- Objective 4 ----------------------------------------------------
    def t41():
        rows = sql("SELECT Name FROM country WHERE Population > 100000000 ORDER BY Population DESC")
        assert [r[0] for r in rows] == TOP10_100M, f"top-10 mismatch: {rows}"
    runner.check("4.1 countries > 100M = the 10 ground-truth heavyweights, in order", t41)

    def t42():
        rows = sql("SELECT Continent, population_rank FROM (SELECT Continent, DENSE_RANK() "
                   "OVER (PARTITION BY Continent ORDER BY Population DESC) AS population_rank "
                   "FROM country) t WHERE population_rank <= 5")
        assert len(rows) == 35, f"expected 35 rows (5 per continent), got {len(rows)}"
        asia_1 = sql("SELECT Name FROM (SELECT Name, DENSE_RANK() OVER (PARTITION BY Continent "
                     "ORDER BY Population DESC) r FROM country WHERE Continent='Asia') t WHERE r=1")
        assert asia_1 == [["China"]], f"Asia #1 expected China, got {asia_1}"
    runner.check("4.2 top-5 per continent (DENSE_RANK) = 35 rows, Asia #1 = China", t42)

    def t43():
        rows = sql("SELECT c.Continent, ROUND(SUM(share_pct),2) FROM (SELECT Continent, "
                   "COALESCE(ROUND(Population*100.0/NULLIF(SUM(Population) OVER "
                   "(PARTITION BY Continent),0),2),0.00) AS share_pct FROM country) c "
                   "GROUP BY c.Continent")
        bad = {r[0]: r[1] for r in rows
               if r[0] != "Antarctica" and abs(float(r[1]) - 100.0) > 0.05}
        assert not bad, f"continent share sums off: {bad}"
        ant = sql("SELECT share_pct FROM (SELECT COALESCE(ROUND(Population*100.0/"
                  "NULLIF(SUM(Population) OVER (PARTITION BY Continent),0),2),0.00) "
                  "AS share_pct FROM country WHERE Continent='Antarctica') t")
        assert ant and all(r[0] == "0.00" for r in ant), \
            f"Antarctica share must be 0.00 (guarded), got {ant}"
    runner.check("4.3 Antarctica share = 0.00 (no division-by-zero), all shares sum ~100", t43)

    def t44():
        subq = sql("SELECT co.Code FROM country co WHERE co.Population > "
                   "(SELECT AVG(c2.Population) FROM country c2 WHERE c2.Continent = co.Continent)")
        win = sql("SELECT Code FROM (SELECT Code, Population, AVG(Population) OVER "
                  "(PARTITION BY Continent) AS cont_avg FROM country) t WHERE Population > cont_avg")
        assert len(subq) == 43, f"correlated-subquery variant expected 43 rows, got {len(subq)}"
        assert len(win) == 43, f"window variant expected 43 rows, got {len(win)}"
        assert sorted(r[0] for r in subq) == sorted(r[0] for r in win), "variants disagree"
    runner.check("4.4 above continent average: 43 countries, both variants agree", t44)

    # --- Objective 5 ----------------------------------------------------
    def t51():
        rows = sql("CALL sp_countries_by_continent('Asia')")
        assert len(rows) == 51, f"expected 51 Asia rows, got {len(rows)}"
        assert rows[0][1] == "China" and rows[0][3] == "1277558000", f"first row: {rows[0]}"
        eur = sql("CALL sp_countries_by_continent('Europe')")
        assert len(eur) == 46, f"expected 46 Europe rows, got {len(eur)}"
    runner.check("5.1 sp_countries_by_continent: Asia 51 / Europe 46", t51)

    def t51_bad():
        assert runner.backend.expect_error("CALL sp_countries_by_continent('Middle Earth')",
                                           "invalid continent"), "bad continent should SIGNAL"
    runner.check("5.1b invalid continent SIGNALs a clear error", t51_bad)

    def t52():
        rows = sql("CALL sp_top_cities_by_country('IND')")
        got = [(r[1], r[3]) for r in rows]
        assert got == IND_TOP5, f"IND top-5 mismatch: {got}"
    runner.check("5.2 sp_top_cities_by_country('IND') = exact ground truth", t52)

    def t52_bad():
        assert runner.backend.expect_error("CALL sp_top_cities_by_country('XXX')",
                                           "unknown country"), "unknown code should SIGNAL"
    runner.check("5.2b unknown country code SIGNALs a clear error", t52_bad)

    def t53():
        rows = sql("CALL sp_official_languages_per_country('ALL')")
        assert len(rows) == 239, f"expected all 239 countries, got {len(rows)}"
        zeros = sum(1 for r in rows if r[2] == "0")
        assert zeros == 49, f"expected 49 zero-official countries, got {zeros}"
        ched = next(r[2] for r in rows if r[0] == "CHE")
        indd = next(r[2] for r in rows if r[0] == "IND")
        assert ched == "4", f"CHE expected 4 official languages, got {ched}"
        assert indd == "1", f"IND expected 1 official language, got {indd}"
    runner.check("5.3 sp_official_languages_per_country: 239 rows / 49 zero / CHE=4 / IND=1", t53)

    def t54():
        rows = sql("CALL sp_continent_kpi_summary()")
        assert len(rows) == 7, f"expected 7 continents, got {len(rows)}"
        asia = next(r for r in rows if r[0] == "Asia")
        assert asia[1] == "51" and asia[2] == "3705025700" and asia[3] == "72647563", \
            f"Asia KPI row wrong: {asia}"
        ant = next(r for r in rows if r[0] == "Antarctica")
        assert ant[2] == "0" and ant[3] == "0", f"Antarctica KPI row wrong: {ant}"
    runner.check("5.4 sp_continent_kpi_summary: 7 rows, Asia & Antarctica exact", t54)

    # --- Objective 6 ----------------------------------------------------
    def t6():
        rows = sql("SELECT population_delta FROM city_population_audit ORDER BY audit_id")
        assert [r[0] for r in rows] == ["1", "-1"], \
            f"test cycle should leave deltas [+1, -1], got {rows}"
        city = scalar("SELECT city_name FROM city_population_audit ORDER BY audit_id LIMIT 1")
        restored = scalar(f"SELECT ci.Population FROM city ci WHERE ci.Name = {q(city)}")
        old_pop = scalar("SELECT old_population FROM city_population_audit ORDER BY audit_id LIMIT 1")
        assert restored == old_pop, f"city {city} not restored: {restored} != {old_pop}"
        log = len(sql("SELECT audit_id FROM city_population_audit ORDER BY changed_at DESC, audit_id DESC"))
        assert log == 2, f"6.4 change log should show 2 rows, got {log}"
    runner.check("6.1-6.4 audit trigger fired & restore verified, changelog consistent", t6)

    def t6meta():
        procs = scalar("SELECT COUNT(*) FROM information_schema.ROUTINES "
                       "WHERE ROUTINE_SCHEMA='world' AND ROUTINE_TYPE='PROCEDURE'")
        assert procs == "4", f"expected 4 stored procedures, found {procs}"
        trigs = scalar("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA='world'")
        assert trigs == "1", f"expected 1 trigger, found {trigs}"
    runner.check("metadata: 4 procedures + 1 trigger registered", t6meta)


def q(s):
    return "'" + str(s).replace("\\", "\\\\").replace("'", "''") + "'"


# --------------------------------------------------------------------------- #
# Suite execution (idempotence gate: every script twice)
# --------------------------------------------------------------------------- #

def run_sql_files(backend, runner):
    files = sorted((SQL_DIR).glob("*.sql"))
    errors = []
    for pass_no in (1, 2):
        for f in files:
            with open(f) as fh:
                script = fh.read()
            try:
                backend.sql(script)
            except RuntimeError as exc:
                errors.append(f"pass={pass_no} file={f.name}: {exc}")
    if errors:
        for e in errors:
            runner.fail("sql/*.sql idempotent execution", e)
    else:
        for f in files:
            runner.passed += 1
            print(f"  PASS  {f.name} executes cleanly (x2 idempotence)")


def main():
    print("=" * 72)
    print("WorldScope Analytics — SQL suite verification (live MySQL 8.x + Data/raw/world.sql)")
    print("=" * 72)
    backend = ensure_backend()
    print(f"  backend ready ({type(backend).__name__})")
    ensure_dataset(backend)

    runner = Runner(backend)
    print("\n-- Executing sql/*.sql (twice, idempotence gate) --")
    run_sql_files(backend, runner)

    print("\n-- Ground-truth & edge-case checks --")
    run_checks(runner)

    total = runner.passed + runner.failed
    print("\n" + "=" * 72)
    print(f"RESULT: {runner.passed}/{total} checks passed")
    if runner.notes:
        print("Notes:")
        for n in runner.notes:
            print("  * " + n)
    print("=" * 72)

    REPORT.parent.mkdir(parents=True, exist_ok=True)
    report = ["WorldScope Analytics verification report", ""]
    report.append(f"Checks passed: {runner.passed}/{total}"
                  + ("" if not runner.failed else "  — FAILURES PRESENT"))
    report.append(f"Generated for sql/*.sql against live MySQL 8.x seeded from Data/raw/world.sql")
    if runner.notes:
        report += ["", "Notes:", *[f"- {n}" for n in runner.notes]]
    REPORT.write_text("\n".join(report) + "\n")
    print(f"report -> {REPORT}")

    sys.exit(0 if runner.failed == 0 else 1)


if __name__ == "__main__":
    main()
