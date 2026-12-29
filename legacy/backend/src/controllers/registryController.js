const pool = require('../config/db');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// ─── Multer Config ─────────────────────────────────────────────────────────────
const uploadDir = path.join(__dirname, '../../uploads/photos');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `offender_${Date.now()}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) cb(null, true);
  else cb(new Error('Only JPEG, PNG, WEBP images allowed'));
};

const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });

// ─── Audit Log Helper ─────────────────────────────────────────────────────────
const logAudit = async (user_id, action, table_name, record_id, ip_address) => {
  try { await pool.query(`INSERT INTO audit_logs (user_id, action, table_name, record_id, ip_address) VALUES ($1, $2, $3, $4, $5)`, [user_id, action, table_name, record_id, ip_address]); }
  catch (e) { console.error('Audit log failed:', e.message); }
};

// ─── Crime Records ────────────────────────────────────────────────────────────
const getCrimeRecords = async (req, res) => {
  try {
    const { crime_type, status, search, district } = req.query;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;

    let query = `
      SELECT cr.id as crime_id, cr.crime_type, cr.district, cr.latitude, cr.longitude, cr.date, 
             cr.description, cr.status, cr.created_at, cr.evidence_file_path,
             u.name as registered_by_name,
             COUNT(DISTINCT ocl.offender_id) as offender_count
      FROM crime_records cr
      LEFT JOIN users u ON cr.registered_by = u.id
      LEFT JOIN offender_crime_links ocl ON cr.id = ocl.crime_record_id
      LEFT JOIN offenders o ON ocl.offender_id = o.id
      WHERE cr.is_deleted = false
    `;
    const params = [];

    if (crime_type) { params.push(crime_type); query += ` AND cr.crime_type = $${params.length}`; }
    if (status) { params.push(status); query += ` AND cr.status = $${params.length}`; }
    if (district) { params.push(`%${district}%`); query += ` AND cr.district ILIKE $${params.length}`; }
    if (search) { params.push(`%${search}%`); query += ` AND (cr.district ILIKE $${params.length} OR cr.description ILIKE $${params.length} OR cr.crime_type ILIKE $${params.length} OR o.name ILIKE $${params.length})`; }

    query += ` GROUP BY cr.id, u.name ORDER BY cr.created_at DESC LIMIT $${params.length+1} OFFSET $${params.length+2}`;
    params.push(limit, offset);

    const result = await pool.query(query, params);
    const countResult = await pool.query(`SELECT COUNT(*) FROM crime_records WHERE is_deleted = false`);

    return res.status(200).json({ success: true, crimes: result.rows, total: parseInt(countResult.rows[0].count), page, limit });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const createCrimeRecord = async (req, res) => {
  try {
    const { crimeType, district, latitude, longitude, date, description, offenderIDs } = req.body;
    if (!crimeType || !district || !date) {
      return res.status(400).json({ success: false, message: 'crimeType, district, date are required' });
    }

    const registeredByID = req.user.id;
    const result = await pool.query(`
      INSERT INTO crime_records (registered_by, crime_type, district, latitude, longitude, date, description, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'open')
      RETURNING *
    `, [registeredByID, crimeType, district, latitude || null, longitude || null, date, description || null]);

    const crime = result.rows[0];

    if (offenderIDs && offenderIDs.length > 0) {
      for (const offenderID of offenderIDs) {
        await pool.query(`
          INSERT INTO offender_crime_links (offender_id, crime_record_id, role)
          VALUES ($1, $2, 'suspect') ON CONFLICT DO NOTHING
        `, [offenderID, crime.id]);
      }
    }

    await logAudit(registeredByID, 'CREATE_CRIME_RECORD', 'crime_records', crime.id, req.ip);

    return res.status(201).json({ success: true, crime });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const updateCrimeRecord = async (req, res) => {
  try {
    const { crimeID } = req.params;
    const { status, description } = req.body;
    const result = await pool.query(`
      UPDATE crime_records SET status = COALESCE($1, status), description = COALESCE($2, description), updated_at = NOW()
      WHERE id = $3 AND is_deleted = false RETURNING *
    `, [status, description, crimeID]);
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'Crime record not found' });
    
    await logAudit(req.user.id, 'UPDATE_CRIME_RECORD', 'crime_records', crimeID, req.ip);
    return res.status(200).json({ success: true, crime: result.rows[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const deleteCrimeRecord = async (req, res) => {
  try {
    const { crimeID } = req.params;
    await pool.query(`UPDATE crime_records SET is_deleted = true WHERE id = $1`, [crimeID]);
    await logAudit(req.user.id, 'DELETE_CRIME_RECORD', 'crime_records', crimeID, req.ip);
    return res.status(200).json({ success: true, message: 'Crime record archived' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const getRegistryStats = async (req, res) => {
  try {
    const [totalOffenders, activeOffenders, watchlist, recentCrimes, totalCrimes, crimeByType] = await Promise.all([
      pool.query(`SELECT COUNT(*) FROM offenders WHERE is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM offenders WHERE status = 'active' AND is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM offenders WHERE risk_score >= 70 AND is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM crime_records WHERE created_at >= NOW() - INTERVAL '30 days' AND is_deleted = false`),
      pool.query(`SELECT COUNT(*) FROM crime_records WHERE is_deleted = false`),
      pool.query(`SELECT crime_type, COUNT(*) as count FROM crime_records WHERE is_deleted = false GROUP BY crime_type ORDER BY count DESC LIMIT 5`)
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalOffenders: parseInt(totalOffenders.rows[0].count),
        activeOffenders: parseInt(activeOffenders.rows[0].count),
        watchlistCount: parseInt(watchlist.rows[0].count),
        recentCrimes: parseInt(recentCrimes.rows[0].count),
        totalCrimes: parseInt(totalCrimes.rows[0].count),
        crimeByType: crimeByType.rows
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Photo Upload ─────────────────────────────────────────────────────────────
const uploadPhoto = [
  upload.single('photo'),
  async (req, res) => {
    try {
      const { offenderID } = req.params;
      if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
      
      const photoPath = `/uploads/photos/${req.file.filename}`;
      await pool.query(`UPDATE offenders SET photo_path = $1, updated_at = NOW() WHERE id = $2`, [photoPath, offenderID]);
      await logAudit(req.user.id, 'UPLOAD_PHOTO', 'offenders', offenderID, req.ip);
      
      return res.status(200).json({ success: true, photoPath });
    } catch (error) {
      return res.status(500).json({ success: false, message: 'Upload failed', error: error.message });
    }
  }
];

// ─── CSV Export ───────────────────────────────────────────────────────────────
const exportCriminalsCSV = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT name, date_of_birth, cnic, gender, nationality, status, risk_score, created_at
      FROM offenders WHERE is_deleted = false ORDER BY created_at DESC
    `);
    
    if (result.rows.length === 0) return res.status(404).json({ success: false, message: 'No data to export' });

    const headers = ['Name', 'Date of Birth', 'CNIC (Masked)', 'Gender', 'Nationality', 'Status', 'Risk Score', 'Created At'];
    const rows = result.rows.map(r => [
      r.name, r.date_of_birth ? r.date_of_birth.toISOString().split('T')[0] : '',
      r.cnic ? 'XXXXX-XXXXX-' + String(r.cnic).slice(-1) : '',
      r.gender || '', r.nationality || '', r.status || '', r.risk_score || 0,
      r.created_at ? r.created_at.toISOString() : ''
    ].map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));

    const csv = [headers.join(','), ...rows].join('\n');
    
    res.header('Content-Type', 'text/csv');
    res.header('Content-Disposition', 'attachment; filename="criminal_registry.csv"');
    await logAudit(req.user.id, 'EXPORT_CSV', 'offenders', null, req.ip);
    return res.send(csv);
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── CSV Import ───────────────────────────────────────────────────────────────
const importCriminalsCSV = async (req, res) => {
  try {
    const { csvData } = req.body;
    if (!csvData) return res.status(400).json({ success: false, message: 'No CSV data provided' });

    const lines = csvData.split('\n').filter(l => l.trim() !== '');
    if (lines.length < 2) return res.status(400).json({ success: false, message: 'CSV must have header + data rows' });

    const header = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/\s/g, '_').replace(/[^a-z0-9_]/g, ''));
    let imported = 0;
    let errors = 0;

    for (let i = 1; i < lines.length; i++) {
      try {
        const values = lines[i].split(',').map(v => v.trim().replace(/^"|"$/g, ''));
        const row = {};
        header.forEach((h, idx) => { row[h] = values[idx] || null; });

        if (!row.name) { errors++; continue; }

        await pool.query(`
          INSERT INTO offenders (name, date_of_birth, cnic, gender, nationality, status, risk_score, registered_by)
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (cnic) DO UPDATE SET name = EXCLUDED.name, updated_at = NOW()
        `, [
          row.name, row.date_of_birth || null, row.cnic || null, row.gender || null,
          row.nationality || null, row.status || 'active', parseInt(row.risk_score) || 0, req.user.id
        ]);
        imported++;
      } catch { errors++; }
    }

    await logAudit(req.user.id, 'IMPORT_CSV', 'offenders', null, req.ip);
    return res.status(200).json({ success: true, imported, errors, message: `${imported} records imported, ${errors} failed` });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

// ─── Crime Record History ─────────────────────────────────────────────────────
const getCrimeDetail = async (req, res) => {
  try {
    const { crimeID } = req.params;
    const crime = await pool.query(`SELECT cr.*, u.name as registered_by_name FROM crime_records cr LEFT JOIN users u ON cr.registered_by = u.id WHERE cr.id = $1 AND cr.is_deleted = false`, [crimeID]);
    if (crime.rows.length === 0) return res.status(404).json({ success: false, message: 'Crime not found' });

    const offenders = await pool.query(`
      SELECT o.id, o.name, ocl.role FROM offenders o 
      JOIN offender_crime_links ocl ON o.id = ocl.offender_id
      WHERE ocl.crime_record_id = $1
    `, [crimeID]);

    await logAudit(req.user.id, 'VIEW_CRIME_RECORD', 'crime_records', crimeID, req.ip);
    return res.status(200).json({ success: true, crime: crime.rows[0], offenders: offenders.rows });
  } catch(error) {
    return res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

module.exports = { 
  getCrimeRecords, createCrimeRecord, updateCrimeRecord, deleteCrimeRecord, getRegistryStats,
  uploadPhoto, exportCriminalsCSV, importCriminalsCSV, getCrimeDetail
};
