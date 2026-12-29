const pool = require('../config/db');
const axios = require('axios');

const maskCNIC = (cnic) => {
  if (!cnic) return 'XXXXX-XXXXX-X';
  const str = String(cnic).replace(/-/g, '');
  return 'XXXXX-XXXXX-' + str.slice(-1);
};

const logAudit = async (user_id, action, table_name, record_id, ip_address) => {
  try {
    await pool.query(
      `INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address) VALUES ($1, $2, $3, $4, $5)`,
      [user_id, action, table_name, record_id, ip_address]
    );
  } catch (e) { console.error('Audit log failed:', e.message); }
};

const getOffenders = async (req, res) => {
  try {
    const { search, riskLevel, status } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    let query = `
      SELECT o.id as offender_id, o.name as full_name, o.cnic, o.risk_score, 
             o.status, o.gender, o.nationality, o.created_at,
             COUNT(DISTINCT ocl.crime_record_id) as arrest_count,
             u.name as registered_by_name
      FROM offenders o
      LEFT JOIN offender_crime_links ocl ON o.id = ocl.offender_id
      LEFT JOIN users u ON o.registered_by = u.id
      WHERE o.is_deleted = false
    `;
    const params = [];
    
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (o.name ILIKE $${params.length} OR o.cnic ILIKE $${params.length})`;
    }
    if (status) { params.push(status); query += ` AND o.status = $${params.length}`; }
    if (riskLevel === 'High') { query += ` AND o.risk_score >= 70`; }
    else if (riskLevel === 'Medium') { query += ` AND o.risk_score >= 40 AND o.risk_score < 70`; }
    else if (riskLevel === 'Low') { query += ` AND o.risk_score < 40`; }

    query += ` GROUP BY o.id, u.name ORDER BY o.risk_score DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);
    const countResult = await pool.query(`SELECT COUNT(*) FROM offenders WHERE is_deleted = false`);

    const offenders = result.rows.map(o => ({ ...o, cnic: maskCNIC(o.cnic) }));

    return res.status(200).json({ success: true, offenders, total: parseInt(countResult.rows[0].count), page, limit });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const createOffender = async (req, res) => {
  try {
    const { fullName, dateOfBirth, gender, nationality, address, cnic, crimeIDs, aliases, modus_operandi } = req.body;
    if (!fullName) return res.status(400).json({ success: false, message: 'fullName is required' });

    const registeredByID = req.user.id;
    let riskScore = 20;
    if (crimeIDs && crimeIDs.length > 0) riskScore = Math.min(crimeIDs.length * 15 + 20, 100);

    const result = await pool.query(`
      INSERT INTO offenders 
        (registered_by, name, date_of_birth, gender, nationality, address, cnic, risk_score, status, aliases, modus_operandi)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active', $9, $10)
      RETURNING *
    `, [registeredByID, fullName, dateOfBirth || null, gender || null, nationality || null, address || null, cnic || null, riskScore, aliases || null, modus_operandi || null]);

    const offender = result.rows[0];

    if (crimeIDs && crimeIDs.length > 0) {
      for (const crimeID of crimeIDs) {
        await pool.query(`
          INSERT INTO offender_crime_links (offender_id, crime_record_id, role)
          VALUES ($1, $2, 'suspect')
          ON CONFLICT DO NOTHING
        `, [offender.id, crimeID]);
      }
    }

    // Add initial timeline event
    await pool.query(`
      INSERT INTO offender_timeline (offender_id, event_type, event_description, event_date)
      VALUES ($1, 'registration', 'Offender profile created in system', NOW())
    `, [offender.id]);

    await logAudit(registeredByID, 'CREATE_OFFENDER', 'offenders', offender.id, req.ip);

    return res.status(201).json({ success: true, offender: { ...offender, cnic: maskCNIC(offender.cnic) } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const getOffenderDetail = async (req, res) => {
  try {
    const { offenderID } = req.params;
    const offender = await pool.query(`
      SELECT o.*, u.name as registered_by_name
      FROM offenders o
      LEFT JOIN users u ON o.registered_by = u.id
      WHERE o.id = $1 AND o.is_deleted = false
    `, [offenderID]);

    if (offender.rows.length === 0) return res.status(404).json({ success: false, message: 'Offender not found' });

    const crimes = await pool.query(`
      SELECT cr.*, ocl.role
      FROM crime_records cr
      JOIN offender_crime_links ocl ON cr.id = ocl.crime_record_id
      WHERE ocl.offender_id = $1
      ORDER BY cr.date DESC
    `, [offenderID]);

    const timeline = await pool.query(`
      SELECT * FROM offender_timeline WHERE offender_id = $1 ORDER BY event_date DESC
    `, [offenderID]).catch(() => ({ rows: [] }));

    const offenderData = offender.rows[0];
    
    // Only expose full CNIC to admin
    if (req.user.role !== 'admin') {
      offenderData.cnic = maskCNIC(offenderData.cnic);
    }

    await logAudit(req.user.id, 'VIEW_OFFENDER', 'offenders', offenderID, req.ip);

    return res.status(200).json({ success: true, offender: offenderData, crimes: crimes.rows, timeline: timeline.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const getWatchlist = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT o.id as offender_id, o.name as full_name, o.risk_score, o.status, 
             COUNT(ocl.crime_record_id) as crime_count
      FROM offenders o
      LEFT JOIN offender_crime_links ocl ON o.id = ocl.offender_id
      WHERE o.risk_score >= 70 AND o.is_deleted = false
      GROUP BY o.id
      ORDER BY o.risk_score DESC
    `);
    return res.status(200).json({ success: true, watchlist: result.rows.map(o => ({ ...o, cnic: maskCNIC(o.cnic) })) });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const scoreRisk = async (req, res) => {
  try {
    const { offenderID } = req.params;
    const offenderRes = await pool.query(`SELECT * FROM offenders WHERE id = $1 AND is_deleted = false`, [offenderID]);
    if (offenderRes.rows.length === 0) return res.status(404).json({ success: false, message: 'Offender not found' });
    
    const offender = offenderRes.rows[0];
    const crimesRes = await pool.query(`
      SELECT cr.* FROM crime_records cr
      JOIN offender_crime_links ocl ON cr.id = ocl.crime_record_id
      WHERE ocl.offender_id = $1
    `, [offenderID]);

    const offender_data = {
      age: offender.date_of_birth ? new Date().getFullYear() - new Date(offender.date_of_birth).getFullYear() : 30,
      gender: offender.gender,
      crime_count: crimesRes.rows.length,
      crimes: crimesRes.rows.map(c => c.crime_type)
    };

    const flaskURL = process.env.ML_SERVICE_URL || 'http://localhost:5001';
    const ML_API_KEY = process.env.ML_API_KEY;
    let aiResult;
    try {
      const response = await axios.post(`${flaskURL}/profiler/score-risk`, { offender_data }, { headers: { 'x-api-key': ML_API_KEY } });
      aiResult = response.data;
    } catch {
      const base = Math.min(crimesRes.rows.length * 15 + 20, 100);
      aiResult = { risk_score: base, risk_category: base >= 70 ? 'High' : base >= 40 ? 'Medium' : 'Low', reoffend_probability: base / 100 };
    }

    await pool.query(`UPDATE offenders SET risk_score = $1, updated_at = NOW() WHERE id = $2`, [aiResult.risk_score, offenderID]);
    
    await pool.query(`
      INSERT INTO offender_timeline (offender_id, event_type, event_description, event_date)
      VALUES ($1, 'risk_assessment', $2, NOW())
    `, [offenderID, `Risk score updated to ${aiResult.risk_score} (${aiResult.risk_category})`]).catch(() => {});

    await logAudit(req.user.id, 'SCORE_RISK', 'offenders', offenderID, req.ip);
    
    return res.status(200).json({ success: true, aiResult });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const getNetworkGraph = async (req, res) => {
  try {
    const { offenderID } = req.params;
    
    const result = await pool.query(`
      SELECT ocl2.offender_id as associate_id, o.name as full_name, COUNT(ocl2.crime_record_id) as shared_crimes
      FROM offender_crime_links ocl1
      JOIN offender_crime_links ocl2 ON ocl1.crime_record_id = ocl2.crime_record_id AND ocl1.offender_id != ocl2.offender_id
      JOIN offenders o ON ocl2.offender_id = o.id
      WHERE ocl1.offender_id = $1
      GROUP BY ocl2.offender_id, o.name
    `, [offenderID]);

    const associations = result.rows.map(r => ({ associate_id: r.associate_id, name: r.full_name, shared_crimes: parseInt(r.shared_crimes) }));
    
    const nodes = [
      { id: parseInt(offenderID), label: 'Subject', isMain: true },
      ...associations.map(a => ({ id: a.associate_id, label: a.name, isMain: false }))
    ];
    const edges = associations.map(a => ({ source: parseInt(offenderID), target: a.associate_id, weight: a.shared_crimes }));

    return res.status(200).json({ success: true, network: { nodes, edges } });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const getAnalytics = async (req, res) => {
  try {
    const [byGender, byStatus, byRisk, recentActivity] = await Promise.all([
      pool.query(`SELECT gender, COUNT(*) as count FROM offenders WHERE is_deleted = false GROUP BY gender`),
      pool.query(`SELECT status, COUNT(*) as count FROM offenders WHERE is_deleted = false GROUP BY status`),
      pool.query(`
        SELECT 
          CASE WHEN risk_score >= 70 THEN 'High' WHEN risk_score >= 40 THEN 'Medium' ELSE 'Low' END as risk_category,
          COUNT(*) as count 
        FROM offenders WHERE is_deleted = false GROUP BY risk_category
      `),
      pool.query(`SELECT DATE(created_at) as date, COUNT(*) as count FROM offenders WHERE is_deleted = false AND created_at >= NOW() - INTERVAL '30 days' GROUP BY DATE(created_at) ORDER BY date`)
    ]);
    
    return res.status(200).json({ 
      success: true,
      analytics: { byGender: byGender.rows, byStatus: byStatus.rows, byRisk: byRisk.rows, recentActivity: recentActivity.rows }
    });
  } catch(error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

const softDeleteOffender = async (req, res) => {
  try {
    const { offenderID } = req.params;
    await pool.query(`UPDATE offenders SET is_deleted = true, updated_at = NOW() WHERE id = $1`, [offenderID]);
    await logAudit(req.user.id, 'DELETE_OFFENDER', 'offenders', offenderID, req.ip);
    return res.status(200).json({ success: true, message: 'Offender record archived' });
  } catch(error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getOffenders, createOffender, getOffenderDetail, getWatchlist, scoreRisk, getNetworkGraph, getAnalytics, softDeleteOffender };
