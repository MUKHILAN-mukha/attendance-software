const { getDb } = require('../../db/database');

const departmentRepository = {
  findAll() {
    const db = getDb();
    return db.prepare(`
      SELECT d.*,
             COUNT(CASE WHEN e.status = 'active' THEN 1 END) AS employee_count
      FROM departments d
      LEFT JOIN employees e ON e.department_id = d.id
      GROUP BY d.id
      ORDER BY d.name ASC
    `).all();
  },

  findById(id) {
    const db = getDb();
    return db.prepare('SELECT * FROM departments WHERE id = ?').get(id);
  },

  create({ name, description = '' }) {
    const db = getDb();
    const result = db.prepare(`
      INSERT INTO departments (name, description) VALUES (?, ?)
    `).run(name, description);
    return this.findById(Number(result.lastInsertRowid));
  },

  update(id, { name, description = '' }) {
    const db = getDb();
    db.prepare(`
      UPDATE departments SET name = ?, description = ? WHERE id = ?
    `).run(name, description, id);
    return this.findById(id);
  },

  delete(id) {
    const db = getDb();
    const result = db.prepare('DELETE FROM departments WHERE id = ?').run(id);
    return result.changes > 0;
  }
};

module.exports = departmentRepository;
