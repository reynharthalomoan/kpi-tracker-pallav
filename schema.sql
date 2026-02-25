-- =============================================================================
-- KPI Benchmarking System - Supabase/Postgres Schema V1
-- Consolidated: ENUMs, DDL, Constraints, Triggers, Views, Seed Data
--
-- DEPLOYMENT (Supabase SQL Editor):
--   1. Open Supabase Dashboard -> SQL Editor
--   2. Create new query
--   3. Paste this entire file
--   4. Run (single execution; order is correct: enums -> tables -> constraints ->
--      triggers -> views -> seed)
--   5. No split required; run as one script
-- =============================================================================

-- -----------------------------------------------------------------------------
-- A) ENUMS
-- -----------------------------------------------------------------------------
CREATE TYPE kpi_type AS ENUM ('NUMERIC', 'BINARY', 'INDEX');
CREATE TYPE polarity AS ENUM ('HIGHER_IS_BETTER', 'LOWER_IS_BETTER');

-- -----------------------------------------------------------------------------
-- B) TABLES
-- -----------------------------------------------------------------------------

CREATE TABLE department_groups (
    id SERIAL PRIMARY KEY,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL
);

CREATE TABLE sub_departments (
    id SERIAL PRIMARY KEY,
    department_group_id INT NOT NULL REFERENCES department_groups(id),
    code TEXT NOT NULL,
    name TEXT NOT NULL,
    UNIQUE(department_group_id, code)
);

CREATE TABLE owners (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE clients (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL
);

CREATE TABLE kpis (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    short_definition TEXT,
    input_instruction TEXT,
    unit_of_measure TEXT,
    department_group_id INT NOT NULL REFERENCES department_groups(id),
    sub_department_id INT NOT NULL REFERENCES sub_departments(id),
    owner_id INT NOT NULL REFERENCES owners(id),
    kpi_type kpi_type NOT NULL,
    polarity polarity NOT NULL,
    is_client_kpi BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE monthly_kpi_records (
    id SERIAL PRIMARY KEY,
    month TEXT NOT NULL,
    kpi_id INT NOT NULL REFERENCES kpis(id),
    client_id INT REFERENCES clients(id),
    target_value NUMERIC,
    actual_numeric NUMERIC,
    actual_text TEXT,
    outstanding_amount NUMERIC,
    target_amount NUMERIC,
    actual_collected NUMERIC,
    commentary TEXT,
    evidence_link TEXT,
    is_locked BOOLEAN NOT NULL DEFAULT FALSE
);

-- -----------------------------------------------------------------------------
-- C) CONSTRAINTS & INDEXES
-- -----------------------------------------------------------------------------

-- Month format YYYY-MM, months 01-12 only
ALTER TABLE monthly_kpi_records ADD CONSTRAINT chk_month_format
    CHECK (month ~ '^\d{4}-(0[1-9]|1[0-2])$');

-- Only one KPI can be client KPI
CREATE UNIQUE INDEX uq_one_client_kpi ON kpis ((1)) WHERE is_client_kpi = TRUE;

-- Standard KPI: one record per (month, kpi_id)
CREATE UNIQUE INDEX uq_monthly_standard_kpi ON monthly_kpi_records (month, kpi_id)
    WHERE client_id IS NULL;

-- Client KPI: one record per (month, client_id)
CREATE UNIQUE INDEX uq_monthly_client_kpi ON monthly_kpi_records (month, client_id)
    WHERE client_id IS NOT NULL;

-- -----------------------------------------------------------------------------
-- D) TRIGGER FUNCTIONS
-- -----------------------------------------------------------------------------

-- D1: Enforce client vs standard KPI record structure
CREATE OR REPLACE FUNCTION trg_enforce_client_vs_standard_kpi()
RETURNS TRIGGER AS $$
DECLARE
    v_is_client_kpi BOOLEAN;
    v_kpi_type kpi_type;
BEGIN
    SELECT is_client_kpi, k.kpi_type INTO v_is_client_kpi, v_kpi_type
    FROM kpis k WHERE k.id = NEW.kpi_id;

    IF v_is_client_kpi = TRUE THEN
        IF NEW.client_id IS NULL OR NEW.outstanding_amount IS NULL OR NEW.target_amount IS NULL OR NEW.actual_collected IS NULL
           OR NEW.target_value IS NOT NULL OR NEW.actual_numeric IS NOT NULL OR NEW.actual_text IS NOT NULL
        THEN
            RAISE EXCEPTION 'Client KPI record requires client_id, outstanding_amount, target_amount, actual_collected; target_value, actual_numeric, actual_text must be NULL';
        END IF;
        IF NEW.outstanding_amount < 0 OR NEW.target_amount <= 0 OR NEW.actual_collected < 0 THEN
            RAISE EXCEPTION 'Client KPI: outstanding_amount >= 0, target_amount > 0, actual_collected >= 0 required';
        END IF;
    ELSE
        IF NEW.client_id IS NOT NULL OR NEW.outstanding_amount IS NOT NULL OR NEW.target_amount IS NOT NULL OR NEW.actual_collected IS NOT NULL
        THEN
            RAISE EXCEPTION 'Standard KPI record must have client_id, outstanding_amount, target_amount, actual_collected all NULL';
        END IF;

        IF v_kpi_type = 'BINARY' THEN
            IF NEW.target_value IS NOT NULL OR NEW.actual_numeric IS NOT NULL THEN
                RAISE EXCEPTION 'BINARY KPI: target_value and actual_numeric must be NULL';
            END IF;
            IF NEW.actual_text IS NULL OR NEW.actual_text NOT IN ('PASS', 'FAIL') THEN
                RAISE EXCEPTION 'BINARY KPI: actual_text must be PASS or FAIL';
            END IF;
        ELSIF v_kpi_type IN ('NUMERIC', 'INDEX') THEN
            IF NEW.target_value IS NULL OR NEW.actual_numeric IS NULL THEN
                RAISE EXCEPTION 'NUMERIC/INDEX KPI: target_value and actual_numeric required';
            END IF;
            IF NEW.target_value <= 0 OR NEW.actual_numeric < 0 THEN
                RAISE EXCEPTION 'NUMERIC/INDEX KPI: target_value > 0 and actual_numeric >= 0 required';
            END IF;
            IF NEW.actual_text IS NOT NULL THEN
                RAISE EXCEPTION 'NUMERIC/INDEX KPI: actual_text must be NULL';
            END IF;
            IF v_kpi_type = 'INDEX' AND (NEW.actual_numeric < 0 OR NEW.actual_numeric > 100) THEN
                RAISE EXCEPTION 'INDEX KPI: actual_numeric must be between 0 and 100';
            END IF;
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_before_insert_update_record_enforce_structure
    BEFORE INSERT OR UPDATE ON monthly_kpi_records
    FOR EACH ROW EXECUTE FUNCTION trg_enforce_client_vs_standard_kpi();

-- D1b: Enforce org consistency in KPI definitions (department_group must match sub_department's group)
CREATE OR REPLACE FUNCTION trg_enforce_kpi_org_consistency()
RETURNS TRIGGER AS $$
DECLARE
    v_sub_dept_group_id INT;
BEGIN
    SELECT department_group_id INTO v_sub_dept_group_id
    FROM sub_departments WHERE id = NEW.sub_department_id;
    IF v_sub_dept_group_id IS NULL THEN
        RAISE EXCEPTION 'sub_department_id % not found', NEW.sub_department_id;
    END IF;
    IF NEW.department_group_id != v_sub_dept_group_id THEN
        RAISE EXCEPTION 'kpis.department_group_id must match sub_departments.department_group_id for the chosen sub_department_id';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_kpis_before_insert_update_org_consistency
    BEFORE INSERT OR UPDATE ON kpis
    FOR EACH ROW EXECUTE FUNCTION trg_enforce_kpi_org_consistency();

-- D2: Lock enforcement + immutability of identifiers
CREATE OR REPLACE FUNCTION trg_enforce_lock_and_immutability()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.is_locked = TRUE THEN
        RAISE EXCEPTION 'Cannot update or modify a locked record';
    END IF;

    IF OLD.month IS DISTINCT FROM NEW.month OR OLD.kpi_id IS DISTINCT FROM NEW.kpi_id OR OLD.client_id IS DISTINCT FROM NEW.client_id THEN
        RAISE EXCEPTION 'Cannot change month, kpi_id, or client_id after insert';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_before_update_record_lock_immutability
    BEFORE UPDATE ON monthly_kpi_records
    FOR EACH ROW EXECUTE FUNCTION trg_enforce_lock_and_immutability();

-- D3: Require commentary and evidence when locking
CREATE OR REPLACE FUNCTION trg_enforce_commentary_evidence_on_lock()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_locked = TRUE AND (OLD.is_locked = FALSE OR OLD.is_locked IS NULL) THEN
        IF NEW.commentary IS NULL OR NEW.evidence_link IS NULL THEN
            RAISE EXCEPTION 'commentary and evidence_link required when locking a record';
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_before_update_commentary_evidence_on_lock
    BEFORE UPDATE ON monthly_kpi_records
    FOR EACH ROW EXECUTE FUNCTION trg_enforce_commentary_evidence_on_lock();

-- D4: Block DELETE on locked records
CREATE OR REPLACE FUNCTION trg_block_delete_locked()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.is_locked = TRUE THEN
        RAISE EXCEPTION 'Cannot delete a locked record';
    END IF;
    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_before_delete_record_locked
    BEFORE DELETE ON monthly_kpi_records
    FOR EACH ROW EXECUTE FUNCTION trg_block_delete_locked();

-- -----------------------------------------------------------------------------
-- E) VIEWS
-- -----------------------------------------------------------------------------
-- Division-by-zero: NULLIF(denominator, 0) used. When achievement is NULL due to
-- zero denominator, status is set to RED.

-- E1: Standard KPI monthly status (excludes client KPIs)
CREATE OR REPLACE VIEW v_kpi_monthly_status AS
SELECT
    r.id,
    r.month,
    r.kpi_id,
    k.name AS kpi_name,
    k.kpi_type,
    k.polarity,
    k.unit_of_measure,
    r.target_value,
    r.actual_numeric,
    r.actual_text,
    r.commentary,
    r.evidence_link,
    r.is_locked,
    CASE
        WHEN k.kpi_type = 'BINARY' THEN NULL
        WHEN k.kpi_type = 'NUMERIC' AND k.polarity = 'HIGHER_IS_BETTER'
            THEN r.actual_numeric / NULLIF(r.target_value, 0)
        WHEN k.kpi_type = 'NUMERIC' AND k.polarity = 'LOWER_IS_BETTER'
            THEN CASE WHEN r.actual_numeric = 0 AND r.target_value > 0 THEN NULL ELSE r.target_value / NULLIF(r.actual_numeric, 0) END
        WHEN k.kpi_type = 'INDEX'
            THEN r.actual_numeric / 100.0
        ELSE NULL
    END AS achievement_percentage,
    CASE
        WHEN k.kpi_type = 'BINARY' THEN
            CASE WHEN r.actual_text = 'PASS' THEN 'GREEN' ELSE 'RED' END
        WHEN k.kpi_type = 'INDEX' THEN
            CASE
                WHEN r.actual_numeric >= 80 THEN 'GREEN'
                WHEN r.actual_numeric >= 60 THEN 'AMBER'
                ELSE 'RED'
            END
        WHEN k.kpi_type = 'NUMERIC' THEN
            CASE
                WHEN k.polarity = 'HIGHER_IS_BETTER' AND r.actual_numeric / NULLIF(r.target_value, 0) >= 1.0 THEN 'GREEN'
                WHEN k.polarity = 'HIGHER_IS_BETTER' AND r.actual_numeric / NULLIF(r.target_value, 0) >= 0.9 THEN 'AMBER'
                WHEN k.polarity = 'LOWER_IS_BETTER' AND r.actual_numeric = 0 AND r.target_value > 0 THEN 'GREEN'
                WHEN k.polarity = 'LOWER_IS_BETTER' AND r.target_value / NULLIF(r.actual_numeric, 0) >= 1.0 THEN 'GREEN'
                WHEN k.polarity = 'LOWER_IS_BETTER' AND r.target_value / NULLIF(r.actual_numeric, 0) >= 0.9 THEN 'AMBER'
                ELSE 'RED'
            END
        ELSE 'RED'
    END AS status
FROM monthly_kpi_records r
JOIN kpis k ON k.id = r.kpi_id
WHERE k.is_client_kpi = FALSE;

-- E2: BizOps client recovery
CREATE OR REPLACE VIEW v_bizops_client_recovery AS
SELECT
    r.id,
    r.month,
    r.client_id,
    c.name AS client_name,
    r.outstanding_amount,
    r.target_amount,
    r.actual_collected,
    r.commentary,
    r.evidence_link,
    r.is_locked,
    r.actual_collected / NULLIF(r.outstanding_amount, 0) AS recovery_rate,
    r.actual_collected / NULLIF(r.target_amount, 0) AS achievement_to_target,
    CASE
        WHEN r.target_amount = 0 OR r.target_amount IS NULL THEN 'RED'
        WHEN r.actual_collected / NULLIF(r.target_amount, 0) >= 1.0 THEN 'GREEN'
        WHEN r.actual_collected / NULLIF(r.target_amount, 0) >= 0.9 THEN 'AMBER'
        ELSE 'RED'
    END AS status
FROM monthly_kpi_records r
JOIN kpis k ON k.id = r.kpi_id
LEFT JOIN clients c ON c.id = r.client_id
WHERE k.is_client_kpi = TRUE AND r.client_id IS NOT NULL;

-- E3: BizOps monthly aggregate
CREATE OR REPLACE VIEW v_bizops_monthly_aggregate AS
SELECT
    r.month,
    SUM(r.outstanding_amount) AS total_outstanding,
    SUM(r.target_amount) AS total_target_amount,
    SUM(r.actual_collected) AS total_collected,
    SUM(r.actual_collected) / NULLIF(SUM(r.outstanding_amount), 0) AS recovery_rate,
    SUM(r.actual_collected) / NULLIF(SUM(r.target_amount), 0) AS achievement_to_target,
    CASE
        WHEN SUM(r.target_amount) = 0 OR SUM(r.target_amount) IS NULL THEN 'RED'
        WHEN SUM(r.actual_collected) / NULLIF(SUM(r.target_amount), 0) >= 1.0 THEN 'GREEN'
        WHEN SUM(r.actual_collected) / NULLIF(SUM(r.target_amount), 0) >= 0.9 THEN 'AMBER'
        ELSE 'RED'
    END AS status
FROM monthly_kpi_records r
JOIN kpis k ON k.id = r.kpi_id
WHERE k.is_client_kpi = TRUE
GROUP BY r.month;

-- -----------------------------------------------------------------------------
-- F) SEED DATA
-- -----------------------------------------------------------------------------

INSERT INTO department_groups (code, name) VALUES
    ('COPS', 'COPS'),
    ('POPS', 'POPS'),
    ('Finance', 'Finance');

INSERT INTO sub_departments (department_group_id, code, name) VALUES
    (1, 'BizOps', 'BizOps'),
    (1, 'MIS', 'MIS'),
    (1, 'Admin', 'Admin'),
    (1, 'Compliance', 'Compliance'),
    (1, 'QA', 'QA'),
    (2, 'HR', 'HR'),
    (2, 'Training', 'Training'),
    (2, 'KMS', 'KMS'),
    (3, 'Finance', 'Finance');

INSERT INTO owners (name) VALUES
    ('COPS BizOps Owner'),
    ('COPS MIS Admin Owner'),
    ('POPS HR Owner'),
    ('POPS Training QA Owner'),
    ('POPS KMS Owner'),
    ('Finance Owner');

INSERT INTO kpis (name, short_definition, input_instruction, unit_of_measure, department_group_id, sub_department_id, owner_id, kpi_type, polarity, is_client_kpi) VALUES
-- COPS – BizOps
('Cash Collected vs Plan', 'Cash collected against monthly plan', 'Enter actual collected per client; outstanding and target amounts required', 'currency', 1, 1, 1, 'NUMERIC', 'HIGHER_IS_BETTER', TRUE),
('Productivity Consistency', 'Variance in productivity metrics vs baseline', 'Enter variance percentage or consistency score', '%', 1, 1, 1, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Regulatory Compliance', 'Compliance status with regulations', 'Enter PASS or FAIL', 'PASS/FAIL', 1, 1, 1, 'BINARY', 'HIGHER_IS_BETTER', FALSE),
-- COPS – MIS/Admin
('Portfolio Readiness', 'Readiness of portfolio for operations', 'Enter readiness score', '%', 1, 2, 2, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Dialer/System Reliability', 'Uptime or reliability of dialer/systems', 'Enter uptime percentage', '%', 1, 2, 2, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Client Reporting Quality', 'Quality of client reports', 'Enter percentage score', '%', 1, 2, 2, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Client NPS', 'Net Promoter Score from clients (0-100)', 'Enter NPS score 0-100', 'index', 1, 2, 2, 'INDEX', 'HIGHER_IS_BETTER', FALSE),
-- POPS – HR
('Time to Fill (TTF)', 'Days to fill open positions', 'Enter days', 'days', 2, 6, 3, 'NUMERIC', 'LOWER_IS_BETTER', FALSE),
('Onboarding Completion Rate', 'Percentage of onboarding completed on time', 'Enter percentage', '%', 2, 6, 3, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Weekly Performance Review Coverage', 'Percentage of agents with weekly reviews', 'Enter percentage', '%', 2, 6, 3, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Coaching Effectiveness', 'Effectiveness score 0-100', 'Enter score 0-100', 'index', 2, 6, 3, 'INDEX', 'HIGHER_IS_BETTER', FALSE),
('Team Target Achievement', 'Team achievement vs target', 'Enter achievement ratio', 'ratio', 2, 6, 3, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
-- POPS – Training & QA
('Time to First Collection', 'Days from hire to first collection', 'Enter days', 'days', 2, 7, 4, 'NUMERIC', 'LOWER_IS_BETTER', FALSE),
('90-Day Retention Rate', 'Retention at 90 days', 'Enter percentage', '%', 2, 7, 4, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Pass-to-Floor Ratio', 'Percentage passing floor readiness', 'Enter percentage', '%', 2, 7, 4, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Zero Tolerance Breach Rate', 'Rate of zero-tolerance breaches', 'Enter rate', '%', 2, 7, 4, 'NUMERIC', 'LOWER_IS_BETTER', FALSE),
('QA Calibration Variance', 'Variance in QA calibration', 'Enter variance', 'units', 2, 7, 4, 'NUMERIC', 'LOWER_IS_BETTER', FALSE),
('Customer Complaint Ratio', 'Ratio of customer complaints', 'Enter ratio', '%', 2, 7, 4, 'NUMERIC', 'LOWER_IS_BETTER', FALSE),
('Training ROI', 'Return on training investment', 'Enter ROI ratio', 'ratio', 2, 7, 4, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Bottom Performer Improvement Rate', 'Improvement rate of bottom performers', 'Enter percentage', '%', 2, 7, 4, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Post-Training PTP Lift', 'PTP lift after training', 'Enter lift percentage', '%', 2, 7, 4, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Time-to-Publish (Critical Update)', 'Hours to publish critical updates', 'Enter hours', 'hours', 2, 8, 5, 'NUMERIC', 'LOWER_IS_BETTER', FALSE),
('Search Success Rate', 'Percentage of successful searches', 'Enter percentage', '%', 2, 8, 5, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Knowledge Audit Accuracy', 'Accuracy of knowledge audits', 'Enter percentage', '%', 2, 8, 5, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Support Ticket Deflection', 'Percentage of tickets deflected', 'Enter percentage', '%', 2, 8, 5, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Article Adoption Rate', 'Rate of article adoption', 'Enter percentage', '%', 2, 8, 5, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
-- Finance
('Monthly Close Timeliness', 'Days to complete month close', 'Enter days', 'days', 3, 9, 6, 'NUMERIC', 'LOWER_IS_BETTER', FALSE),
('Financial Reporting Accuracy', 'Accuracy of financial reports (0-100)', 'Enter score 0-100', 'index', 3, 9, 6, 'INDEX', 'HIGHER_IS_BETTER', FALSE),
('Tax Filing Timeliness', 'Percentage of tax filings on time', 'Enter percentage on-time', '%', 3, 9, 6, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('Liquidity Coverage Ratio', 'LCR ratio', 'Enter ratio', 'ratio', 3, 9, 6, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE),
('G&A Cost Ratio', 'G&A as percentage of revenue', 'Enter percentage', '%', 3, 9, 6, 'NUMERIC', 'LOWER_IS_BETTER', FALSE),
('Asset Tracking Accuracy', 'Accuracy of asset tracking', 'Enter percentage', '%', 3, 9, 6, 'NUMERIC', 'HIGHER_IS_BETTER', FALSE);

-- -----------------------------------------------------------------------------
-- G) BENCHMARK QUERY EXAMPLES (run ad-hoc, not part of schema)
-- -----------------------------------------------------------------------------
/*
-- 1. Month-over-month trend for a KPI
SELECT month, kpi_name, target_value, actual_numeric, achievement_percentage, status
FROM v_kpi_monthly_status
WHERE kpi_id = 8
ORDER BY month;

-- 2. Department summary for a month
SELECT dg.name AS department_group, v.status, COUNT(*) AS count
FROM v_kpi_monthly_status v
JOIN kpis k ON k.id = v.kpi_id
JOIN department_groups dg ON dg.id = k.department_group_id
WHERE v.month = '2025-01'
GROUP BY dg.name, v.status;

-- 3. Client ranking for BizOps
SELECT client_name, outstanding_amount, target_amount, actual_collected, achievement_to_target, status
FROM v_bizops_client_recovery
WHERE month = '2025-01'
ORDER BY achievement_to_target DESC NULLS LAST;

-- 4. Status distribution by department
SELECT dg.name AS department, v.status, COUNT(*) AS count
FROM v_kpi_monthly_status v
JOIN kpis k ON k.id = v.kpi_id
JOIN department_groups dg ON dg.id = k.department_group_id
WHERE v.month = '2025-01'
GROUP BY dg.name, v.status;
*/
