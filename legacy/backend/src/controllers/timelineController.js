const pool = require('../config/db');

// Get timeline for a specific case or globally
const getTimeline = async (req, res) => {
  try {
    const { caseID } = req.query;
    
    let query = `
      SELECT t.*, u."fullName" as "performedByName"
      FROM "InvestigationTimeline" t
      LEFT JOIN "User" u ON t."performedByID" = u."userID"
    `;
    const params = [];
    
    if (caseID) {
      query += ` WHERE t."caseID" = $1`;
      params.push(caseID);
    }
    
    query += ` ORDER BY t."createdAt" DESC LIMIT 100`;

    const result = await pool.query(query, params);
    
    return res.status(200).json({ success: true, timeline: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Add a custom timeline event
const addTimelineEvent = async (req, res) => {
  try {
    const { caseID, action, details } = req.body;
    const performedByID = req.user.id;

    const result = await pool.query(`
      INSERT INTO "InvestigationTimeline" ("caseID", "action", "details", "performedByID")
      VALUES ($1, $2, $3, $4)
      RETURNING *
    `, [caseID || null, action, details, performedByID]);

    return res.status(201).json({ success: true, event: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { getTimeline, addTimelineEvent };
