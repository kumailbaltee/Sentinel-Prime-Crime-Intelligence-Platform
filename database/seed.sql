-- ═══════════════════════════════════════════════════════════════════════════════
--  Sentinel Prime — reference data seed
--
--  This file deliberately contains NO accounts and NO operational records.
--
--  Every criminal profile, FIR, intelligence report, offender, evidence item,
--  mission and field message is entered by the officers who use the platform.
--  Every account is created through the sign-up screen on /register and
--  confirmed with a one-time code sent to that person's real email address.
--
--  What remains here is the structural reference data the application needs
--  before anyone signs in: the four platform roles and their permission maps.
--
--  Run with:  psql -U postgres -d sentinel_prime -f database/seed.sql
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─── MODULE 1: Roles and the permission map ─────────────────────────────────
-- This block mirrors apps/server/config/permissions.js, which is the
-- authoritative matrix the API enforces on every request.
-- Regenerate with:  node scripts/sync-permissions.js
INSERT INTO user_roles (role_name) VALUES ('Admin'), ('Commander'), ('Analyst'), ('Officer') ON CONFLICT (role_name) DO NOTHING;
UPDATE user_roles SET permissions = '{
  "permissions": ["users.read","users.create","users.update","users.delete","users.status","users.role","users.approve","audit.read","audit.anomalies","permissions.read","system.health"]
}'::jsonb WHERE role_name = 'Admin';
UPDATE user_roles SET permissions = '{
  "permissions": ["cases.read","cases.create","cases.update","cases.close","cases.assign","forecast.read","forecast.resolve","profiler.watchlist","registry.read","vault.read","vault.verify","vault.transfer","vault.delete","operations.read","operations.plan","operations.deploy","operations.report","operations.review","operations.message","operations.locate","operations.stats","personnel.read","personnel.update","roster.read","roster.manage","resources.read","resources.allocate","resources.manage","metrics.read","comm.read","comm.send","comm.manage","comm.broadcast","emergency.sos","emergency.read","emergency.manage","dashboard.read"]
}'::jsonb WHERE role_name = 'Commander';
UPDATE user_roles SET permissions = '{
  "permissions": ["cases.read","forecast.read","forecast.predict","threat.read","threat.write","threat.analyze","profiler.read","profiler.write","profiler.watchlist","registry.read","registry.write","registry.audit","vault.read","vault.upload","vault.verify","vault.delete","comm.read","comm.send","emergency.read","dashboard.read"]
}'::jsonb WHERE role_name = 'Analyst';
UPDATE user_roles SET permissions = '{
  "permissions": ["cases.read","cases.create","cases.update","registry.read","vault.read","vault.upload","operations.read","operations.report","operations.message","operations.locate","roster.read","comm.read","comm.send","emergency.sos","emergency.read"]
}'::jsonb WHERE role_name = 'Officer';
-- A self-registered account always receives the least-privileged role.
-- An administrator raises it from the user-management screen.
-- (self-register role: Officer)
-- ─── How the accounts are created ──────────────────────────────────────────
-- There is no seeded account. Every account is created through the sign-up
-- screen on /register, and the role of a self-registered account is always the
-- least-privileged one (Officer). An administrator raises an account to
-- Commander, Analyst or Admin from the user-management screen.
--
-- To create the very first administrator without a browser, run the
-- interactive bootstrap — it asks for the details and hardcodes nothing:
--
--     node apps/server/create-admin.js
--
-- Register one account for each role from the sign-up screen:
--     Officer   -> field operations, assigned cases
--     Commander -> operational command and mission deployment
--     Analyst   -> crime data analysis, forecasting, threat intelligence
--     Admin     -> user account management
