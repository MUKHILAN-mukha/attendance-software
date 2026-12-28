const { getDb } = require('../../db/database');

function assertOrgId(orgId) {
  if (!orgId) throw new Error('orgId is required for leaveRepository operations');
}

const leaveRepository = {
  findAll(orgId, { status = '', employeeId = null } = {}) {
    assertOrgId(orgId);
    const db = getDb();
    const conditions = ['l.org_id = ?'];
    const params = [orgId];

    if (status === 'pending' || status === 'approved' || status === 'rejected') {
      conditions.push('l.status = ?');
      params.push(status);
    }

    if (employeeId) {
      conditions.push('l.employee_id = ?');
      params.push(Number(employeeId));
    }

    return db.prepare(`
      SELECT l.*,
             e.employee_code,
             e.full_name,
             d.name AS department_name
      FROM leaves l
      INNER JOIN employees e ON e.id = l.employee_id AND e.org_id = l.org_id
      LEFT JOIN departments d ON d.id = e.department_id AND d.org_id = e.org_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY
        CASE l.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
        l.created_at DESC
    `).all(...params);
  },

  findById(orgId, id) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT l.*,
             e.employee_code,
             e.full_name,
             d.name AS department_name
      FROM leaves l
      INNER JOIN employees e ON e.id = l.employee_id AND e.org_id = l.org_id
      LEFT JOIN departments d ON d.id = e.department_id AND d.org_id = e.org_id
      WHERE l.id = ? AND l.org_id = ?
    `).get(id, orgId);
  },

  create(orgId, { employee_id, leave_type, start_date, end_date, days, reason = '', status = 'pending' }) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare(`
      INSERT INTO leaves (org_id, employee_id, leave_type, start_date, end_date, days, reason, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(orgId, employee_id, leave_type, start_date, end_date, days, reason, status);
    return this.findById(orgId, Number(result.lastInsertRowid));
  },

  updateStatus(orgId, id, status) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare(`
      UPDATE leaves
      SET status = ?,
          updated_at = datetime('now', 'localtime')
      WHERE id = ? AND org_id = ?
    `).run(status, id, orgId);
    if (result.changes === 0) return null;
    return this.findById(orgId, id);
  },

  delete(orgId, id) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare('DELETE FROM leaves WHERE id = ? AND org_id = ?').run(id, orgId);
    return result.changes > 0;
  },

  countPending(orgId) {
    assertOrgId(orgId);
    const db = getDb();
    const row = db.prepare(`SELECT COUNT(*) AS count FROM leaves WHERE org_id = ? AND status = 'pending'`).get(orgId);
    return row ? row.count : 0;
  }
};

module.exports = leaveRepository;
