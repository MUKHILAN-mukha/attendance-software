const { getDb } = require('../../db/database');

const attendanceRepository = {
  findByDate(date, departmentId = null) {
    const db = getDb();
    const params = [date];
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
      LEFT JOIN departments d ON d.id = e.department_id
      LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = ?
      WHERE e.status = 'active' ${deptFilter}
      ORDER BY e.full_name ASC
    `).all(date, ...params);
  },

  findByEmployeeAndRange(employeeId, startDate, endDate) {
    const db = getDb();
    return db.prepare(`
      SELECT *
      FROM attendance
      WHERE employee_id = ? AND date BETWEEN ? AND ?
      ORDER BY date DESC
    `).all(employeeId, startDate, endDate);
  },

  findByRange(startDate, endDate) {
    const db = getDb();
    return db.prepare(`
      SELECT a.*, e.employee_code, e.full_name, e.department_id, d.name AS department_name
      FROM attendance a
      INNER JOIN employees e ON e.id = a.employee_id
      LEFT JOIN departments d ON d.id = e.department_id
      WHERE a.date BETWEEN ? AND ?
      ORDER BY a.date ASC, e.full_name ASC
    `).all(startDate, endDate);
  },

  upsert({ employee_id, date, check_in = null, check_out = null, status, work_hours = null, notes = '' }) {
    const db = getDb();
    db.prepare(`
      INSERT INTO attendance (employee_id, date, check_in, check_out, status, work_hours, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(employee_id, date) DO UPDATE SET
        check_in = excluded.check_in,
        check_out = excluded.check_out,
        status = excluded.status,
        work_hours = excluded.work_hours,
        notes = excluded.notes,
        updated_at = datetime('now', 'localtime')
    `).run(employee_id, date, check_in, check_out, status, work_hours, notes);

    return db.prepare(`
      SELECT * FROM attendance WHERE employee_id = ? AND date = ?
    `).get(employee_id, date);
  },

  delete(employeeId, date) {
    const db = getDb();
    const result = db.prepare(`
      DELETE FROM attendance WHERE employee_id = ? AND date = ?
    `).run(employeeId, date);
    return result.changes > 0;
  },

  getDailySummary(date) {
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
      LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = ?
      WHERE e.status = 'active'
    `).get(date);
  },

  getRecentDailyTrend(days = 7, endDate) {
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
      INNER JOIN employees e ON e.id = a.employee_id
      WHERE e.status = 'active' AND a.date <= ?
      GROUP BY a.date
      ORDER BY a.date DESC
      LIMIT ?
    `).all(endDate, days).reverse();
  },

  getEmployeeMonthlyStats(employeeId, monthPrefix) {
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
      WHERE employee_id = ? AND date LIKE ?
    `).get(employeeId, `${monthPrefix}%`);
  },

  getMonthlyReport(monthPrefix, departmentId = null) {
    const db = getDb();
    const params = [`${monthPrefix}%`];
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
      LEFT JOIN departments d ON d.id = e.department_id
      LEFT JOIN attendance a ON a.employee_id = e.id AND a.date LIKE ?
      WHERE e.status = 'active' ${deptFilter}
      GROUP BY e.id
      ORDER BY e.full_name ASC
    `).all(...params);
  }
};

module.exports = attendanceRepository;
