const { getDb } = require('../../db/database');

const employeeRepository = {
  findAll({ search = '', departmentId = null, status = '' } = {}) {
    const db = getDb();
    const conditions = [];
    const params = [];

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

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    return db.prepare(`
      SELECT e.*,
             d.name AS department_name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id
      ${where}
      ORDER BY e.status ASC, e.full_name ASC
    `).all(...params);
  },

  findById(id) {
    const db = getDb();
    return db.prepare(`
      SELECT e.*,
             d.name AS department_name
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id
      WHERE e.id = ?
    `).get(id);
  },

  findActiveIds() {
    const db = getDb();
    return db.prepare(`SELECT id FROM employees WHERE status = 'active'`).all().map((r) => r.id);
  },

  create(data) {
    const db = getDb();
    const result = db.prepare(`
      INSERT INTO employees (employee_code, full_name, email, phone, department_id, designation, join_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      data.employee_code,
      data.full_name,
      data.email || '',
      data.phone || '',
      data.department_id || null,
      data.designation || '',
      data.join_date,
      data.status || 'active'
    );
    return this.findById(Number(result.lastInsertRowid));
  },

  update(id, data) {
    const db = getDb();
    db.prepare(`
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
      WHERE id = ?
    `).run(
      data.employee_code,
      data.full_name,
      data.email || '',
      data.phone || '',
      data.department_id || null,
      data.designation || '',
      data.join_date,
      data.status || 'active',
      id
    );
    return this.findById(id);
  },

  delete(id) {
    const db = getDb();
    const result = db.prepare('DELETE FROM employees WHERE id = ?').run(id);
    return result.changes > 0;
  },

  countByStatus() {
    const db = getDb();
    return db.prepare(`
      SELECT
        COUNT(*) AS total,
        COUNT(CASE WHEN status = 'active' THEN 1 END) AS active,
        COUNT(CASE WHEN status = 'inactive' THEN 1 END) AS inactive
      FROM employees
    `).get();
  },

  getNextCode() {
    const db = getDb();
    const row = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM employees').get();
    const next = (row ? row.max_id : 0) + 1;
    return `EMP-${String(next).padStart(3, '0')}`;
  }
};

module.exports = employeeRepository;
