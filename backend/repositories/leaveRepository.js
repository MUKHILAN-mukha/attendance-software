const { getDb } = require('../../db/database');

const leaveRepository = {
  findAll({ status = '', employeeId = null } = {}) {
    const db = getDb();
    const conditions = [];
    const params = [];

    if (status === 'pending' || status === 'approved' || status === 'rejected') {
      conditions.push('l.status = ?');
      params.push(status);
    }

    if (employeeId) {
      conditions.push('l.employee_id = ?');
      params.push(Number(employeeId));
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    return db.prepare(`
      SELECT l.*,
             e.employee_code,
             e.full_name,
             d.name AS department_name
      FROM leaves l
      INNER JOIN employees e ON e.id = l.employee_id
      LEFT JOIN departments d ON d.id = e.department_id
      ${where}
      ORDER BY
        CASE l.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
        l.created_at DESC
    `).all(...params);
  },

  findById(id) {
    const db = getDb();
    return db.prepare(`
      SELECT l.*,
             e.employee_code,
             e.full_name,
             d.name AS department_name
      FROM leaves l
      INNER JOIN employees e ON e.id = l.employee_id
      LEFT JOIN departments d ON d.id = e.department_id
      WHERE l.id = ?
    `).get(id);
  },

  create({ employee_id, leave_type, start_date, end_date, days, reason = '', status = 'pending' }) {
    const db = getDb();
    const result = db.prepare(`
      INSERT INTO leaves (employee_id, leave_type, start_date, end_date, days, reason, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(employee_id, leave_type, start_date, end_date, days, reason, status);
    return this.findById(Number(result.lastInsertRowid));
  },

  updateStatus(id, status) {
    const db = getDb();
    db.prepare(`
      UPDATE leaves
      SET status = ?,
          updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(status, id);
    return this.findById(id);
  },

  delete(id) {
    const db = getDb();
    const result = db.prepare('DELETE FROM leaves WHERE id = ?').run(id);
    return result.changes > 0;
  },

  countPending() {
    const db = getDb();
    const row = db.prepare(`SELECT COUNT(*) AS count FROM leaves WHERE status = 'pending'`).get();
    return row ? row.count : 0;
  }
};

module.exports = leaveRepository;
