-- ============================================================================
-- WorldScope Analytics — 06_audit_triggers.sql
-- Objective 6: Governance — a change log for city population edits.
--
-- Business intent: whenever a city's population figure changes, governance
-- must be able to answer WHO changed it, WHEN, and by HOW MUCH. An AFTER
-- UPDATE trigger writes every real change to city_population_audit; the
-- controlled test cycle proves the mechanism live without corrupting the
-- base dataset.
--
-- Idempotent: CREATE TABLE IF NOT EXISTS + DROP TRIGGER IF EXISTS.
-- Re-run behaviour: the controlled test cycle TRUNCATEs the audit table
-- first so re-runs stay deterministic (expected = 2 audit rows). Remove the
-- TRUNCATE line to accumulate history across runs instead.
-- ============================================================================

USE world;

-- ---------------------------------------------------------------------------
-- Task 6.1 — Audit log table
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS city_population_audit (
  audit_id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  city_id           INT             NOT NULL,
  city_name         CHAR(35)        NOT NULL,
  country_code      CHAR(3)         NOT NULL,
  old_population    INT             NOT NULL,
  new_population    INT             NOT NULL,
  population_delta  INT             NOT NULL,
  changed_by        VARCHAR(128)    NOT NULL,
  changed_at        TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (audit_id),
  KEY idx_city_id     (city_id),
  KEY idx_changed_at  (changed_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4;

-- ---------------------------------------------------------------------------
-- Task 6.2 — AFTER UPDATE trigger on city
-- Fires only when the population actually changed (OLD <> NEW);
-- name/country edits are untouched data and are not audited.
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_city_population_after_update;
DELIMITER //
CREATE TRIGGER trg_city_population_after_update
AFTER UPDATE ON city
FOR EACH ROW
BEGIN
  IF OLD.Population <> NEW.Population THEN
    INSERT INTO city_population_audit
      (city_id, city_name, country_code,
       old_population, new_population, population_delta, changed_by)
    VALUES
      (OLD.ID, OLD.Name, OLD.CountryCode,
       OLD.Population, NEW.Population,
       NEW.Population - OLD.Population,
       CURRENT_USER());
  END IF;
END //
DELIMITER ;

-- ---------------------------------------------------------------------------
-- Task 6.3 — Controlled live test (non-destructive)
-- Take the first city, bump its population by +1, read the audit trail,
-- then restore the exact original value. The `city` table ends this script
-- byte-identical to the base dataset while two audit rows prove the trigger:
--   row 1: delta +1  (the test write)
--   row 2: delta -1  (the restore)
-- ---------------------------------------------------------------------------
TRUNCATE TABLE city_population_audit;

SELECT @test_id := ID, @test_city := Name, @test_orig := Population
  FROM city ORDER BY ID LIMIT 1;

UPDATE city SET Population = @test_orig + 1 WHERE ID = @test_id;

UPDATE city SET Population = @test_orig     WHERE ID = @test_id;

-- Sanity: the audited city is back at its original population.
SELECT @test_city AS audited_city,
       @test_orig  AS restored_population,
       (SELECT Population FROM city WHERE ID = @test_id) AS current_population,
       COUNT(*)    AS audit_rows_written
FROM city_population_audit;

-- ---------------------------------------------------------------------------
-- Task 6.4 — Retrieve the complete change log
-- Newest first; second sort key keeps same-timestamp entries in write order.
-- ---------------------------------------------------------------------------
SELECT
  audit_id,
  city_id,
  city_name,
  country_code,
  old_population,
  new_population,
  population_delta,
  changed_by,
  changed_at
FROM city_population_audit
ORDER BY changed_at DESC, audit_id DESC;
