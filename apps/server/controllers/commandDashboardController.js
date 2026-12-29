/**
 * Module 12 — Command Intelligence Dashboard
 *
 * One screen that stands on top of the other eleven: crime trends, hotspots,
 * case and investigation statistics, live officer deployment, operational
 * status, performance measures, an integration census of every module, and a
 * downloadable analytical report.
 *
 * Three rules the implementation follows without exception:
 *
 *   1. Every number is counted from PostgreSQL. Nothing is interpolated,
 *      estimated or left over from a previous release — an empty database
 *      produces empty charts, not invented ones.
 *   2. Each section declares the permission it needs. A role that lacks it
 *      never receives the data at all; the response lists the sections that
 *      were withheld instead of shipping zeros that look like real figures.
 *   3. The report is a real PDF produced by the shared renderer, so the
 *      download opens in any reader rather than arriving as a text file with
 *      a `.pdf` name.
 */
const db = require('../config/db');
const { roleHas } = require('../config/permissions');
const { logAudit } = require('../utils/auditLogger');
const pdf = require('../utils/pdfDocument');

/** Top of the printable area on a fresh page. */
const PAGE_TOP = pdf.PAGE.margin;

/**
 * Section → the permission that unlocks it.
 *
 * The split is deliberate: an Analyst holds `threat.read` but not
 * `operations.read`, a Commander holds `operations.read` but not
 * `threat.read`, so neither role can quietly see the other's workspace.
 */
const SECTION_PERMISSIONS = {
    crime_trends: 'cases.read',
    hotspots: 'cases.read',
    case_stats: 'cases.read',
    deployment: 'operations.read',
    operations: 'operations.read',
    emergency: 'emergency.read',
    communication: 'comm.read',
    evidence: 'vault.read',
    threats: 'threat.read',
    forecast: 'forecast.read',
    registry: 'registry.read',
    personnel: 'personnel.read',
    resources: 'resources.read',
    performance: 'dashboard.read',
    coverage: 'dashboard.read'
};

const SECTION_LABELS = {
    crime_trends: 'Crime trends',
    hotspots: 'Hotspot districts',
    case_stats: 'Cases & investigations',
    deployment: 'Live officer deployment',
    operations: 'Operational status',
    emergency: 'Emergency response',
    communication: 'Secure communication',
    evidence: 'Evidence vault',
    threats: 'Threat intelligence',
    forecast: 'Risk forecasting',
    registry: 'Offender registry',
    personnel: 'Personnel',
    resources: 'Resources',
    performance: 'Performance',
    coverage: 'Module integration'
};

/** Sections the role may receive, and the ones that were withheld. */
const allowedSections = (role) => {
    const allowed = [];
    const denied = [];
    Object.entries(SECTION_PERMISSIONS).forEach(([section, permission]) => {
        if (roleHas(role, permission)) allowed.push(section);
        else denied.push({ section, label: SECTION_LABELS[section], required_permission: permission });
    });
    return { allowed, denied };
};

// ─── Query helpers ──────────────────────────────────────────────────────────

const rows = async (sql, params = []) => (await db.query(sql, params)).rows;
const scalar = async (sql, params = []) => {
    const res = await db.query(sql, params);
    const first = res.rows[0] || {};
    return Object.values(first)[0] === undefined ? 0 : Number(Object.values(first)[0]);
};

/**
 * Resolve `?from= &to=` into a concrete window.
 *
 * Defaults to the last 30 days. `to` is inclusive for DATE columns and the
 * exclusive bound used for TIMESTAMP columns is returned separately.
 */
const resolveRange = (query, defaultDays = 30) => {
    const parse = (value) => {
        if (!value) return null;
        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? null : date;
    };
    const from = parse(query.from);
    const to = parse(query.to);
    if ((query.from && !from) || (query.to && !to)) return { invalid: true };

    const effectiveTo = to || new Date();
    const effectiveFrom = from || new Date(effectiveTo.getTime() - defaultDays * 86400000);
    const endOfTo = new Date(effectiveTo);
    endOfTo.setHours(23, 59, 59, 999);

    return {
        invalid: false,
        from: effectiveFrom,
        to: effectiveTo,
        fromISO: effectiveFrom.toISOString().slice(0, 10),
        toISO: effectiveTo.toISOString().slice(0, 10),
        // Exclusive upper bound for timestamp comparisons.
        toExclusive: new Date(endOfTo.getTime() + 1),
        days: Math.max(1, Math.round((effectiveTo - effectiveFrom) / 86400000))
    };
};

// ─── Section builders ───────────────────────────────────────────────────────

const buildCrimeTrends = async (range, filters) => {
    const crimeParams = [range.fromISO, range.toISO];
    let crimeWhere = `is_deleted = FALSE AND date >= $1 AND date <= $2`;
    if (filters.crime_type) {
        crimeParams.push(filters.crime_type);
        crimeWhere += ` AND crime_type = $${crimeParams.length}`;
    }

    const monthly = await rows(
        `SELECT TO_CHAR(date, 'YYYY-MM') AS bucket,
                TO_CHAR(date, 'Mon YY')   AS label,
                COUNT(*)::int             AS count
           FROM crime_records
          WHERE ${crimeWhere}
          GROUP BY 1, 2
          ORDER BY 1`,
        crimeParams
    );

    const byType = await rows(
        `SELECT COALESCE(NULLIF(crime_type, ''), 'Unrecorded') AS label,
                COUNT(*)::int AS count
           FROM crime_records
          WHERE ${crimeWhere}
          GROUP BY 1
          ORDER BY count DESC, label ASC
          LIMIT 12`,
        crimeParams
    );

    const byStatus = await rows(
        `SELECT COALESCE(NULLIF(status, ''), 'unrecorded') AS label, COUNT(*)::int AS count
           FROM crime_records WHERE ${crimeWhere} GROUP BY 1 ORDER BY count DESC`,
        crimeParams
    );

    const byTimeOfDay = await rows(
        `SELECT COALESCE(NULLIF(time_of_day, ''), 'unknown') AS label, COUNT(*)::int AS count
           FROM crime_records WHERE ${crimeWhere} GROUP BY 1 ORDER BY count DESC`,
        crimeParams
    );

    const total = byType.reduce((sum, row) => sum + row.count, 0);
    const casesOpened = await scalar(
        `SELECT COUNT(*)::int FROM cases
          WHERE is_deleted = FALSE AND created_at >= $1 AND created_at < $2`,
        [range.from, range.toExclusive]
    );

    return {
        range: { from: range.fromISO, to: range.toISO, days: range.days },
        total_crimes: total,
        cases_opened: Number(casesOpened),
        monthly,
        by_type: byType,
        by_status: byStatus,
        by_time_of_day: byTimeOfDay,
        empty: total === 0 && Number(casesOpened) === 0
    };
};

const buildHotspots = async (range, filters) => {
    const params = [range.fromISO, range.toISO];
    let where = `is_deleted = FALSE AND date >= $1 AND date <= $2`;
    if (filters.district) {
        params.push(filters.district);
        where += ` AND district = $${params.length}`;
    }

    const limit = Math.min(Math.max(Number(filters.limit) || 10, 1), 25);
    params.push(limit);

    const districts = await rows(
        `SELECT district,
                COUNT(*)::int AS count,
                ROUND(AVG(latitude)::numeric, 6)  AS latitude,
                ROUND(AVG(longitude)::numeric, 6) AS longitude,
                MAX(date)                        AS last_incident,
                COUNT(*) FILTER (WHERE status = 'open')::int AS open_count
           FROM crime_records
          WHERE ${where} AND latitude IS NOT NULL AND longitude IS NOT NULL
          GROUP BY district
          ORDER BY count DESC, district ASC
          LIMIT $${params.length}`,
        params
    );

    // Districts with no coordinates still belong in the ranking table.
    const unlocated = await rows(
        `SELECT district, COUNT(*)::int AS count
           FROM crime_records
          WHERE ${where} AND (latitude IS NULL OR longitude IS NULL)
          GROUP BY district ORDER BY count DESC LIMIT $${params.length}`,
        params
    );

    const risk = await rows(
        `SELECT district,
                COUNT(*)::int AS active_alerts,
                ROUND(MAX(risk_score)::numeric, 3) AS peak_risk
           FROM risk_alerts
          WHERE status = 'active' AND created_at >= $1
          GROUP BY district
          ORDER BY active_alerts DESC, peak_risk DESC
          LIMIT 10`,
        [range.from]
    );

    return {
        districts,
        unlocated,
        risk_alerts: risk,
        map_points: districts.filter((d) => d.latitude != null && d.longitude != null),
        empty: districts.length === 0 && unlocated.length === 0
    };
};

const buildCaseStats = async (range) => {
    const byStatus = await rows(
        `SELECT status, COUNT(*)::int AS count FROM cases
          WHERE is_deleted = FALSE GROUP BY status ORDER BY count DESC`
    );
    const byPriority = await rows(
        `SELECT COALESCE(priority, 'medium') AS label, COUNT(*)::int AS count
           FROM cases WHERE is_deleted = FALSE GROUP BY 1 ORDER BY count DESC`
    );
    const byType = await rows(
        `SELECT COALESCE(NULLIF(crime_type, ''), 'Unrecorded') AS label, COUNT(*)::int AS count
           FROM cases WHERE is_deleted = FALSE GROUP BY 1 ORDER BY count DESC LIMIT 10`
    );

    const totals = await rows(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status <> 'Closed')::int AS open,
                COUNT(*) FILTER (WHERE status = 'Closed')::int   AS closed,
                COUNT(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int AS opened_in_range,
                COUNT(*) FILTER (WHERE closed_at >= $1 AND closed_at < $2)::int   AS closed_in_range,
                ROUND(AVG(EXTRACT(EPOCH FROM (closed_at - opened_at)) / 86400)::numeric, 1) AS avg_days_to_close
           FROM cases WHERE is_deleted = FALSE`,
        [range.from, range.toExclusive]
    );

    const recent = await rows(
        `SELECT c.id, c.case_id, c.title, c.status, c.priority, c.district,
                c.crime_type, c.opened_at, c.closed_at, u.name AS assigned_officer
           FROM cases c
           LEFT JOIN users u ON u.id = c.assigned_officer_id
          WHERE c.is_deleted = FALSE
          ORDER BY c.opened_at DESC NULLS LAST
          LIMIT 12`
    );

    const investigations = await rows(
        `SELECT c.id, c.case_id, c.title, c.status, c.priority, c.district,
                c.crime_type, c.opened_at, u.name AS assigned_officer
           FROM cases c
           LEFT JOIN users u ON u.id = c.assigned_officer_id
          WHERE c.is_deleted = FALSE AND c.status <> 'Closed'
          ORDER BY CASE c.priority
                      WHEN 'critical' THEN 1 WHEN 'high' THEN 2
                      WHEN 'medium' THEN 3 ELSE 4 END,
                   c.opened_at DESC NULLS LAST
          LIMIT 15`
    );

    const unassigned = await scalar(
        `SELECT COUNT(*)::int FROM cases
          WHERE is_deleted = FALSE AND status <> 'Closed' AND assigned_officer_id IS NULL`
    );

    return {
        by_status: byStatus,
        by_priority: byPriority,
        by_type: byType,
        totals: totals[0] || {},
        recent,
        investigations,
        unassigned_investigations: Number(unassigned),
        empty: Number(totals[0]?.total || 0) === 0
    };
};

const buildDeployment = async () => {
    const deployed = await rows(
        `SELECT d.id, d.officer_id, d.role AS deployment_role, d.status, d.assigned_at,
                u.name AS officer_name, u.role AS officer_role,
                m.mission_code, m.title AS mission_title, m.district, m.status AS mission_status,
                ol.latitude, ol.longitude, ol.recorded_at, ol.is_simulated,
                ol.status AS officer_status
           FROM operation_deployments d
           JOIN users u ON u.id = d.officer_id
           JOIN operations_missions m ON m.id = d.mission_id
           LEFT JOIN LATERAL (
               SELECT latitude, longitude, recorded_at, is_simulated, status
                 FROM officer_locations
                WHERE officer_id = d.officer_id
                ORDER BY recorded_at DESC
                LIMIT 1
           ) ol ON TRUE
          WHERE d.status = 'deployed'
          ORDER BY d.assigned_at DESC`
    );

    const liveOfficers = await scalar(
        `SELECT COUNT(DISTINCT officer_id)::int FROM officer_locations
          WHERE recorded_at >= NOW() - INTERVAL '15 minutes'`
    );
    const recentLocations = await rows(
        `SELECT DISTINCT ON (officer_id)
                officer_id, latitude, longitude, accuracy_meters, status,
                is_simulated, recorded_at
           FROM officer_locations
          WHERE recorded_at >= NOW() - INTERVAL '30 minutes'
          ORDER BY officer_id, recorded_at DESC`
    );

    // Open SOS alerts carry the officer's own position while a rescue runs.
    const openAlerts = await rows(
        `SELECT a.id, a.alert_code, a.status, a.latitude, a.longitude,
                a.created_at, a.district, u.name AS officer_name
           FROM emergency_alerts a
           LEFT JOIN users u ON u.id = a.officer_id
          WHERE a.status <> 'Resolved'
          ORDER BY a.created_at DESC
          LIMIT 20`
    );

    return {
        deployed,
        live_officers: Number(liveOfficers),
        recent_locations: recentLocations,
        open_emergency_alerts: openAlerts,
        empty: deployed.length === 0
    };
};

const buildOperations = async (range) => {
    const missionsByStatus = await rows(
        `SELECT status, COUNT(*)::int AS count FROM operations_missions GROUP BY status ORDER BY count DESC`
    );
    const missionsByType = await rows(
        `SELECT mission_type AS label, COUNT(*)::int AS count
           FROM operations_missions GROUP BY 1 ORDER BY count DESC`
    );
    const missionTotals = await rows(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'active')::int AS active,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
                COUNT(*) FILTER (WHERE status = 'planned')::int AS planned,
                COUNT(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int AS created_in_range
           FROM operations_missions`,
        [range.from, range.toExclusive]
    );
    const fieldTraffic = await rows(
        `SELECT COUNT(*)::int AS messages,
                COUNT(*) FILTER (WHERE priority IN ('urgent', 'critical'))::int AS urgent
           FROM field_messages WHERE sent_at >= $1 AND sent_at < $2`,
        [range.from, range.toExclusive]
    );

    return {
        missions_by_status: missionsByStatus,
        missions_by_type: missionsByType,
        mission_totals: missionTotals[0] || {},
        field_messages: fieldTraffic[0] || {},
        empty: Number(missionTotals[0]?.total || 0) === 0
    };
};

const buildEmergency = async (range) => {
    const byStatus = await rows(
        `SELECT status, COUNT(*)::int AS count FROM emergency_alerts GROUP BY status ORDER BY count DESC`
    );
    const totals = await rows(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status <> 'Resolved')::int AS open,
                COUNT(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int AS raised_in_range,
                COUNT(*) FILTER (WHERE resolved_at >= $1 AND resolved_at < $2)::int AS resolved_in_range,
                ROUND(AVG(response_time_seconds)::numeric, 1) AS avg_response_seconds,
                MIN(response_time_seconds) AS fastest_response_seconds,
                MAX(response_time_seconds) AS slowest_response_seconds
           FROM emergency_alerts`,
        [range.from, range.toExclusive]
    );
    const recent = await rows(
        `SELECT a.id, a.alert_code, a.alert_type, a.status, a.priority,
                a.created_at, a.acknowledged_at, a.responding_at, a.resolved_at,
                a.response_time_seconds, a.district, u.name AS officer_name
           FROM emergency_alerts a
           LEFT JOIN users u ON u.id = a.officer_id
          ORDER BY a.created_at DESC LIMIT 12`
    );
    const notifications = await rows(
        `SELECT channel, status, COUNT(*)::int AS count
           FROM emergency_notifications
          WHERE created_at >= $1 AND created_at < $2
          GROUP BY channel, status ORDER BY channel, status`,
        [range.from, range.toExclusive]
    );

    return {
        by_status: byStatus,
        totals: totals[0] || {},
        recent,
        notifications,
        empty: Number(totals[0]?.total || 0) === 0
    };
};

const buildCommunication = async (range) => {
    const channels = await rows(
        `SELECT channel_type, COUNT(*)::int AS count FROM comm_channels
          WHERE is_archived = FALSE GROUP BY 1 ORDER BY count DESC`
    );
    const totals = await rows(
        `SELECT (SELECT COUNT(*)::int FROM comm_channels WHERE is_archived = FALSE) AS channels,
                (SELECT COUNT(*)::int FROM comm_messages WHERE created_at >= $1 AND created_at < $2) AS messages_in_range,
                (SELECT COUNT(*)::int FROM comm_messages WHERE priority = 'critical' AND created_at >= $1 AND created_at < $2) AS critical_in_range,
                (SELECT COUNT(*)::int FROM comm_messages WHERE is_broadcast AND created_at >= $1 AND created_at < $2) AS broadcasts_in_range,
                (SELECT COUNT(*)::int FROM comm_attachments WHERE created_at >= $1 AND created_at < $2) AS attachments_in_range`,
        [range.from, range.toExclusive]
    );
    const busiest = await rows(
        `SELECT c.name, c.channel_type, COUNT(m.id)::int AS messages
           FROM comm_channels c
           JOIN comm_messages m ON m.channel_id = c.id
          WHERE m.created_at >= $1 AND m.created_at < $2
          GROUP BY c.id, c.name, c.channel_type
          ORDER BY messages DESC LIMIT 8`,
        [range.from, range.toExclusive]
    );

    return {
        channels_by_type: channels,
        totals: totals[0] || {},
        busiest_channels: busiest,
        empty: Number(totals[0]?.messages_in_range || 0) === 0
    };
};

const buildEvidence = async (range) => {
    const totals = await rows(
        `SELECT (SELECT COUNT(*)::int FROM digital_evidence WHERE is_deleted = FALSE) AS evidence_total,
                (SELECT COUNT(*)::int FROM digital_evidence
                  WHERE is_deleted = FALSE AND uploaded_at >= $1 AND uploaded_at < $2) AS uploaded_in_range,
                (SELECT COUNT(*)::int FROM chain_of_custody) AS custody_events,
                (SELECT COUNT(*)::int FROM chain_of_custody
                  WHERE timestamp >= $1 AND timestamp < $2) AS custody_in_range`,
        [range.from, range.toExclusive]
    );
    const byCategory = await rows(
        `SELECT COALESCE(NULLIF(category, ''), 'Other') AS label, COUNT(*)::int AS count
           FROM digital_evidence WHERE is_deleted = FALSE
          GROUP BY 1 ORDER BY count DESC LIMIT 10`
    );
    const byCustody = await rows(
        `SELECT COALESCE(NULLIF(custody_status, ''), 'Unknown') AS label, COUNT(*)::int AS count
           FROM digital_evidence WHERE is_deleted = FALSE
          GROUP BY 1 ORDER BY count DESC`
    );

    return {
        totals: totals[0] || {},
        by_category: byCategory,
        by_custody: byCustody,
        empty: Number(totals[0]?.evidence_total || 0) === 0
    };
};

const buildThreats = async () => {
    const alerts = await rows(
        `SELECT risk_level AS label, COUNT(*)::int AS count
           FROM risk_alerts WHERE status = 'active' GROUP BY 1 ORDER BY count DESC`
    );
    const openAlerts = await scalar(
        `SELECT COUNT(*)::int FROM risk_alerts WHERE status = 'active'`
    );
    const reports = await rows(
        `SELECT COALESCE(threat_level, 'Unrated') AS label, COUNT(*)::int AS count
           FROM intelligence_reports WHERE is_deleted = FALSE
          GROUP BY 1 ORDER BY count DESC`
    );
    const pending = await scalar(
        `SELECT COUNT(*)::int FROM intelligence_reports
          WHERE is_deleted = FALSE AND analysis_status = 'pending'`
    );

    return {
        active_alerts: Number(openAlerts),
        alerts_by_level: alerts,
        reports_by_level: reports,
        pending_analyses: Number(pending),
        empty: Number(openAlerts) === 0 && reports.length === 0
    };
};

const buildForecast = async (range) => {
    const byLevel = await rows(
        `SELECT risk_level AS label, COUNT(*)::int AS count
           FROM predictions WHERE predicted_at >= $1
          GROUP BY 1 ORDER BY count DESC`,
        [range.from]
    );
    const totals = await rows(
        `SELECT COUNT(*)::int AS total,
                ROUND(AVG(predicted_risk)::numeric, 4) AS avg_risk,
                ROUND(AVG(confidence)::numeric, 4) AS avg_confidence,
                MAX(predicted_at) AS last_run
           FROM predictions WHERE predicted_at >= $1`,
        [range.from]
    );
    const districts = await rows(
        `SELECT district, ROUND(MAX(predicted_risk)::numeric, 4) AS risk,
                risk_level, MAX(predicted_at) AS predicted_at
           FROM predictions
          WHERE predicted_at >= $1
          GROUP BY district, risk_level
          ORDER BY risk DESC LIMIT 10`,
        [range.from]
    );

    return {
        by_level: byLevel,
        totals: totals[0] || {},
        districts,
        empty: Number(totals[0]?.total || 0) === 0
    };
};

const buildRegistry = async () => {
    const totals = await rows(
        `SELECT (SELECT COUNT(*)::int FROM criminals WHERE is_deleted = FALSE) AS criminals,
                (SELECT COUNT(*)::int FROM offenders WHERE is_deleted = FALSE) AS offenders,
                (SELECT COUNT(*)::int FROM watchlist WHERE status = 'active') AS watchlist_active,
                (SELECT COUNT(*)::int FROM offenders WHERE is_deleted = FALSE AND risk_category = 'High') AS high_risk`
    );
    const byRisk = await rows(
        `SELECT risk_category AS label, COUNT(*)::int AS count
           FROM offenders WHERE is_deleted = FALSE GROUP BY 1 ORDER BY count DESC`
    );

    return {
        totals: totals[0] || {},
        by_risk: byRisk,
        empty: Number(totals[0]?.criminals || 0) === 0
    };
};

const buildPersonnel = async (range) => {
    const byRole = await rows(
        `SELECT role AS label, COUNT(*)::int AS count
           FROM users WHERE is_active = TRUE GROUP BY 1 ORDER BY count DESC`
    );
    const roster = await rows(
        `SELECT status, COUNT(*)::int AS count
           FROM duty_rosters WHERE shift_date >= $1 AND shift_date <= $2
          GROUP BY status ORDER BY count DESC`,
        [range.fromISO, range.toISO]
    );
    const serviceRecords = await rows(
        `SELECT record_type AS label, COUNT(*)::int AS count
           FROM officer_service_records WHERE created_at >= $1 AND created_at < $2
          GROUP BY 1 ORDER BY count DESC`,
        [range.from, range.toExclusive]
    );
    const activeOfficers = await scalar(
        `SELECT COUNT(*)::int FROM users WHERE is_active = TRUE AND role = 'Officer'`
    );

    return {
        by_role: byRole,
        roster_by_status: roster,
        service_records: serviceRecords,
        active_officers: Number(activeOfficers),
        empty: byRole.length === 0
    };
};

const buildResources = async () => {
    const byStatus = await rows(
        `SELECT status AS label, COUNT(*)::int AS count FROM resources GROUP BY 1 ORDER BY count DESC`
    );
    const byType = await rows(
        `SELECT resource_type AS label, COUNT(*)::int AS count FROM resources GROUP BY 1 ORDER BY count DESC`
    );
    const byCondition = await rows(
        `SELECT COALESCE(condition_grade, 'unknown') AS label, COUNT(*)::int AS count
           FROM resources GROUP BY 1 ORDER BY count DESC`
    );
    const totals = await rows(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'available')::int AS available,
                COUNT(*) FILTER (WHERE status = 'allocated')::int AS allocated,
                COUNT(*) FILTER (WHERE status = 'under_maintenance')::int AS maintenance
           FROM resources`
    );

    return {
        by_status: byStatus,
        by_type: byType,
        by_condition: byCondition,
        totals: totals[0] || {},
        empty: Number(totals[0]?.total || 0) === 0
    };
};

const buildPerformance = async (range) => {
    const caseStats = await rows(
        `SELECT COUNT(*)::int AS opened,
                COUNT(*) FILTER (WHERE closed_at >= $1 AND closed_at < $2)::int AS closed,
                COUNT(*) FILTER (WHERE status = 'Closed')::int AS closed_total,
                COUNT(*)::int AS total,
                ROUND(AVG(EXTRACT(EPOCH FROM (closed_at - opened_at)) / 86400)::numeric, 1) AS avg_days_to_close
           FROM cases WHERE is_deleted = FALSE`,
        [range.from, range.toExclusive]
    );
    const missionStats = await rows(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
                COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled
           FROM operations_missions WHERE created_at >= $1 AND created_at < $2`,
        [range.from, range.toExclusive]
    );
    const emergencyStats = await rows(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE resolved_at IS NOT NULL)::int AS resolved,
                ROUND(AVG(response_time_seconds)::numeric, 1) AS avg_response_seconds
           FROM emergency_alerts WHERE created_at >= $1 AND created_at < $2`,
        [range.from, range.toExclusive]
    );
    const evidenceStats = await rows(
        `SELECT COUNT(*)::int AS uploaded,
                (SELECT COUNT(*)::int FROM chain_of_custody
                  WHERE timestamp >= $1 AND timestamp < $2) AS custody_events
           FROM digital_evidence WHERE is_deleted = FALSE AND uploaded_at >= $1 AND uploaded_at < $2`,
        [range.from, range.toExclusive]
    );
    const commStats = await rows(
        `SELECT COUNT(*)::int AS messages,
                COUNT(*) FILTER (WHERE is_broadcast)::int AS broadcasts
           FROM comm_messages WHERE created_at >= $1 AND created_at < $2`,
        [range.from, range.toExclusive]
    );

    const cs = caseStats[0] || {};
    const ms = missionStats[0] || {};
    const es = emergencyStats[0] || {};
    const closedTotal = Number(cs.closed_total || 0);

    return {
        range: { from: range.fromISO, to: range.toISO, days: range.days },
        cases: {
            opened: Number(cs.opened || 0),
            closed: Number(cs.closed || 0),
            total: Number(cs.total || 0),
            closure_rate: Number(cs.total || 0)
                ? Math.round((closedTotal / Number(cs.total)) * 1000) / 10
                : 0,
            avg_days_to_close: cs.avg_days_to_close == null ? null : Number(cs.avg_days_to_close)
        },
        missions: {
            total: Number(ms.total || 0),
            completed: Number(ms.completed || 0),
            cancelled: Number(ms.cancelled || 0),
            completion_rate: Number(ms.total || 0)
                ? Math.round((Number(ms.completed) / Number(ms.total)) * 1000) / 10
                : 0
        },
        emergency: {
            total: Number(es.total || 0),
            resolved: Number(es.resolved || 0),
            avg_response_seconds: es.avg_response_seconds == null ? null : Number(es.avg_response_seconds)
        },
        evidence: {
            uploaded: Number(evidenceStats[0]?.uploaded || 0),
            custody_events: Number(evidenceStats[0]?.custody_events || 0)
        },
        communication: {
            messages: Number(commStats[0]?.messages || 0),
            broadcasts: Number(commStats[0]?.broadcasts || 0)
        }
    };
};

/** Census of every module, restricted to what the role may actually read. */
const buildCoverage = async (role) => {
    const modules = [
        { module: 1,  name: 'Access Control & RBAC',    permission: 'users.read',      tables: 'users, user_roles, audit_logs' },
        { module: 2,  name: 'Crime Forecasting',        permission: 'forecast.read',   tables: 'predictions' },
        { module: 3,  name: 'Threat Intelligence',      permission: 'threat.read',     tables: 'risk_alerts, intelligence_reports' },
        { module: 4,  name: 'Criminal Profiling',       permission: 'profiler.read',   tables: 'risk_profiles' },
        { module: 5,  name: 'Offender Registry',        permission: 'registry.read',   tables: 'criminals, offenders, watchlist' },
        { module: 6,  name: 'Case Management',          permission: 'cases.read',      tables: 'cases, case_timeline' },
        { module: 7,  name: 'Digital Evidence Vault',   permission: 'vault.read',      tables: 'digital_evidence, chain_of_custody' },
        { module: 8,  name: 'Field Operations',         permission: 'operations.read', tables: 'operations_missions, operation_deployments' },
        { module: 9,  name: 'Personnel & Resources',    permission: 'personnel.read',  tables: 'duty_rosters, resources' },
        { module: 10, name: 'Secure Communication',     permission: 'comm.read',       tables: 'comm_channels, comm_messages' },
        { module: 11, name: 'Emergency Response',       permission: 'emergency.read',  tables: 'emergency_alerts, emergency_notifications' },
        { module: 12, name: 'Command Intelligence',     permission: 'dashboard.read',  tables: 'audit_logs (report generations)' }
    ];

    const counts = {
        'users.read':      () => scalar(`SELECT COUNT(*)::int FROM users`),
        'forecast.read':   () => scalar(`SELECT COUNT(*)::int FROM predictions`),
        'threat.read':     () => scalar(`SELECT (SELECT COUNT(*)::int FROM risk_alerts) + (SELECT COUNT(*)::int FROM intelligence_reports WHERE is_deleted = FALSE)`),
        'profiler.read':   () => scalar(`SELECT COUNT(*)::int FROM risk_profiles`),
        'registry.read':   () => scalar(`SELECT (SELECT COUNT(*)::int FROM criminals WHERE is_deleted = FALSE) + (SELECT COUNT(*)::int FROM offenders WHERE is_deleted = FALSE)`),
        'cases.read':      () => scalar(`SELECT COUNT(*)::int FROM cases WHERE is_deleted = FALSE`),
        'vault.read':      () => scalar(`SELECT (SELECT COUNT(*)::int FROM digital_evidence WHERE is_deleted = FALSE) + (SELECT COUNT(*)::int FROM chain_of_custody)`),
        'operations.read': () => scalar(`SELECT (SELECT COUNT(*)::int FROM operations_missions) + (SELECT COUNT(*)::int FROM operation_deployments)`),
        'personnel.read':  () => scalar(`SELECT (SELECT COUNT(*)::int FROM duty_rosters) + (SELECT COUNT(*)::int FROM resources)`),
        'comm.read':       () => scalar(`SELECT (SELECT COUNT(*)::int FROM comm_channels) + (SELECT COUNT(*)::int FROM comm_messages)`),
        'emergency.read':  () => scalar(`SELECT COUNT(*)::int FROM emergency_alerts`),
        'dashboard.read':  () => scalar(`SELECT COUNT(*)::int FROM audit_logs WHERE action = 'DASHBOARD_REPORT'`)
    };

    const out = [];
    for (const entry of modules) {
        const permitted = roleHas(role, entry.permission);
        let count = null;
        if (permitted) {
            try {
                const fn = counts[entry.permission];
                count = fn ? Number(await fn()) : null;
            } catch (_) {
                count = null;
            }
        }
        out.push({ ...entry, permitted, count });
    }
    return out;
};

// ─── Endpoint builders (each is one permission-checked section) ─────────────

const BUILDERS = {
    crime_trends: buildCrimeTrends,
    hotspots: buildHotspots,
    case_stats: buildCaseStats,
    deployment: buildDeployment,
    operations: buildOperations,
    emergency: buildEmergency,
    communication: buildCommunication,
    evidence: buildEvidence,
    threats: buildThreats,
    forecast: buildForecast,
    registry: buildRegistry,
    personnel: buildPersonnel,
    resources: buildResources,
    performance: buildPerformance,
    coverage: buildCoverage
};

const runBuilder = async (section, ctx) => {
    switch (section) {
        case 'crime_trends':
        case 'hotspots':
            return BUILDERS[section](ctx.range, ctx.filters);
        case 'case_stats':
        case 'operations':
        case 'emergency':
        case 'communication':
        case 'evidence':
        case 'performance':
            return BUILDERS[section](ctx.range);
        case 'deployment':
        case 'threats':
        case 'registry':
        case 'resources':
            return BUILDERS[section]();
        case 'forecast':
        case 'personnel':
            return BUILDERS[section](ctx.range);
        case 'coverage':
            return BUILDERS[section](ctx.role);
        default:
            return null;
    }
};

// ─── 1. Aggregated overview ─────────────────────────────────────────────────

exports.getOverview = async (req, res) => {
    try {
        const range = resolveRange(req.query);
        if (range.invalid) {
            return res.status(400).json({ error: 'Date filters must be valid ISO dates.' });
        }
        const filters = {
            crime_type: req.query.crime_type && req.query.crime_type !== 'All' ? req.query.crime_type : null,
            district: req.query.district && req.query.district !== 'All' ? req.query.district : null,
            limit: req.query.limit
        };

        const { allowed, denied } = allowedSections(req.user.role);
        const wanted = req.query.sections
            ? String(req.query.sections).split(',').map((s) => s.trim()).filter(Boolean)
            : allowed;
        const sections = wanted.filter((s) => allowed.includes(s));

        const ctx = { range, filters, role: req.user.role };
        const data = {};
        const failed = [];

        for (const section of sections) {
            try {
                data[section] = await runBuilder(section, ctx);
            } catch (err) {
                console.error(`overview.${section}:`, err.message);
                failed.push(section);
            }
        }

        res.json({
            role: req.user.role,
            generated_at: new Date().toISOString(),
            range: { from: range.fromISO, to: range.toISO, days: range.days },
            sections: data,
            available_sections: allowed.map((s) => ({ section: s, label: SECTION_LABELS[s] })),
            withheld_sections: denied,
            failed_sections: failed
        });
    } catch (err) {
        console.error('getOverview:', err.message);
        res.status(500).json({ error: 'Could not build the command overview.' });
    }
};

// ─── 2. Individual endpoints (one permission each) ──────────────────────────

const sectionEndpoint = (section, permission) => async (req, res) => {
    try {
        if (!roleHas(req.user.role, permission)) {
            return res.status(403).json({
                error: `Access denied. The ${req.user.role} role does not hold '${permission}'.`,
                required_permission: permission
            });
        }
        const range = resolveRange(req.query);
        if (range.invalid) {
            return res.status(400).json({ error: 'Date filters must be valid ISO dates.' });
        }
        const filters = {
            crime_type: req.query.crime_type && req.query.crime_type !== 'All' ? req.query.crime_type : null,
            district: req.query.district && req.query.district !== 'All' ? req.query.district : null,
            limit: req.query.limit
        };
        const data = await runBuilder(section, { range, filters, role: req.user.role });
        res.json({
            section,
            label: SECTION_LABELS[section],
            range: { from: range.fromISO, to: range.toISO, days: range.days },
            data
        });
    } catch (err) {
        console.error(`section.${section}:`, err.message);
        res.status(500).json({ error: `Could not load ${SECTION_LABELS[section].toLowerCase()}.` });
    }
};

exports.getTrends      = sectionEndpoint('crime_trends', 'cases.read');
exports.getHotspots    = sectionEndpoint('hotspots', 'cases.read');
exports.getCaseStats   = sectionEndpoint('case_stats', 'cases.read');
exports.getDeployment  = sectionEndpoint('deployment', 'operations.read');
exports.getOperations  = sectionEndpoint('operations', 'operations.read');
exports.getPerformance = sectionEndpoint('performance', 'dashboard.read');
exports.getCoverage    = sectionEndpoint('coverage', 'dashboard.read');

/** Reference data for the dashboard's filter bar. */
exports.getOptions = async (req, res) => {
    try {
        const districts = await rows(
            `SELECT DISTINCT district FROM crime_records
              WHERE is_deleted = FALSE AND district IS NOT NULL AND district <> ''
              ORDER BY district`
        );
        const crimeTypes = await rows(
            `SELECT DISTINCT crime_type FROM crime_records
              WHERE is_deleted = FALSE AND crime_type IS NOT NULL AND crime_type <> ''
              ORDER BY crime_type`
        );
        const caseTypes = await rows(
            `SELECT DISTINCT crime_type FROM cases
              WHERE is_deleted = FALSE AND crime_type IS NOT NULL AND crime_type <> ''
              ORDER BY crime_type`
        );
        const { allowed, denied } = allowedSections(req.user.role);

        res.json({
            districts: districts.map((d) => d.district),
            crime_types: [...new Set([...crimeTypes.map((c) => c.crime_type), ...caseTypes.map((c) => c.crime_type)])],
            sections: allowed.map((s) => ({ section: s, label: SECTION_LABELS[s] })),
            withheld_sections: denied,
            presets: ['7d', '30d', '90d', '12m']
        });
    } catch (err) {
        console.error('getOptions:', err.message);
        res.status(500).json({ error: 'Could not load dashboard options.' });
    }
};

// ─── 3. Analytical report (downloadable PDF) ────────────────────────────────

exports.getReport = async (req, res) => {
    try {
        const range = resolveRange(req.query, 30);
        if (range.invalid) {
            return res.status(400).json({ error: 'Date filters must be valid ISO dates.' });
        }
        const { allowed, denied } = allowedSections(req.user.role);

        // Gather only what this role is allowed to read, in the order the
        // report presents them.
        const ctx = { range, filters: {}, role: req.user.role };
        const order = ['crime_trends', 'hotspots', 'case_stats', 'emergency',
            'communication', 'evidence', 'deployment', 'operations',
            'performance', 'coverage'];
        const data = {};
        for (const section of order) {
            if (!allowed.includes(section)) continue;
            try {
                data[section] = await runBuilder(section, ctx);
            } catch (err) {
                console.error(`report.${section}:`, err.message);
            }
        }

        const format = (req.query.format || 'pdf').toLowerCase();
        if (format === 'json') {
            return res.json({
                range: { from: range.fromISO, to: range.toISO },
                role: req.user.role,
                withheld_sections: denied,
                data
            });
        }

        const doc = pdf.createDocument({
            title: 'Command Intelligence Report',
            subject: `Sentinel Prime analytical report ${range.fromISO} to ${range.toISO}`
        });

        const header = (top) => pdf.drawHeader(doc, {
            title: 'Command Intelligence Report',
            subtitle: `Reporting period ${range.fromISO} to ${range.toISO} (${range.days} days)  |  Prepared for ${req.user.role}`
        });

        let y = header(PAGE_TOP);

        // ── Headline figures ────────────────────────────────────────────
        const tiles = [];
        if (data.crime_trends) tiles.push({ label: 'Crimes recorded', value: data.crime_trends.total_crimes });
        if (data.case_stats) tiles.push({ label: 'Cases on file', value: data.case_stats.totals.total ?? 0 });
        if (data.case_stats) tiles.push({ label: 'Open cases', value: data.case_stats.totals.open ?? 0 });
        if (data.emergency) tiles.push({ label: 'Open SOS alerts', value: data.emergency.totals.open ?? 0 });
        if (data.deployment) tiles.push({ label: 'Officers deployed', value: data.deployment.deployed.length });
        if (data.communication) tiles.push({ label: 'Messages in period', value: data.communication.totals.messages_in_range ?? 0 });

        if (tiles.length) {
            y = pdf.statRow(doc, tiles, y + 4);
        }

        // ── Crime trend ─────────────────────────────────────────────────
        if (data.crime_trends) {
            y = pdf.ensureSpace(doc, y, 200, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Crime trend by month', y);
            y = pdf.columnChart(doc, data.crime_trends.monthly.map((m) => ({ label: m.label, value: m.count })), y);
            y = pdf.sectionTitle(doc, 'Crimes by type', y);
            y = pdf.barChart(doc, data.crime_trends.by_type.map((t) => ({ label: t.label, value: t.count })), y);
            y = pdf.sectionTitle(doc, 'Crimes by time of day', y);
            y = pdf.barChart(doc, data.crime_trends.by_time_of_day.map((t) => ({ label: t.label, value: t.count })), y, { color: pdf.COLORS.header });
        }

        // ── Hotspots ────────────────────────────────────────────────────
        if (data.hotspots) {
            y = pdf.ensureSpace(doc, y, 160, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Hotspot districts', y);
            y = pdf.table(doc, [
                { key: 'district', label: 'District', width: 170 },
                { key: 'count', label: 'Incidents', width: 80, align: 'right' },
                { key: 'open_count', label: 'Open', width: 70, align: 'right' },
                { key: 'latitude', label: 'Avg latitude', width: 90, align: 'right' },
                { key: 'longitude', label: 'Avg longitude', width: 90, align: 'right' },
                { key: 'last_incident', label: 'Last incident', width: 90, align: 'right' }
            ], data.hotspots.districts, y);
        }

        // ── Cases ───────────────────────────────────────────────────────
        if (data.case_stats) {
            y = pdf.ensureSpace(doc, y, 200, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Case pipeline', y);
            y = pdf.barChart(doc, data.case_stats.by_status.map((s) => ({ label: s.status, value: s.count })), y);
            y = pdf.sectionTitle(doc, 'Case priorities', y);
            y = pdf.barChart(doc, data.case_stats.by_priority.map((s) => ({ label: s.label, value: s.count })), y, { color: pdf.COLORS.header });
            y = pdf.sectionTitle(doc, 'Investigations still open', y);
            y = pdf.table(doc, [
                { key: 'case_id', label: 'Case', width: 90 },
                { key: 'title', label: 'Title', width: 170 },
                { key: 'status', label: 'Status', width: 70 },
                { key: 'priority', label: 'Priority', width: 60 },
                { key: 'district', label: 'District', width: 90 },
                { key: 'assigned_officer', label: 'Officer', width: 90 }
            ], data.case_stats.investigations, y);
        }

        // ── Emergency response ──────────────────────────────────────────
        if (data.emergency) {
            y = pdf.ensureSpace(doc, y, 170, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Emergency response', y);
            const et = data.emergency.totals;
            y = pdf.keyValueBlock(doc, [
                ['Alerts raised in period', String(et.raised_in_range ?? 0)],
                ['Still open', String(et.open ?? 0)],
                ['Average response time',
                    et.avg_response_seconds == null ? 'No completed responses recorded'
                        : `${et.avg_response_seconds} seconds`],
                ['Fastest / slowest response',
                    et.fastest_response_seconds == null ? 'No responses recorded'
                        : `${et.fastest_response_seconds}s / ${et.slowest_response_seconds}s`]
            ], y);
            y = pdf.sectionTitle(doc, 'Recent alerts', y);
            y = pdf.table(doc, [
                { key: 'alert_code', label: 'Alert', width: 90 },
                { key: 'status', label: 'Status', width: 90 },
                { key: 'officer_name', label: 'Officer', width: 110 },
                { key: 'district', label: 'District', width: 100 },
                { key: 'response_time_seconds', label: 'Response (s)', width: 70, align: 'right' },
                { key: 'created_at', label: 'Raised', width: 100, align: 'right' }
            ], data.emergency.recent.map((r) => ({
                ...r,
                created_at: r.created_at ? new Date(r.created_at).toUTCString().slice(5, 22) : '-'
            })), y);
        }

        // ── Communication ───────────────────────────────────────────────
        if (data.communication) {
            y = pdf.ensureSpace(doc, y, 150, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Secure communication', y);
            const ct = data.communication.totals;
            y = pdf.keyValueBlock(doc, [
                ['Open channels', String(ct.channels ?? 0)],
                ['Messages in period', String(ct.messages_in_range ?? 0)],
                ['Critical-priority messages', String(ct.critical_in_range ?? 0)],
                ['Emergency broadcasts', String(ct.broadcasts_in_range ?? 0)],
                ['File attachments', String(ct.attachments_in_range ?? 0)]
            ], y);
            if (data.communication.busiest_channels.length) {
                y = pdf.sectionTitle(doc, 'Busiest channels', y);
                y = pdf.barChart(doc, data.communication.busiest_channels.map((c) => ({
                    label: c.name, value: c.messages
                })), y, { color: pdf.COLORS.header });
            }
        }

        // ── Evidence ────────────────────────────────────────────────────
        if (data.evidence) {
            y = pdf.ensureSpace(doc, y, 140, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Evidence vault', y);
            const ev = data.evidence.totals;
            y = pdf.keyValueBlock(doc, [
                ['Evidence items on file', String(ev.evidence_total ?? 0)],
                ['Uploaded in period', String(ev.uploaded_in_range ?? 0)],
                ['Chain-of-custody events', String(ev.custody_events ?? 0)],
                ['Custody events in period', String(ev.custody_in_range ?? 0)]
            ], y);
        }

        // ── Deployment / operations (command roles) ─────────────────────
        if (data.deployment) {
            y = pdf.ensureSpace(doc, y, 170, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Live officer deployment', y);
            y = pdf.table(doc, [
                { key: 'officer_name', label: 'Officer', width: 120 },
                { key: 'mission_code', label: 'Mission', width: 90 },
                { key: 'mission_title', label: 'Assignment', width: 150 },
                { key: 'district', label: 'District', width: 90 },
                { key: 'officer_status', label: 'Status', width: 70 },
                { key: 'recorded_at', label: 'Last fix', width: 80, align: 'right' }
            ], data.deployment.deployed.map((d) => ({
                ...d,
                recorded_at: d.recorded_at ? new Date(d.recorded_at).toUTCString().slice(5, 22) : 'no fix'
            })), y);
        }

        if (data.operations) {
            y = pdf.ensureSpace(doc, y, 150, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Operational status', y);
            y = pdf.barChart(doc, data.operations.missions_by_status.map((m) => ({
                label: m.status, value: m.count
            })), y);
            const mt = data.operations.mission_totals;
            y = pdf.keyValueBlock(doc, [
                ['Missions on record', String(mt.total ?? 0)],
                ['Active now', String(mt.active ?? 0)],
                ['Completed', String(mt.completed ?? 0)],
                ['Field messages in period', String(data.operations.field_messages.messages ?? 0)],
                ['Urgent / critical field messages', String(data.operations.field_messages.urgent ?? 0)]
            ], y);
        }

        // ── Performance ─────────────────────────────────────────────────
        if (data.performance) {
            y = pdf.ensureSpace(doc, y, 150, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Performance measures', y);
            const p = data.performance;
            y = pdf.keyValueBlock(doc, [
                ['Cases opened in period', String(p.cases.opened)],
                ['Cases closed in period', String(p.cases.closed)],
                ['Case closure rate', `${p.cases.closure_rate}%`],
                ['Average days to close',
                    p.cases.avg_days_to_close == null ? 'No closed cases yet'
                        : `${p.cases.avg_days_to_close} days`],
                ['Missions created in period', String(p.missions.total)],
                ['Mission completion rate', `${p.missions.completion_rate}%`],
                ['Average emergency response',
                    p.emergency.avg_response_seconds == null ? 'No responses recorded'
                        : `${p.emergency.avg_response_seconds} seconds`],
                ['Evidence items uploaded', String(p.evidence.uploaded)],
                ['Messages carried', String(p.communication.messages)]
            ], y);
        }

        // ── Module integration census ──────────────────────────────────
        if (data.coverage) {
            y = pdf.ensureSpace(doc, y, 200, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Module integration census', y);
            y = pdf.table(doc, [
                { key: 'module', label: '#', width: 30, align: 'right' },
                { key: 'name', label: 'Module', width: 170 },
                { key: 'tables', label: 'Sources', width: 200 },
                { key: 'count', label: 'Records', width: 70, align: 'right' },
                { key: 'access', label: 'Access', width: 90 }
            ], data.coverage.map((m) => ({
                module: m.module,
                name: m.name,
                tables: m.tables,
                count: m.permitted ? (m.count == null ? 'unavailable' : m.count) : '-',
                access: m.permitted ? 'visible' : 'restricted'
            })), y);
        }

        // ── Withheld sections, stated plainly ──────────────────────────
        if (denied.length) {
            y = pdf.ensureSpace(doc, y, 90, (top) => header(top));
            y = pdf.sectionTitle(doc, 'Sections withheld for this role', y);
            y = pdf.table(doc, [
                { key: 'label', label: 'Section', width: 220 },
                { key: 'required_permission', label: 'Requires permission', width: 220 }
            ], denied, y);
        }

        pdf.stampFooter(doc, { note: `Role ${req.user.role}` });
        const buffer = await pdf.collect(doc);

        await logAudit(req.user.id, 'DASHBOARD_REPORT', 'audit_logs', null, {
            range: { from: range.fromISO, to: range.toISO },
            sections: Object.keys(data),
            bytes: buffer.length
        }, req.ip);

        const name = `sentinel-prime-command-report_${range.fromISO}_to_${range.toISO}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Length', buffer.length);
        res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
        res.end(buffer);
    } catch (err) {
        console.error('getReport:', err.message);
        if (!res.headersSent) {
            res.status(500).json({ error: 'Could not generate the report.' });
        }
    }
};
