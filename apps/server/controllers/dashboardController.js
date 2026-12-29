/**
 * Command overview — a single aggregated snapshot that powers the landing
 * dashboard for every role. Spans Modules 1-8.
 */
const db = require('../config/db');

const count = async (sql, params = []) => {
    const res = await db.query(sql, params);
    return Number(res.rows[0]?.c || 0);
};

exports.getStats = async (req, res) => {
    try {
        const user = req.user;
        const isOfficer = user.role === 'Officer';

        const [
            totalCases, openCases, closedCases,
            activeAlerts, criticalThreats, pendingAnalyses,
            registrySize, watchlistCount, totalOffenders,
            totalEvidence, custodyEvents,
            totalMissions, activeMissions, deployedOfficers, liveOfficers
        ] = await Promise.all([
            count('SELECT COUNT(*)::int AS c FROM cases WHERE is_deleted = FALSE'),
            count("SELECT COUNT(*)::int AS c FROM cases WHERE is_deleted = FALSE AND status <> 'Closed'"),
            count("SELECT COUNT(*)::int AS c FROM cases WHERE is_deleted = FALSE AND status = 'Closed'"),
            count("SELECT COUNT(*)::int AS c FROM risk_alerts WHERE status = 'active'"),
            count("SELECT COUNT(*)::int AS c FROM intelligence_reports WHERE threat_level = 'Critical' AND is_deleted = FALSE"),
            count("SELECT COUNT(*)::int AS c FROM intelligence_reports WHERE analysis_status = 'pending' AND is_deleted = FALSE"),
            count('SELECT COUNT(*)::int AS c FROM criminals WHERE is_deleted = FALSE'),
            count("SELECT COUNT(*)::int AS c FROM watchlist WHERE status = 'active'"),
            count('SELECT COUNT(*)::int AS c FROM offenders WHERE is_deleted = FALSE'),
            count('SELECT COUNT(*)::int AS c FROM digital_evidence WHERE is_deleted = FALSE'),
            count('SELECT COUNT(*)::int AS c FROM chain_of_custody'),
            count('SELECT COUNT(*)::int AS c FROM operations_missions'),
            count("SELECT COUNT(*)::int AS c FROM operations_missions WHERE status = 'active'"),
            count("SELECT COUNT(*)::int AS c FROM operation_deployments WHERE status = 'deployed'"),
            count("SELECT COUNT(DISTINCT officer_id)::int AS c FROM officer_locations WHERE recorded_at >= NOW() - INTERVAL '15 minutes'")
        ]);

        // Case pipeline for the dashboard chart
        const caseByStatus = (await db.query(
            'SELECT status, COUNT(*)::int AS c FROM cases WHERE is_deleted = FALSE GROUP BY status'
        )).rows;

        // Threat distribution
        const threatByLevel = (await db.query(
            `SELECT threat_level, COUNT(*)::int AS c FROM intelligence_reports
             WHERE is_deleted = FALSE AND threat_level IS NOT NULL GROUP BY threat_level`
        )).rows;

        // Recent activity feed
        const recentActivity = (await db.query(
            `SELECT a.action, a.table_name, a.timestamp, u.name AS user_name
             FROM audit_logs a LEFT JOIN users u ON a.user_id = u.id
             ORDER BY a.timestamp DESC LIMIT 8`
        )).rows;

        res.json({
            cases: { total: totalCases, open: openCases, closed: closedCases, by_status: caseByStatus },
            threats: { active_alerts: activeAlerts, critical: criticalThreats, pending_analyses: pendingAnalyses, by_level: threatByLevel },
            registry: { criminals: registrySize, offenders: totalOffenders, watchlist: watchlistCount },
            evidence: { total: totalEvidence, custody_events: custodyEvents },
            operations: {
                total_missions: totalMissions,
                active_missions: activeMissions,
                deployed_officers: deployedOfficers,
                live_officers: liveOfficers
            },
            recent_activity: recentActivity,
            role: user.role
        });
    } catch (err) {
        console.error('getDashboardStats:', err);
        res.status(500).json({ error: 'Failed to fetch dashboard statistics' });
    }
};
