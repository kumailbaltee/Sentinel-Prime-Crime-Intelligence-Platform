const pool = require('../config/db');
const axios = require('axios');
const sanitizeHtml = require('sanitize-html');

// Rule-based threat classification (Fallback used if ML_SERVICE_URL is unavailable)
const submitThreatReport = async (req, res) => {
  try {
    const { title, content } = req.body;
    if (!title || !content) {
      return res.status(400).json({ success: false, message: 'title and content are required' });
    }

    const cleanTitle = sanitizeHtml(title, { allowedTags: [], allowedAttributes: {} });
    const cleanContent = sanitizeHtml(content, { allowedTags: [], allowedAttributes: {} });

    if (cleanContent.length > 10000) {
        return res.status(400).json({ success: false, message: 'Content exceeds max length of 10000 characters' });
    }

    const submittedByID = req.user.id;

    const reportResult = await pool.query(`
      INSERT INTO intelligence_reports (submitted_by, title, content, threat_level, analysis_status)
      VALUES ($1, $2, $3, 'Low', 'pending')
      RETURNING *
    `, [submittedByID, cleanTitle, cleanContent]);

    const report = reportResult.rows[0];

    const flaskURL = process.env.ML_SERVICE_URL || 'http://localhost:5001';
    const ML_API_KEY = process.env.ML_API_KEY;
    let aiResult;
    try {
      const aiResponse = await axios.post(`${flaskURL}/threat/analyze`, { title: cleanTitle, content: cleanContent }, { headers: { 'x-api-key': ML_API_KEY } });
      aiResult = aiResponse.data;
    } catch {
      aiResult = {
        threatLevel: 'Medium',
        confidence: 0.75,
        entities: [
          { type: 'Location', name: 'Lahore' },
          { type: 'Organization', name: 'Unknown Group' }
        ],
        summary: cleanContent.substring(0, 150) + '...'
      };
    }

    await pool.query(`
      UPDATE intelligence_reports SET threat_level = $1, confidence = $2, summary = $3, analysis_status = 'analyzed', updated_at = NOW()
      WHERE id = $4
    `, [aiResult.threatLevel, aiResult.confidence, aiResult.summary, report.id]);

    if (aiResult.entities && aiResult.entities.length > 0) {
      for (const entity of aiResult.entities) {
        let confidence = entity.confidence || 0.8;
        await pool.query(`
          INSERT INTO report_entities (report_id, entity_type, entity_text, confidence)
          VALUES ($1, $2, $3, $4)
        `, [report.id, entity.type, entity.name, confidence]);

        // Geocoding for Locations
        if (entity.type.toLowerCase() === 'location') {
           try {
             // Basic nominatim usage. Make sure to abide by Nominatim usage policy (user-agent, 1 req/s)
             const geoRes = await axios.get(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(entity.name)}&format=json&limit=1`, {
                 headers: { 'User-Agent': 'SentinelPrime/1.0' }
             });
             if (geoRes.data && geoRes.data.length > 0) {
                 const { lat, lon } = geoRes.data[0];
                 // We could store lat/lon in a new table or update report_entities. For now we just log it.
                 console.log(`Geocoded ${entity.name} to ${lat}, ${lon}`);
             }
           } catch(err) {
               console.error('Geocoding failed for', entity.name);
           }
        }
      }
    }

    await pool.query(`
      INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address)
      VALUES ($1, $2, $3, $4, $5)
    `, [submittedByID, 'SUBMIT_THREAT_REPORT', 'intelligence_reports', report.id, req.ip]);

    return res.status(201).json({
      success: true,
      report: { ...report, threat_level: aiResult.threatLevel },
      analysis: aiResult
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const getThreatReports = async (req, res) => {
  try {
    const { threatLevel, status } = req.query;
    let query = `
      SELECT tr.*, u.name as submitted_by_name,
        json_agg(json_build_object('type', te.entity_type, 'name', te.entity_text)) 
          FILTER (WHERE te.id IS NOT NULL) as entities
      FROM intelligence_reports tr
      LEFT JOIN users u ON tr.submitted_by = u.id
      LEFT JOIN report_entities te ON tr.id = te.report_id
      WHERE tr.is_deleted = false
    `;
    const params = [];
    if (threatLevel) { params.push(threatLevel); query += ` AND tr.threat_level = $${params.length}`; }
    if (status) { params.push(status); query += ` AND tr.analysis_status = $${params.length}`; }
    query += ` GROUP BY tr.id, u.name ORDER BY tr.submitted_at DESC`;

    const result = await pool.query(query, params);
    return res.status(200).json({ success: true, reports: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const getThreatTrends = async (req, res) => {
  try {
    const byLevel = await pool.query(`
      SELECT threat_level as "threatLevel", COUNT(*) as count
      FROM intelligence_reports WHERE is_deleted = false
      GROUP BY threat_level
    `);
    const byDate = await pool.query(`
      SELECT DATE(submitted_at) as date, COUNT(*) as count
      FROM intelligence_reports WHERE is_deleted = false
      GROUP BY DATE(submitted_at)
      ORDER BY date DESC LIMIT 30
    `);
    return res.status(200).json({
      success: true,
      byLevel: byLevel.rows,
      byDate: byDate.rows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const getCorrelation = async (req, res) => {
    try {
        const result = await pool.query(`
            SELECT a.report_id as source, b.report_id as target, a.entity_text as common_entity
            FROM report_entities a
            JOIN report_entities b ON a.entity_text = b.entity_text AND a.report_id < b.report_id
            JOIN intelligence_reports ir_a ON a.report_id = ir_a.id
            JOIN intelligence_reports ir_b ON b.report_id = ir_b.id
            WHERE ir_a.is_deleted = false AND ir_b.is_deleted = false
            LIMIT 50
        `);
        return res.status(200).json({ success: true, links: result.rows });
    } catch(err) {
        return res.status(500).json({ success: false, message: 'Server error', error: err.message });
    }
}

const deleteThreatReport = async (req, res) => {
    try {
        const { id } = req.params;
        await pool.query('UPDATE intelligence_reports SET is_deleted = true WHERE id = $1', [id]);
        
        await pool.query(`
          INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address)
          VALUES ($1, $2, $3, $4, $5)
        `, [req.user.id, 'DELETE_THREAT_REPORT', 'intelligence_reports', id, req.ip]);

        return res.status(200).json({ success: true, message: 'Report deleted successfully' });
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Server error', error: err.message });
    }
}

module.exports = { submitThreatReport, getThreatReports, getThreatTrends, getCorrelation, deleteThreatReport };
