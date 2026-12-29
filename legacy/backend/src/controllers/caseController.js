const pool = require('../config/db');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

// ─── Multer Config for Evidence ───────────────────────────────────────────────
const evidenceDir = path.join(__dirname, '../../uploads/evidence');
if (!fs.existsSync(evidenceDir)) fs.mkdirSync(evidenceDir, { recursive: true });

const evidenceStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, evidenceDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `evidence_${Date.now()}${ext}`);
  }
});

const evidenceUpload = multer({ storage: evidenceStorage, limits: { fileSize: 20 * 1024 * 1024 } });

// ─── Audit Log ────────────────────────────────────────────────────────────────
const logAudit = async (user_id, action, table_name, record_id, ip_address) => {
  try { await pool.query(`INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address) VALUES ($1, $2, $3, $4, $5)`, [user_id, action, table_name, record_id, ip_address]); }
  catch (e) { console.error('Audit log failed:', e.message); }
};

// ─── Generate Case ID ─────────────────────────────────────────────────────────
const generateCaseID = async (district) => {
  const prefix = district ? district.substring(0, 3).toUpperCase() : 'SEN';
  const year = new Date().getFullYear();
  const countResult = await pool.query(`SELECT COUNT(*) FROM cases`);
  const seq = String(parseInt(countResult.rows[0].count) + 1).padStart(4, '0');
  return `${prefix}-${year}-${seq}`;
};

// ─── Get Cases ────────────────────────────────────────────────────────────────
const getCases = async (req, res) => {
  try {
    const { status, priority, search } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    let query = `
      SELECT c.id as case_id, c.case_number, c.title, c.status, c.priority, c.opened_at, c.closed_at,
             c.description, c.fir_number,
             u.name as assigned_officer_name,
             cr.crime_type, cr.district as crime_district
      FROM cases c
      LEFT JOIN users u ON c.assigned_officer_id = u.id
      LEFT JOIN crime_records cr ON c.crime_record_id = cr.id
      WHERE c.is_deleted = false
    `;
    const params = [];

    // Officers see only their own cases
    if (req.user.role === 'officer') {
      params.push(req.user.id);
      query += ` AND c.assigned_officer_id = $${params.length}`;
    }
    if (status) { params.push(status); query += ` AND c.status = $${params.length}`; }
    if (priority) { params.push(priority); query += ` AND c.priority = $${params.length}`; }
    if (search) { params.push(`%${search}%`); query += ` AND (c.title ILIKE $${params.length} OR c.case_number ILIKE $${params.length})`; }

    query += ` ORDER BY c.opened_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);
    const countResult = await pool.query(`SELECT COUNT(*) FROM cases WHERE is_deleted = false`);

    return res.status(200).json({ success: true, cases: result.rows, total: parseInt(countResult.rows[0].count), page, limit });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Create Case (FIR) ────────────────────────────────────────────────────────
const createCase = async (req, res) => {
  try {
    const { title, crimeRecordID, assignedOfficerID, priority, description, district, complainantName, complainantPhone, firNumber } = req.body;
    if (!title) return res.status(400).json({ success: false, message: 'Case title is required' });

    const generatedCaseNumber = await generateCaseID(district);

    const result = await pool.query(`
      INSERT INTO cases 
        (case_number, title, crime_record_id, assigned_officer_id, priority, description, status, 
         complainant_name, complainant_phone, fir_number, created_by, opened_at)
      VALUES ($1, $2, $3, $4, $5, $6, 'open', $7, $8, $9, $10, NOW())
      RETURNING *
    `, [generatedCaseNumber, title, crimeRecordID || null, assignedOfficerID || req.user.id, 
        priority || 'medium', description || null, complainantName || null, complainantPhone || null,
        firNumber || null, req.user.id]);

    const newCase = result.rows[0];

    // Add initial timeline event
    await pool.query(`
      INSERT INTO case_timeline (case_id, event_type, description, created_by)
      VALUES ($1, 'case_opened', 'Case opened and assigned for investigation', $2)
    `, [newCase.id, req.user.id]).catch(() => {});

    await logAudit(req.user.id, 'CREATE_CASE', 'cases', newCase.id, req.ip);

    return res.status(201).json({ success: true, case: newCase });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Get Case Detail ──────────────────────────────────────────────────────────
const getCaseDetail = async (req, res) => {
  try {
    const { caseID } = req.params;

    const caseResult = await pool.query(`
      SELECT c.*, u.name as officer_name, cr.crime_type, cr.district as crime_district, cr.description as crime_desc
      FROM cases c
      LEFT JOIN users u ON c.assigned_officer_id = u.id
      LEFT JOIN crime_records cr ON c.crime_record_id = cr.id
      WHERE c.id = $1 AND c.is_deleted = false
    `, [caseID]);

    if (caseResult.rows.length === 0) return res.status(404).json({ success: false, message: 'Case not found' });

    const [evidence, tasks, milestones, timeline, witnesses] = await Promise.all([
      pool.query(`SELECT * FROM case_evidence WHERE case_id = $1 ORDER BY uploaded_at DESC`, [caseID]).catch(() => ({ rows: [] })),
      pool.query(`SELECT ct.*, u.name as assigned_to_name FROM case_tasks ct LEFT JOIN users u ON ct.assigned_to = u.id WHERE ct.case_id = $1 ORDER BY ct.created_at DESC`, [caseID]).catch(() => ({ rows: [] })),
      pool.query(`SELECT * FROM case_milestones WHERE case_id = $1 ORDER BY target_date ASC`, [caseID]).catch(() => ({ rows: [] })),
      pool.query(`SELECT ct.*, u.name as created_by_name FROM case_timeline ct LEFT JOIN users u ON ct.created_by = u.id WHERE ct.case_id = $1 ORDER BY ct.event_date DESC`, [caseID]).catch(() => ({ rows: [] })),
      pool.query(`SELECT * FROM case_witnesses WHERE case_id = $1`, [caseID]).catch(() => ({ rows: [] }))
    ]);

    await logAudit(req.user.id, 'VIEW_CASE', 'cases', caseID, req.ip);

    return res.status(200).json({ 
      success: true,
      case: caseResult.rows[0], evidence: evidence.rows,
      tasks: tasks.rows, milestones: milestones.rows,
      timeline: timeline.rows, witnesses: witnesses.rows
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Update Case Status ───────────────────────────────────────────────────────
const updateCaseStatus = async (req, res) => {
  try {
    const { caseID } = req.params;
    const { status } = req.body;
    const validStatuses = ['open', 'active', 'under_review', 'closed', 'archived'];
    if (!validStatuses.includes(status)) return res.status(400).json({ success: false, message: 'Invalid status' });

    const closedAt = status === 'closed' || status === 'archived' ? 'NOW()' : 'NULL';
    await pool.query(`UPDATE cases SET status = $1, closed_at = ${closedAt}, updated_at = NOW() WHERE id = $2`, [status, caseID]);

    await pool.query(`INSERT INTO case_timeline (case_id, event_type, description, created_by) VALUES ($1, $2, $3, $4)`,
      [caseID, 'status_change', `Case status updated to ${status}`, req.user.id]).catch(() => {});

    await logAudit(req.user.id, `UPDATE_CASE_STATUS_${status.toUpperCase()}`, 'cases', caseID, req.ip);

    return res.status(200).json({ success: true, message: `Case status updated to ${status}` });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Upload Evidence ──────────────────────────────────────────────────────────
const uploadEvidence = [
  evidenceUpload.single('evidence'),
  async (req, res) => {
    try {
      const { caseID } = req.params;
      const { description, evidence_type } = req.body;
      if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });

      const fileBuffer = fs.readFileSync(req.file.path);
      const hashSum = crypto.createHash('sha256');
      hashSum.update(fileBuffer);
      const fileHash = hashSum.digest('hex');

      const filePath = `/uploads/evidence/${req.file.filename}`;
      const result = await pool.query(`
        INSERT INTO case_evidence (case_id, file_path, file_name, file_type, evidence_type, description, uploaded_by, file_hash)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *
      `, [caseID, filePath, req.file.originalname, req.file.mimetype, evidence_type || 'document', description || null, req.user.id, fileHash]);

      await pool.query(`INSERT INTO case_timeline (case_id, event_type, description, created_by) VALUES ($1, $2, $3, $4)`,
        [caseID, 'evidence_added', `Evidence uploaded: ${req.file.originalname}`, req.user.id]).catch(() => {});

      await logAudit(req.user.id, 'EVIDENCE_UPLOADED', 'case_evidence', result.rows[0].id, req.ip);

      return res.status(201).json({ success: true, evidence: result.rows[0] });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Upload failed', error: error.message });
    }
  }
];

// ─── Download Evidence ────────────────────────────────────────────────────────
const downloadEvidence = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM case_evidence WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Evidence not found' });
    
    const evidence = result.rows[0];
    const absolutePath = path.join(__dirname, '../../', evidence.file_path);

    await logAudit(req.user.id, 'EVIDENCE_DOWNLOADED', 'case_evidence', id, req.ip);
    
    res.download(absolutePath, evidence.file_name);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Verify Evidence Integrity ───────────────────────────────────────────────
const verifyEvidenceIntegrity = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM case_evidence WHERE id = $1', [id]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Evidence not found' });

    const evidence = result.rows[0];
    const absolutePath = path.join(__dirname, '../../', evidence.file_path);

    if (!fs.existsSync(absolutePath)) {
      return res.status(404).json({ success: false, message: 'File missing from server storage' });
    }

    const fileBuffer = fs.readFileSync(absolutePath);
    const hashSum = crypto.createHash('sha256');
    hashSum.update(fileBuffer);
    const currentHash = hashSum.digest('hex');

    const isIntact = currentHash === evidence.file_hash;
    
    await logAudit(req.user.id, 'EVIDENCE_VERIFIED', 'case_evidence', id, req.ip);

    return res.status(200).json({
      success: true,
      isIntact,
      storedHash: evidence.file_hash,
      currentHash
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Get Evidence Custody Log ───────────────────────────────────────────────
const getEvidenceCustodyLog = async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT al.*, u.name as user_name 
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE al.table_name = 'case_evidence' AND al.record_id = $1
      ORDER BY al.timestamp ASC
    `, [id]);
    
    return res.status(200).json({ success: true, custodyLog: result.rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Add Task ─────────────────────────────────────────────────────────────────
const addTask = async (req, res) => {
  try {
    const { caseID } = req.params;
    const { title, description, assignedTo, dueDate, priority } = req.body;
    if (!title) return res.status(400).json({ success: false, message: 'Task title is required' });

    const result = await pool.query(`
      INSERT INTO case_tasks (case_id, title, description, assigned_to, due_date, priority, status)
      VALUES ($1, $2, $3, $4, $5, $6, 'pending') RETURNING *
    `, [caseID, title, description || null, assignedTo || null, dueDate || null, priority || 'medium']);

    await logAudit(req.user.id, 'ADD_TASK', 'case_tasks', result.rows[0].id, req.ip);
    return res.status(201).json({ success: true, task: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Update Task ──────────────────────────────────────────────────────────────
const updateTask = async (req, res) => {
  try {
    const { taskID } = req.params;
    const { status, title, description } = req.body;
    const result = await pool.query(`
      UPDATE case_tasks SET status = COALESCE($1, status), title = COALESCE($2, title), description = COALESCE($3, description), updated_at = NOW()
      WHERE id = $4 RETURNING *
    `, [status, title, description, taskID]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Task not found' });
    return res.status(200).json({ success: true, task: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Add Milestone ────────────────────────────────────────────────────────────
const addMilestone = async (req, res) => {
  try {
    const { caseID } = req.params;
    const { title, description, targetDate } = req.body;
    if (!title) return res.status(400).json({ success: false, message: 'Milestone title is required' });

    const result = await pool.query(`
      INSERT INTO case_milestones (case_id, title, description, target_date, status)
      VALUES ($1, $2, $3, $4, 'pending') RETURNING *
    `, [caseID, title, description || null, targetDate || null]);

    return res.status(201).json({ success: true, milestone: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Add Witness ──────────────────────────────────────────────────────────────
const addWitness = async (req, res) => {
  try {
    const { caseID } = req.params;
    const { name, phone, statement, address } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'Witness name is required' });

    const result = await pool.query(`
      INSERT INTO case_witnesses (case_id, name, phone, statement, address)
      VALUES ($1, $2, $3, $4, $5) RETURNING *
    `, [caseID, name, phone || null, statement || null, address || null]);

    await logAudit(req.user.id, 'ADD_WITNESS', 'case_witnesses', result.rows[0].id, req.ip);
    return res.status(201).json({ success: true, witness: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Transfer Case ────────────────────────────────────────────────────────────
const transferCase = async (req, res) => {
  try {
    const { caseID } = req.params;
    const { newOfficerID, reason } = req.body;
    if (!newOfficerID) return res.status(400).json({ success: false, message: 'New officer ID is required' });

    await pool.query(`UPDATE cases SET assigned_officer_id = $1, updated_at = NOW() WHERE id = $2`, [newOfficerID, caseID]);

    await pool.query(`INSERT INTO case_timeline (case_id, event_type, description, created_by) VALUES ($1, $2, $3, $4)`,
      [caseID, 'case_transferred', reason || 'Case transferred to new officer', req.user.id]).catch(() => {});

    await logAudit(req.user.id, 'TRANSFER_CASE', 'cases', caseID, req.ip);
    return res.status(200).json({ success: true, message: 'Case transferred' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Soft Delete Case ─────────────────────────────────────────────────────────
const deleteCase = async (req, res) => {
  try {
    const { caseID } = req.params;
    await pool.query(`UPDATE cases SET is_deleted = true, updated_at = NOW() WHERE id = $1`, [caseID]);
    await logAudit(req.user.id, 'DELETE_CASE', 'cases', caseID, req.ip);
    return res.status(200).json({ success: true, message: 'Case archived' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Generate Case Summary Report ─────────────────────────────────────────────
const generateCaseReport = async (req, res) => {
  try {
    const { caseID } = req.params;
    
    // Fetch case data
    const caseResult = await pool.query(`
      SELECT c.*, u.name as officer_name, cr.crime_type, cr.district as crime_district 
      FROM cases c
      LEFT JOIN users u ON c.assigned_officer_id = u.id
      LEFT JOIN crime_records cr ON c.crime_record_id = cr.id
      WHERE c.id = $1 AND c.is_deleted = false
    `, [caseID]);
    
    if (caseResult.rows.length === 0) return res.status(404).json({ success: false, message: 'Case not found' });
    const caseData = caseResult.rows[0];

    // Fetch related items
    const tasks = await pool.query(`SELECT title, status, priority, due_date FROM case_tasks WHERE case_id = $1 ORDER BY created_at ASC`, [caseID]);
    const milestones = await pool.query(`SELECT title, description, target_date, status FROM case_milestones WHERE case_id = $1 ORDER BY created_at ASC`, [caseID]);
    const witnesses = await pool.query(`SELECT name, phone, statement FROM case_witnesses WHERE case_id = $1 ORDER BY created_at ASC`, [caseID]);
    
    // Build Markdown/Text Report
    const reportLines = [
      `==================================================`,
      `       INVESTIGATION SUMMARY REPORT`,
      `==================================================`,
      ``,
      `[ CASE DETAILS ]`,
      `Case Number : ${caseData.case_number}`,
      `Title       : ${caseData.title}`,
      `Status      : ${caseData.status?.toUpperCase()}`,
      `Priority    : ${caseData.priority?.toUpperCase()}`,
      `Opened At   : ${new Date(caseData.opened_at).toLocaleString()}`,
      `Officer     : ${caseData.officer_name || 'Unassigned'}`,
      `Crime Type  : ${caseData.crime_type || 'N/A'}`,
      `District    : ${caseData.crime_district || 'N/A'}`,
      ``,
      `[ DESCRIPTION / STATEMENT ]`,
      `${caseData.description || 'No description provided.'}`,
      ``,
      `--------------------------------------------------`,
      `[ TASKS (${tasks.rows.length}) ]`,
      ...tasks.rows.map(t => `- [${t.status === 'completed' ? 'x' : ' '}] ${t.title} (Priority: ${t.priority})`),
      ``,
      `--------------------------------------------------`,
      `[ MILESTONES (${milestones.rows.length}) ]`,
      ...milestones.rows.map(m => `- [${m.status === 'completed' ? 'x' : ' '}] ${m.title}: ${m.description}`),
      ``,
      `--------------------------------------------------`,
      `[ WITNESS STATEMENTS (${witnesses.rows.length}) ]`,
      ...witnesses.rows.map(w => `- Name: ${w.name} (Phone: ${w.phone})\n  Statement: ${w.statement}\n`),
      ``,
      `==================================================`,
      `Report Generated: ${new Date().toLocaleString()}`,
      `System: Sentinel Prime Intelligence Platform`,
      `==================================================`
    ];

    const reportText = reportLines.join('\n');
    
    await logAudit(req.user.id, 'GENERATE_REPORT', 'cases', caseID, req.ip);

    res.header('Content-Type', 'text/plain');
    res.header('Content-Disposition', `attachment; filename="Case_Report_${caseData.case_number}.txt"`);
    return res.send(reportText);

  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

module.exports = { 
  getCases, createCase, getCaseDetail, updateCaseStatus, deleteCase,
  uploadEvidence, downloadEvidence, verifyEvidenceIntegrity, getEvidenceCustodyLog,
  addTask, updateTask, addMilestone, addWitness, transferCase, generateCaseReport
};
