-- ═══════════════════════════════════════════════════════════════════════════════
--  Sentinel Prime — purge operational data
--
--  Removes every record entered through the application (criminals, cases,
--  intelligence reports, offenders, evidence, missions, field radio traffic,
--  audit trail and login history) while leaving the structural reference data
--  in place: the four roles and their permission maps.
--
--  Use this when you want a clean slate for a demonstration, a viva or a
--  fresh evaluation run. It also removes every account, so the next person to
--  register becomes the administrator again.
--
--      psql -U postgres -d sentinel_prime -f database/reset_data.sql
-- ═══════════════════════════════════════════════════════════════════════════════

BEGIN;

-- Child tables first so the foreign keys stay satisfied.
TRUNCATE TABLE
    case_evidence,
    chain_of_custody,
    field_messages,
    resource_allocations,
    resources,
    duty_rosters,
    officer_service_records,
    case_timeline,
    case_officers,
    case_criminals,
    case_milestones,
    case_tasks,
    case_witnesses,
    report_entities,
    risk_profiles,
    watchlist,
    offender_timeline,
    offender_offenses,
    offender_associations,
    arrest_records,
    conviction_records,
    digital_evidence,
    operation_reports,
    operation_deployments,
    officer_locations,
    operations_missions,
    intelligence_reports,
    predictions,
    risk_alerts,
    crime_records,
    offenders,
    criminals,
    cases,
    audit_logs,
    login_activity,
    otp_tokens,
    token_blacklist,
    users
RESTART IDENTITY CASCADE;

COMMIT;

-- ─── Summary ────────────────────────────────────────────────────────────────
SELECT 'criminal profiles' AS entity, COUNT(*) AS remaining FROM criminals
UNION ALL SELECT 'cases',           COUNT(*) FROM cases
UNION ALL SELECT 'offenders',        COUNT(*) FROM offenders
UNION ALL SELECT 'intelligence',     COUNT(*) FROM intelligence_reports
UNION ALL SELECT 'evidence items',   COUNT(*) FROM digital_evidence
UNION ALL SELECT 'missions',         COUNT(*) FROM operations_missions
UNION ALL SELECT 'accounts',         COUNT(*) FROM users
UNION ALL SELECT 'roles',            COUNT(*) FROM user_roles;
