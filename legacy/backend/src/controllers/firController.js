const pool = require('../config/db');

// Create a new FIR
const createFIR = async (req, res) => {
  try {
    const { complainantName, cnic, incidentDetails } = req.body;
    const registeredByID = req.user.id;
    
    // Generate a unique FIR number based on year and sequence
    const year = new Date().getFullYear();
    const countRes = await pool.query('SELECT COUNT(*) FROM "FIR" WHERE EXTRACT(YEAR FROM "createdAt") = $1', [year]);
    const seq = parseInt(countRes.rows[0].count) + 1;
    const firNumber = `FIR-${year}-${seq.toString().padStart(4, '0')}`;

    const result = await pool.query(`
      INSERT INTO "FIR" ("firNumber", "complainantName", "complainantCNIC", "incidentDetails", "registeredByID", "status")
      VALUES ($1, $2, $3, $4, $5, 'Registered')
      RETURNING *
    `, [firNumber, complainantName, cnic, incidentDetails, registeredByID]);

    const fir = result.rows[0];

    // Log the event
    await pool.query(`
      INSERT INTO "InvestigationTimeline" ("action", "details", "performedByID")
      VALUES ($1, $2, $3)
    `, ['FIR_REGISTERED', `FIR ${firNumber} registered`, registeredByID]);

    return res.status(201).json({ success: true, fir });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Get all FIRs
const getFIRs = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT f.*, u."fullName" as "registeredByName"
      FROM "FIR" f
      LEFT JOIN "User" u ON f."registeredByID" = u."userID"
      ORDER BY f."createdAt" DESC
    `);
    return res.status(200).json({ success: true, firs: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Update FIR status
const updateFIRStatus = async (req, res) => {
  try {
    const { firID } = req.params;
    const { status } = req.body; // e.g., 'Assigned', 'Under Investigation', 'Closed'
    const performedByID = req.user.id;

    const result = await pool.query(`
      UPDATE "FIR" SET "status" = $1 WHERE "firID" = $2 RETURNING *
    `, [status, firID]);

    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'FIR not found' });

    // Log the event
    await pool.query(`
      INSERT INTO "InvestigationTimeline" ("action", "details", "performedByID")
      VALUES ($1, $2, $3)
    `, ['FIR_STATUS_UPDATED', `FIR ${firID} status changed to ${status}`, performedByID]);

    return res.status(200).json({ success: true, fir: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { createFIR, getFIRs, updateFIRStatus };
