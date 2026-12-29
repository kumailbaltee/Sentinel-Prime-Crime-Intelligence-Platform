const db = require('../config/db');
const Offender = require('../models/Offender');
const { ml } = require('../utils/mlClient');
const { logAudit } = require('../utils/auditLogger');


exports.getOffenders = async (req, res) => {
    try {
        const result = await Offender.findAll(req.query);
        res.json(result);
    } catch (error) {
        console.error('getOffenders error:', error);
        res.status(500).json({ error: 'Failed to fetch offenders' });
    }
};

exports.getOffenderById = async (req, res) => {
    try {
        const { id } = req.params;
        const offender = await Offender.findById(id);
        if (!offender) return res.status(404).json({ error: 'Offender not found' });

        const offenses = (await db.query('SELECT * FROM offender_offenses WHERE offender_id = $1 ORDER BY date DESC', [id])).rows;

        const associations = (await db.query(`
            SELECT a.*,
                   o1.name as name1, o2.name as name2,
                   rp1.risk_category as risk_category1, rp2.risk_category as risk_category2
            FROM offender_associations a
            JOIN offenders o1 ON a.offender_id_1 = o1.id
            JOIN offenders o2 ON a.offender_id_2 = o2.id
            LEFT JOIN risk_profiles rp1 ON o1.id = rp1.offender_id AND rp1.id = (SELECT MAX(id) FROM risk_profiles WHERE offender_id = o1.id)
            LEFT JOIN risk_profiles rp2 ON o2.id = rp2.offender_id AND rp2.id = (SELECT MAX(id) FROM risk_profiles WHERE offender_id = o2.id)
            WHERE a.offender_id_1 = $1 OR a.offender_id_2 = $2
        `, [id, id])).rows;

        const riskProfiles = (await db.query('SELECT * FROM risk_profiles WHERE offender_id = $1 ORDER BY scored_at DESC', [id])).rows;

        const watchlist = (await db.query('SELECT * FROM watchlist WHERE offender_id = $1', [id])).rows;

        res.json({
            ...offender,
            offenses,
            associations,
            risk_profiles: riskProfiles,
            watchlist_status: watchlist.length > 0 ? watchlist[0] : null
        });
    } catch (error) {
        console.error('getOffenderById error:', error);
        res.status(500).json({ error: 'Failed to fetch offender details' });
    }
};

exports.createOffender = async (req, res) => {
    try {
        const { name, dob, cnic } = req.body;
        if (!name || !dob || !cnic) return res.status(400).json({ error: 'name, dob, and cnic are required' });

        const existing = (await db.query('SELECT id FROM offenders WHERE cnic = $1', [cnic])).rows;
        if (existing.length > 0) return res.status(409).json({ error: 'CNIC already exists' });

        const userId = req.user?.id || null;
        const newId = await Offender.create({ ...req.body, created_by: userId });

        if (userId) {
            await logAudit(userId, 'CREATE', 'offenders', newId, { name, cnic }, req.ip);
        }

        const offender = await Offender.findById(newId);
        res.status(201).json(offender);
    } catch (error) {
        console.error('createOffender error:', error);
        res.status(500).json({ error: 'Failed to create offender' });
    }
};

exports.updateOffender = async (req, res) => {
    try {
        const { id } = req.params;
        const offender = await Offender.findById(id);
        if (!offender) return res.status(404).json({ error: 'Offender not found' });

        const updates = { ...req.body };
        delete updates.id;
        delete updates.is_deleted;
        delete updates.created_at;
        delete updates.created_by;

        if (updates.cnic && updates.cnic !== offender.cnic) {
            const existing = (await db.query('SELECT id FROM offenders WHERE cnic = $1', [updates.cnic])).rows;
            if (existing.length > 0) return res.status(409).json({ error: 'CNIC already exists' });
        }

        await Offender.update(id, updates);

        const userId = req.user?.id || null;
        if (userId) {
            await logAudit(userId, 'UPDATE', 'offenders', id, updates, req.ip);
        }

        res.json(await Offender.findById(id));
    } catch (error) {
        console.error('updateOffender error:', error);
        res.status(500).json({ error: 'Failed to update offender' });
    }
};

exports.addOffense = async (req, res) => {
    try {
        const { id } = req.params;
        const { crime_type, date, location, sentence, status } = req.body;
        if (!crime_type || !date) return res.status(400).json({ error: 'crime_type and date are required' });

        const offender = await Offender.findById(id);
        if (!offender) return res.status(404).json({ error: 'Offender not found' });

        const result = await db.query(
            'INSERT INTO offender_offenses (offender_id, crime_type, date, location, sentence, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id',
            [id, crime_type, date, location, sentence, status || 'pending']
        );

        const userId = req.user?.id || null;
        if (userId) {
            await logAudit(userId, 'ADD_OFFENSE', 'offender_offenses', result.rows[0].id, { offender_id: id, crime_type }, req.ip);
        }

        req.auto_trigger = true;
        await exports.scoreRisk(req, res);
    } catch (error) {
        console.error('addOffense error:', error);
        res.status(500).json({ error: 'Failed to add offense' });
    }
};

exports.scoreRisk = async (req, res) => {
    try {
        const id = req.params.id;
        const offender = await Offender.findById(id);
        if (!offender) return req.auto_trigger ? null : res.status(404).json({ error: 'Offender not found' });

        const offenses = (await db.query('SELECT * FROM offender_offenses WHERE offender_id = $1 ORDER BY date DESC', [id])).rows;
        const associations = (await db.query('SELECT * FROM offender_associations WHERE offender_id_1 = $1 OR offender_id_2 = $2', [id, id])).rows;

        const age = Math.floor((new Date() - new Date(offender.dob)) / 31557600000);
        const prior_offenses = offenses.length;
        const crime_types = offenses.map(o => o.crime_type).join(',');

        let time_between = 0;
        if (prior_offenses > 1) {
            time_between = Math.floor((new Date(offenses[0].date) - new Date(offenses[1].date)) / 86400000);
        }

        const sentence_served = 0;
        const violence_history = offenses.some(o => o.crime_type.toLowerCase().includes('assault') || o.crime_type.toLowerCase().includes('murder')) ? 1 : 0;
        const drug_related = offenses.some(o => o.crime_type.toLowerCase().includes('drug')) ? 1 : 0;
        const has_gang = associations.some(a => a.association_type === 'gang_member') ? 1 : 0;

        const offender_data = {
            age,
            gender: offender.gender,
            prior_offenses,
            crime_types,
            time_between_offenses_days: Math.max(0, time_between),
            sentence_served_months: sentence_served,
            has_gang_affiliation: has_gang,
            drug_related,
            violence_history
        };

        const mlRes = await ml.post('/profiler/score-risk', { offender_data });
        const analysis = mlRes.data;

        const userId = req.user?.id || null;

        const insertRes = await db.query(
            `INSERT INTO risk_profiles (offender_id, risk_score, risk_category, reoffend_probability, contributing_factors, scored_by)
             VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
            [id, analysis.risk_score, analysis.risk_category, analysis.reoffend_probability, JSON.stringify(analysis.contributing_factors), userId]
        );

        if (userId) {
            await logAudit(userId, 'CREATE', 'risk_profiles', insertRes.rows[0].id, { offender_id: id, risk_score: analysis.risk_score }, req.ip);
        }

        if (analysis.risk_score >= 70) {
            await db.query(
                `INSERT INTO watchlist (offender_id, added_by, reason)
                 VALUES ($1, $2, $3)
                 ON CONFLICT (offender_id) DO NOTHING`,
                [id, userId || 1, 'Auto-added: High risk score']
            );
        }

        if (!req.auto_trigger) {
            res.json(analysis);
        }
    } catch (error) {
        console.error('scoreRisk error:', error);
        if (!req.auto_trigger) res.status(500).json({ error: 'Failed to score risk' });
    }
};

exports.getNetwork = async (req, res) => {
    try {
        const { id } = req.params;
        const associations = (await db.query(`
            SELECT a.*,
                   o1.name as name1, o2.name as name2,
                   rp1.risk_category as risk_category1, rp2.risk_category as risk_category2
            FROM offender_associations a
            JOIN offenders o1 ON a.offender_id_1 = o1.id
            JOIN offenders o2 ON a.offender_id_2 = o2.id
            LEFT JOIN risk_profiles rp1 ON o1.id = rp1.offender_id AND rp1.id = (SELECT MAX(id) FROM risk_profiles WHERE offender_id = o1.id)
            LEFT JOIN risk_profiles rp2 ON o2.id = rp2.offender_id AND rp2.id = (SELECT MAX(id) FROM risk_profiles WHERE offender_id = o2.id)
            WHERE a.offender_id_1 = $1 OR a.offender_id_2 = $2
        `, [id, id])).rows;

        const mlRes = await ml.post('/profiler/network', { offender_id: parseInt(id), associations });
        res.json(mlRes.data);
    } catch (error) {
        console.error('getNetwork error:', error);
        res.status(500).json({ error: 'Failed to generate network' });
    }
};

exports.getWatchlist = async (req, res) => {
    try {
        const { status } = req.query;
        let query = `
            SELECT w.*, o.name, o.cnic, rp.risk_score, rp.risk_category
            FROM watchlist w
            JOIN offenders o ON w.offender_id = o.id
            LEFT JOIN risk_profiles rp ON o.id = rp.offender_id AND rp.id = (SELECT MAX(id) FROM risk_profiles WHERE offender_id = o.id)
        `;
        const params = [];
        if (status) {
            params.push(status);
            query += ` WHERE w.status = $${params.length}`;
        }
        query += ' ORDER BY w.added_at DESC';

        const rows = (await db.query(query, params)).rows;
        res.json(rows);
    } catch (error) {
        console.error('getWatchlist error:', error);
        res.status(500).json({ error: 'Failed to fetch watchlist' });
    }
};

exports.updateWatchlistStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;
        if (!['active', 'resolved'].includes(status)) return res.status(400).json({ error: 'Invalid status' });

        await db.query(
            `UPDATE watchlist SET status = $1, resolved_at = CASE WHEN $2 = 'resolved' THEN NOW() ELSE NULL END WHERE id = $3`,
            [status, status, id]
        );

        const userId = req.user?.id || null;
        if (userId) {
            await logAudit(userId, 'UPDATE', 'watchlist', id, { status }, req.ip);
        }

        res.json({ message: 'Watchlist updated' });
    } catch (error) {
        console.error('updateWatchlistStatus error:', error);
        res.status(500).json({ error: 'Failed to update watchlist' });
    }
};

exports.addAssociation = async (req, res) => {
    try {
        const { id } = req.params;
        const { offender_id_2, association_type } = req.body;

        if (!offender_id_2) return res.status(400).json({ error: 'offender_id_2 is required' });

        const result = await db.query(
            'INSERT INTO offender_associations (offender_id_1, offender_id_2, association_type) VALUES ($1, $2, $3) RETURNING id',
            [id, offender_id_2, association_type || 'known_associate']
        );

        const userId = req.user?.id || null;
        if (userId) {
            await logAudit(userId, 'CREATE', 'offender_associations', result.rows[0].id, { offender_id_1: id, offender_id_2, association_type }, req.ip);
        }

        res.json({ id: result.rows[0].id });
    } catch (error) {
        console.error('addAssociation error:', error);
        res.status(500).json({ error: 'Failed to add association' });
    }
};

exports.getTimeline = async (req, res) => {
    try {
        const { id } = req.params;
        const offender = await Offender.findById(id);
        if (!offender) return res.status(404).json({ error: 'Offender not found' });

        const timeline = [];

        // 1. Offenses
        const offenses = (await db.query('SELECT * FROM offender_offenses WHERE offender_id = $1', [id])).rows;
        offenses.forEach(o => {
            const crime = o.crime_type.toLowerCase();
            let severity = 'Medium';
            if (crime.includes('murder') || crime.includes('assault') || crime.includes('kidnap')) severity = 'Critical';
            else if (crime.includes('robbery') || crime.includes('drug') || crime.includes('weapon') || crime.includes('terror')) severity = 'High';
            
            timeline.push({
                event_type: 'offense',
                date: new Date(o.date),
                description: o.crime_type,
                severity,
                metadata: { location: o.location, status: o.status, sentence: o.sentence }
            });
        });

        // 2. Risk Profiles
        const riskProfiles = (await db.query('SELECT * FROM risk_profiles WHERE offender_id = $1', [id])).rows;
        riskProfiles.forEach(rp => {
            timeline.push({
                event_type: 'risk_score',
                date: new Date(rp.scored_at),
                description: `Risk Score Updated: ${rp.risk_score}`,
                severity: rp.risk_category === 'Critical' ? 'Critical' : 
                          rp.risk_category === 'High' ? 'High' : 
                          rp.risk_category === 'Medium' ? 'Medium' : 'Low',
                metadata: { score: rp.risk_score, category: rp.risk_category }
            });
        });

        // 3. Watchlist
        const watchlist = (await db.query('SELECT * FROM watchlist WHERE offender_id = $1', [id])).rows;
        watchlist.forEach(w => {
            timeline.push({
                event_type: 'watchlist',
                date: new Date(w.added_at),
                description: 'Added to Watchlist',
                severity: 'High',
                metadata: { reason: w.reason }
            });
            if (w.resolved_at) {
                timeline.push({
                    event_type: 'watchlist_resolved',
                    date: new Date(w.resolved_at),
                    description: 'Resolved from Watchlist',
                    severity: 'Low',
                    metadata: {}
                });
            }
        });

        // Sort by date ASC
        timeline.sort((a, b) => a.date - b.date);

        res.json(timeline);
    } catch (error) {
        console.error('getTimeline error:', error);
        res.status(500).json({ error: 'Failed to fetch timeline' });
    }
};
