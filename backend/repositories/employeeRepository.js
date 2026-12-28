const { getDb } = require('../../db/database');

function assertOrgId(orgId) {
  if (!orgId) throw new Error('orgId is required for employeeRepository operations');
}

const employeeRepository = {
  findAll(orgId, { search = '', departmentId = null, status = '' } = {}) {
    assertOrgId(orgId);
    const db = getDb();
    const conditions = ['e.org_id = ?'];
    const params = [orgId];

    if (search) {
      conditions.push('(e.full_name LIKE ? OR e.employee_code LIKE ? OR e.email LIKE ? OR e.designation LIKE ?)');
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    if (departmentId) {
      conditions.push('e.department_id = ?');
      params.push(Number(departmentId));
    }

    if (status === 'active' || status === 'inactive') {
      conditions.push('e.status = ?');
      params.push(status);
    }

    return db.prepare(`
      SELECT e.*,
             d.name AS department_name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id AND d.org_id = e.org_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY e.status ASC, e.full_name ASC
    `).all(...params);
  },

  findById(orgId, id) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT e.*,
             d.name AS department_name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id AND d.org_id = e.org_id
      WHERE e.id = ? AND e.org_id = ?
    `).get(id, orgId);
  },

  create(orgId, data) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare(`
      INSERT INTO employees (org_id, employee_code, full_name, email, phone, department_id, designation, join_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      orgId,
      data.employee_code,
      data.full_name,
      data.email || '',
      data.phone || '',
      data.department_id || null,
      data.designation || '',
      data.join_date,
      data.status || 'active'
    );
    return this.findById(orgId, Number(result.lastInsertRowid));
  },

  update(orgId, id, data) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare(`
      UPDATE employees
      SET employee_code = ?,
          full_name = ?,
          email = ?,
          phone = ?,
          department_id = ?,
          designation = ?,
          join_date = ?,
          status = ?,
          updated_at = datetime('now', 'localtime')
      WHERE id = ? AND org_id = ?
    `).run(
      data.employee_code,
      data.full_name,
      data.email || '',
      data.phone || '',
      data.department_id || null,
      data.designation || '',
      data.join_date,
      data.status || 'active',
      id,
      orgId
    );
    if (result.changes === 0) return null;
    return this.findById(orgId, id);
  },

  delete(orgId, id) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare('DELETE FROM employees WHERE id = ? AND org_id = ?').run(id, orgId);
    return result.changes > 0;
  },

  countByStatus(orgId) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT
        COUNT(*) AS total,
        COUNT(CASE WHEN status = 'active' THEN 1 END) AS active,
        COUNT(CASE WHEN status = 'inactive' THEN 1 END) AS inactive
      FROM employees
      WHERE org_id = ?
    `).get(orgId);
  },

  getNextCode(orgId) {
    assertOrgId(orgId);
    const db = getDb();
    const rows = db.prepare('SELECT employee_code FROM employees WHERE org_id = ?').all(orgId);
    let maxNum = 0;
    for (const r of rows) {
      const m = String(r.employee_code || '').match(/(\d+)$/);
      if (m) {
        const n = Number(m[1]);
        if (n > maxNum) maxNum = n;
      }
    }
    return `EMP-${String(maxNum + 1).padStart(3, '0')}`;
  }
};

module.exports = employeeRepository;
