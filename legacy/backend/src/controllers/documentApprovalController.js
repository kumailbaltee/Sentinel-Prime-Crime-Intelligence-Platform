const pool = require('../config/db');

// Submit a document for approval
const submitDocument = async (req, res) => {
  try {
    const { documentType, referenceID, comments } = req.body;
    const result = await pool.query(`
      INSERT INTO document_approvals (document_type, reference_id, comments)
      VALUES ($1, $2, $3)
      RETURNING *
    `, [documentType, referenceID, comments]);

    // Log the event
    if (documentType.toLowerCase() === 'case') {
      await pool.query(`
        INSERT INTO case_timeline (case_id, event_type, description, created_by)
        VALUES ($1, $2, $3, $4)
      `, [referenceID, 'document_submitted', `${documentType} submitted for review`, req.user.id]).catch(()=>({}));
    }
    
    await pool.query(`
      INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address)
      VALUES ($1, $2, $3, $4, $5)
    `, [req.user.id, 'DOCUMENT_SUBMITTED', 'document_approvals', result.rows[0].id, req.ip]);

    return res.status(201).json({ success: true, document: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// Review a document (Approve/Reject)
const reviewDocument = async (req, res) => {
  try {
    const { approvalID } = req.params;
    const { status, comments } = req.body; // status: 'Approved' or 'Rejected'
    const reviewedByID = req.user.id;

    const result = await pool.query(`
      UPDATE document_approvals SET status = $1, comments = $2, reviewed_by_id = $3, updated_at = CURRENT_TIMESTAMP
      WHERE id = $4
      RETURNING *
    `, [status.toLowerCase(), comments, reviewedByID, approvalID]);

    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Document not found' });

    // Log the event
    const doc = result.rows[0];
    if (doc.document_type.toLowerCase() === 'case') {
      await pool.query(`
        INSERT INTO case_timeline (case_id, event_type, description, created_by)
        VALUES ($1, $2, $3, $4)
      `, [doc.reference_id, `document_${status.toLowerCase()}`, `Document ${approvalID} ${status}`, reviewedByID]).catch(()=>({}));
    }
    
    await pool.query(`
      INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address)
      VALUES ($1, $2, $3, $4, $5)
    `, [reviewedByID, `DOCUMENT_${status.toUpperCase()}`, 'document_approvals', approvalID, req.ip]);

    return res.status(200).json({ success: true, document: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Get pending documents
const getPendingDocuments = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT d.*, u.name as reviewed_by_name
      FROM document_approvals d
      LEFT JOIN users u ON d.reviewed_by_id = u.id
      WHERE d.status = 'pending'
      ORDER BY d.created_at DESC
    `);
    return res.status(200).json({ success: true, documents: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
};

module.exports = { submitDocument, reviewDocument, getPendingDocuments };
