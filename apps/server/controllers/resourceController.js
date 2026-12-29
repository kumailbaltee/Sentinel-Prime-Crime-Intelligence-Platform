/**
 * Module 9 — Equipment and vehicle allocation monitoring.
 *
 * A central inventory whose availability is enforced in the database: a
 * resource that is allocated, under maintenance or unavailable can never be
 * handed out a second time. Every allocation and return is appended to a
 * history ledger, so accountability survives every status change.
 */
const db = require('../config/db');
const { logAudit } = require('../utils/auditLogger');
const { emitToRole } = require('../utils/socketManager');

const RESOURCE_TYPES = ['equipment', 'vehicle'];
const CONDITION_GRADES = ['good', 'fair', 'poor', 'maintenance'];
const RESOURCE_STATUSES = ['available', 'allocated', 'under_maintenance', 'unavailable'];
/** Statuses that may be set when a resource is not in anyone's hands. */
const SETTABLE_STATUSES = ['available', 'under_maintenance', 'unavailable'];

/** yyyy-mm-dd check. */
const isDate = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v));

/** Notify resource managers that inventory changed (ids only). */
const emitResourceEvent = (type, resourceId) => {
    emitToRole('Commander', 'resource_event', { type, resource_id: resourceId });
};

// ─── 1. Inventory list ─────────────────────────────────────────────────────

exports.listResources = async (req, res) => {
    try {
        const { type, status, condition, q } = req.query;

        const where = ['1=1'];
        const params = [];
        const push = (v) => { params.push(v); return params.length; };

        if (type && type !== 'All') where.push(`r.resource_type = $${push(type)}`);
        if (status && status !== 'All') where.push(`r.status = $${push(status)}`);
        if (condition && condition !== 'All') where.push(`r.condition_grade = $${push(condition)}`);
        if (q) {
            const p = push(`%${q}%`);
            where.push(`(r.name ILIKE $${p} OR r.resource_code ILIKE $${p} OR r.serial_number ILIKE $${p} OR r.category ILIKE $${p})`);
        }

        const rows = (await db.query(
            `SELECT r.*, h.name AS holder_name, h.badge_number AS holder_badge,
                    ra.allocated_at AS allocation_date, ra.expected_return_date,
                    m.mission_code AS allocation_mission_code, m.title AS allocation_mission_title
             FROM resources r
             LEFT JOIN users h ON r.current_holder_id = h.id
             LEFT JOIN LATERAL (
                 SELECT ra.* FROM resource_allocations ra
                 WHERE ra.resource_id = r.id AND ra.status = 'active'
                 ORDER BY ra.allocated_at DESC LIMIT 1
             ) ra ON TRUE
             LEFT JOIN operations_missions m ON ra.mission_id = m.id
             WHERE ${where.join(' AND ')}
             ORDER BY r.resource_type, r.name ASC`,
            params
        )).rows;

        // Counts for the filter pills — computed, never guessed.
        const counts = (await db.query(
            `SELECT status, COUNT(*)::int AS c FROM resources GROUP BY status`
        )).rows;
        const byStatus = {};
        counts.forEach(c => { byStatus[c.status] = c.c; });

        res.json({ data: rows, total: rows.length, counts: byStatus });
    } catch (err) {
        console.error('listResources:', err);
        res.status(500).json({ error: 'Failed to fetch resources' });
    }
};

// ─── 2. Add a resource ─────────────────────────────────────────────────────

exports.createResource = async (req, res) => {
    const client = await db.connect();
    try {
        const { resource_type, name, category, serial_number, make_model,
                condition_grade, status, assigned_unit, purchase_date, notes } = req.body;

        if (!resource_type || !RESOURCE_TYPES.includes(resource_type)) {
            return res.status(400).json({ error: `resource_type must be one of: ${RESOURCE_TYPES.join(', ')}` });
        }
        if (!name || !String(name).trim()) return res.status(400).json({ error: 'A resource name is required' });
        if (condition_grade && !CONDITION_GRADES.includes(condition_grade)) {
            return res.status(400).json({ error: `condition_grade must be one of: ${CONDITION_GRADES.join(', ')}` });
        }
        if (status && !SETTABLE_STATUSES.includes(status)) {
            return res.status(400).json({ error: `status must be one of: ${SETTABLE_STATUSES.join(', ')} — a resource becomes allocated through the allocation step` });
        }
        if (purchase_date && !isDate(purchase_date)) {
            return res.status(400).json({ error: 'purchase_date must be a yyyy-mm-dd date' });
        }

        await client.query('BEGIN');
        // One inventory number per resource; the advisory lock keeps two
        // simultaneous additions from drawing the same number.
        await client.query("SELECT pg_advisory_xact_lock(hashtext('resource_code'))");
        const prefix = resource_type === 'vehicle' ? 'VH' : 'EQ';
        const year = new Date().getFullYear();
        const codePrefix = `${prefix}-${year}-`;
        const last = (await client.query(
            `SELECT COALESCE(MAX(SUBSTR(resource_code, $2::int)::int), 0) AS c
               FROM resources
              WHERE resource_code LIKE $1 || '%'
                AND SUBSTR(resource_code, $2::int) ~ '^[0-9]+$'`,
            [codePrefix, codePrefix.length + 1]
        )).rows[0].c;
        const resourceCode = `${codePrefix}${String(last + 1).padStart(4, '0')}`;

        const inserted = (await client.query(
            `INSERT INTO resources
                (resource_code, resource_type, name, category, serial_number, make_model,
                 condition_grade, status, assigned_unit, purchase_date, notes, created_by)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING *`,
            [
                resourceCode, resource_type, String(name).trim(), category || null,
                serial_number || null, make_model || null, condition_grade || 'good',
                status || 'available', assigned_unit || null, purchase_date || null,
                notes || null, req.user.id
            ]
        )).rows[0];

        await client.query('COMMIT');

        await logAudit(req.user.id, 'CREATE', 'resources', inserted.id,
            { resource_code: resourceCode, name }, req.ip);
        emitResourceEvent('RESOURCE_ADDED', inserted.id);

        res.status(201).json(inserted);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('createResource:', err);
        res.status(500).json({ error: 'Failed to add the resource' });
    } finally {
        client.release();
    }
};

// ─── 3. Update a resource ──────────────────────────────────────────────────

exports.updateResource = async (req, res) => {
    try {
        const { id } = req.params;

        const current = (await db.query('SELECT * FROM resources WHERE id = $1', [id])).rows;
        if (!current.length) return res.status(404).json({ error: 'Resource not found' });
        const resource = current[0];

        if (req.body.condition_grade && !CONDITION_GRADES.includes(req.body.condition_grade)) {
            return res.status(400).json({ error: `condition_grade must be one of: ${CONDITION_GRADES.join(', ')}` });
        }
        if (req.body.status !== undefined) {
            if (!RESOURCE_STATUSES.includes(req.body.status)) {
                return res.status(400).json({ error: `status must be one of: ${RESOURCE_STATUSES.join(', ')}` });
            }
            // An issued resource is returned through the return step, which
            // closes the allocation ledger entry first.
            if (req.body.status !== 'allocated' && resource.status === 'allocated') {
                return res.status(400).json({ error: 'This resource is allocated — record its return before changing the status' });
            }
            if (req.body.status === 'allocated') {
                return res.status(400).json({ error: 'A resource becomes allocated through the allocation step' });
            }
        }

        const allowed = ['name', 'category', 'serial_number', 'make_model',
                         'condition_grade', 'status', 'assigned_unit', 'purchase_date', 'notes'];
        const sets = [];
        const params = [];
        for (const key of allowed) {
            if (req.body[key] !== undefined) {
                params.push(req.body[key] === '' ? null : req.body[key]);
                sets.push(`${key} = $${params.length}`);
            }
        }
        if (!sets.length) return res.json(resource);

        params.push(id);
        const updated = (await db.query(
            `UPDATE resources SET ${sets.join(', ')} WHERE id = $${params.length} RETURNING *`,
            params
        )).rows[0];

        await logAudit(req.user.id, 'UPDATE', 'resources', id,
            { fields: Object.keys(req.body).filter(k => allowed.includes(k)),
              condition_change: req.body.condition_grade && req.body.condition_grade !== resource.condition_grade
                  ? { from: resource.condition_grade, to: req.body.condition_grade } : undefined },
            req.ip);
        emitResourceEvent('RESOURCE_UPDATED', updated.id);

        res.json(updated);
    } catch (err) {
        console.error('updateResource:', err);
        res.status(500).json({ error: 'Failed to update the resource' });
    }
};

// ─── 4. Allocate an available resource ─────────────────────────────────────

exports.allocateResource = async (req, res) => {
    const client = await db.connect();
    try {
        const { id } = req.params;
        const { officer_id, mission_id, expected_return_date, notes } = req.body;

        if (!officer_id) return res.status(400).json({ error: 'officer_id is required' });
        if (expected_return_date && !isDate(expected_return_date)) {
            return res.status(400).json({ error: 'expected_return_date must be a yyyy-mm-dd date' });
        }

        const officer = (await db.query(
            'SELECT id, name FROM users WHERE id = $1 AND is_active = TRUE AND approval_status = \'approved\'',
            [officer_id]
        )).rows;
        if (!officer.length) return res.status(400).json({ error: 'officer_id must reference an active, approved account' });

        if (mission_id) {
            const mission = (await db.query('SELECT id FROM operations_missions WHERE id = $1', [mission_id])).rows;
            if (!mission.length) return res.status(400).json({ error: 'mission_id must reference an existing mission' });
        }

        await client.query('BEGIN');
        // Lock the resource row: two allocation requests for the same item
        // are serialised, so it can never be double-booked.
        const resource = (await client.query(
            'SELECT * FROM resources WHERE id = $1 FOR UPDATE', [id]
        )).rows;
        if (!resource.length) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Resource not found' });
        }
        if (resource[0].status !== 'available') {
            await client.query('ROLLBACK');
            return res.status(409).json({
                error: `This resource is ${resource[0].status.replace('_', ' ')} and cannot be allocated`,
                status: resource[0].status
            });
        }

        // Belt and braces: an open ledger entry is a hard stop.
        const open = (await client.query(
            "SELECT id FROM resource_allocations WHERE resource_id = $1 AND status = 'active' LIMIT 1",
            [id]
        )).rows;
        if (open.length) {
            await client.query('ROLLBACK');
            return res.status(409).json({ error: 'This resource already has an active allocation' });
        }

        const allocation = (await client.query(
            `INSERT INTO resource_allocations
                (resource_id, allocated_to_officer_id, mission_id, allocated_by, expected_return_date, status, notes)
             VALUES ($1,$2,$3,$4,$5,'active',$6) RETURNING *`,
            [id, officer_id, mission_id || null, req.user.id, expected_return_date || null, notes || null]
        )).rows[0];

        const updated = (await client.query(
            `UPDATE resources SET status = 'allocated', current_holder_id = $1 WHERE id = $2 RETURNING *`,
            [officer_id, id]
        )).rows[0];

        await client.query('COMMIT');

        await logAudit(req.user.id, 'ALLOCATE', 'resource_allocations', allocation.id,
            { resource_id: id, officer_id, mission_id: mission_id || null }, req.ip);
        emitResourceEvent('RESOURCE_ALLOCATED', id);

        res.status(201).json({ resource: updated, allocation });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('allocateResource:', err);
        res.status(500).json({ error: 'Failed to allocate the resource' });
    } finally {
        client.release();
    }
};

// ─── 5. Record a return ────────────────────────────────────────────────────

exports.returnResource = async (req, res) => {
    const client = await db.connect();
    try {
        const { id } = req.params;
        const { return_condition, notes } = req.body;

        if (return_condition && !CONDITION_GRADES.includes(return_condition)) {
            return res.status(400).json({ error: `return_condition must be one of: ${CONDITION_GRADES.join(', ')}` });
        }

        await client.query('BEGIN');
        const resource = (await client.query(
            'SELECT * FROM resources WHERE id = $1 FOR UPDATE', [id]
        )).rows;
        if (!resource.length) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'Resource not found' });
        }

        const allocation = (await client.query(
            `UPDATE resource_allocations
             SET status = 'returned', returned_at = NOW(), returned_by = $1, return_condition = $2, notes = COALESCE($3, notes)
             WHERE resource_id = $4 AND status = 'active'
             RETURNING *`,
            [req.user.id, return_condition || null, notes || null, id]
        )).rows;
        if (!allocation.length) {
            await client.query('ROLLBACK');
            return res.status(404).json({ error: 'No active allocation exists for this resource' });
        }

        // The item returns to the pool unless it came back damaged — poor or
        // maintenance condition routes it to maintenance instead.
        const grade = return_condition || resource[0].condition_grade;
        const nextStatus = ['poor', 'maintenance'].includes(grade) ? 'under_maintenance' : 'available';

        const updated = (await client.query(
            `UPDATE resources SET status = $1, condition_grade = $2, current_holder_id = NULL
             WHERE id = $3 RETURNING *`,
            [nextStatus, grade, id]
        )).rows[0];

        await client.query('COMMIT');

        await logAudit(req.user.id, 'RETURN', 'resource_allocations', allocation[0].id,
            { resource_id: id, return_condition: grade, next_status: nextStatus }, req.ip);
        emitResourceEvent('RESOURCE_RETURNED', id);

        res.json({ resource: updated, allocation: allocation[0] });
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        console.error('returnResource:', err);
        res.status(500).json({ error: 'Failed to record the return' });
    } finally {
        client.release();
    }
};

// ─── 6. Allocation history ─────────────────────────────────────────────────

exports.getAllocationHistory = async (req, res) => {
    try {
        const { resource_id } = req.query;
        const { id } = req.params;

        const resourceId = id || resource_id;
        const params = [];
        let where = '1=1';
        if (resourceId) {
            params.push(resourceId);
            where = `ra.resource_id = $${params.length}`;
        }

        const rows = (await db.query(
            `SELECT ra.*, r.name AS resource_name, r.resource_code, r.resource_type,
                    off.name AS allocated_to_name, off.badge_number AS allocated_to_badge,
                    by.name AS allocated_by_name, ret.name AS returned_by_name,
                    m.mission_code, m.title AS mission_title
             FROM resource_allocations ra
             JOIN resources r ON ra.resource_id = r.id
             LEFT JOIN users off ON ra.allocated_to_officer_id = off.id
             LEFT JOIN users by ON ra.allocated_by = by.id
             LEFT JOIN users ret ON ra.returned_by = ret.id
             LEFT JOIN operations_missions m ON ra.mission_id = m.id
             WHERE ${where}
             ORDER BY ra.allocated_at DESC
             LIMIT 200`,
            params
        )).rows;

        res.json({ data: rows, total: rows.length });
    } catch (err) {
        console.error('getAllocationHistory:', err);
        res.status(500).json({ error: 'Failed to fetch the allocation history' });
    }
};

// ─── 7. Reference data for the UI ──────────────────────────────────────────

exports.getResourceOptions = async (req, res) => {
    try {
        res.json({
            resource_types: RESOURCE_TYPES,
            condition_grades: CONDITION_GRADES,
            resource_statuses: RESOURCE_STATUSES
        });
    } catch (err) {
        console.error('getResourceOptions:', err);
        res.status(500).json({ error: 'Failed to fetch resource options' });
    }
};
