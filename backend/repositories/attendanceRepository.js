const { getDb } = require('../../db/database');

function assertOrgId(orgId) {
  if (!orgId) throw new Error('orgId is required for attendanceRepository operations');
}

const attendanceRepository = {
  findByDate(orgId, date, departmentId = null) {
    assertOrgId(orgId);
    const db = getDb();
    const params = [date, date, orgId];
    let deptFilter = '';
    if (departmentId) {
      deptFilter = 'AND e.department_id = ?';
      params.push(Number(departmentId));
    }

    return db.prepare(`
      SELECT
        e.id AS employee_id,
        e.employee_code,
        e.full_name,
        e.designation,
        d.name AS department_name,
        a.id AS attendance_id,
        ? AS date,
        a.check_in,
        a.check_out,
        a.status,
        a.work_hours,
        a.notes
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id AND d.org_id = e.org_id
      LEFT JOIN attendance a ON a.employee_id = e.id AND a.org_id = e.org_id AND a.date = ?
      WHERE e.org_id = ? AND e.status = 'active' ${deptFilter}
      ORDER BY e.full_name ASC
    `).all(...params);
  },

  findByEmployeeAndRange(orgId, employeeId, startDate, endDate) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT *
      FROM attendance
      WHERE org_id = ? AND employee_id = ? AND date BETWEEN ? AND ?
      ORDER BY date DESC
    `).all(orgId, employeeId, startDate, endDate);
  },

  upsert(orgId, { employee_id, date, check_in = null, check_out = null, status, work_hours = null, notes = '' }) {
    assertOrgId(orgId);
    const db = getDb();
    db.prepare(`
      INSERT INTO attendance (org_id, employee_id, date, check_in, check_out, status, work_hours, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(org_id, employee_id, date) DO UPDATE SET
        check_in = excluded.check_in,
        check_out = excluded.check_out,
        status = excluded.status,
        work_hours = excluded.work_hours,
        notes = excluded.notes,
        updated_at = datetime('now', 'localtime')
    `).run(orgId, employee_id, date, check_in, check_out, status, work_hours, notes);

    return db.prepare(`
      SELECT * FROM attendance WHERE org_id = ? AND employee_id = ? AND date = ?
    `).get(orgId, employee_id, date);
  },

  delete(orgId, employeeId, date) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare(`
      DELETE FROM attendance WHERE org_id = ? AND employee_id = ? AND date = ?
    `).run(orgId, employeeId, date);
    return result.changes > 0;
  },

  getDailySummary(orgId, date) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT
        COUNT(CASE WHEN a.status = 'present' THEN 1 END) AS present,
        COUNT(CASE WHEN a.status = 'late' THEN 1 END) AS late,
        COUNT(CASE WHEN a.status = 'absent' THEN 1 END) AS absent,
        COUNT(CASE WHEN a.status = 'half_day' THEN 1 END) AS half_day,
        COUNT(CASE WHEN a.status = 'on_leave' THEN 1 END) AS on_leave,
        COUNT(a.id) AS marked
      FROM employees e
      LEFT JOIN attendance a ON a.employee_id = e.id AND a.org_id = e.org_id AND a.date = ?
      WHERE e.org_id = ? AND e.status = 'active'
    `).get(date, orgId);
  },

  getRecentDailyTrend(orgId, days = 7, endDate) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT
        a.date,
        COUNT(CASE WHEN a.status = 'present' THEN 1 END) AS present,
        COUNT(CASE WHEN a.status = 'late' THEN 1 END) AS late,
        COUNT(CASE WHEN a.status = 'absent' THEN 1 END) AS absent,
        COUNT(CASE WHEN a.status = 'half_day' THEN 1 END) AS half_day,
        COUNT(CASE WHEN a.status = 'on_leave' THEN 1 END) AS on_leave
      FROM attendance a
      INNER JOIN employees e ON e.id = a.employee_id AND e.org_id = a.org_id
      WHERE a.org_id = ? AND e.status = 'active' AND a.date <= ?
      GROUP BY a.date
      ORDER BY a.date DESC
      LIMIT ?
    `).all(orgId, endDate, days).reverse();
  },

  getEmployeeMonthlyStats(orgId, employeeId, monthPrefix) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT
        COUNT(CASE WHEN status = 'present' THEN 1 END) AS present,
        COUNT(CASE WHEN status = 'late' THEN 1 END) AS late,
        COUNT(CASE WHEN status = 'absent' THEN 1 END) AS absent,
        COUNT(CASE WHEN status = 'half_day' THEN 1 END) AS half_day,
        COUNT(CASE WHEN status = 'on_leave' THEN 1 END) AS on_leave,
        ROUND(COALESCE(SUM(work_hours), 0), 2) AS total_hours
      FROM attendance
      WHERE org_id = ? AND employee_id = ? AND date LIKE ?
    `).get(orgId, employeeId, `${monthPrefix}%`);
  },

  getMonthlyReport(orgId, monthPrefix, departmentId = null) {
    assertOrgId(orgId);
    const db = getDb();
    const params = [`${monthPrefix}%`, orgId];
    let deptFilter = '';
    if (departmentId) {
      deptFilter = 'AND e.department_id = ?';
      params.push(Number(departmentId));
    }

    return db.prepare(`
      SELECT
        e.id AS employee_id,
        e.employee_code,
        e.full_name,
        e.designation,
        d.name AS department_name,
        COUNT(CASE WHEN a.status = 'present' THEN 1 END) AS present,
        COUNT(CASE WHEN a.status = 'late' THEN 1 END) AS late,
        COUNT(CASE WHEN a.status = 'absent' THEN 1 END) AS absent,
        COUNT(CASE WHEN a.status = 'half_day' THEN 1 END) AS half_day,
        COUNT(CASE WHEN a.status = 'on_leave' THEN 1 END) AS on_leave,
        COUNT(a.id) AS total_marked,
        ROUND(COALESCE(SUM(a.work_hours), 0), 2) AS total_hours
      FROM employees e
      LEFT JOIN departments d ON d.id = e.department_id AND d.org_id = e.org_id
      LEFT JOIN attendance a ON a.employee_id = e.id AND a.org_id = e.org_id AND a.date LIKE ?
      WHERE e.org_id = ? AND e.status = 'active' ${deptFilter}
      GROUP BY e.id
      ORDER BY e.full_name ASC
    `).all(...params);
  }
};

module.exports = attendanceRepository;
