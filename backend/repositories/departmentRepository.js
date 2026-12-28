const { getDb } = require('../../db/database');

function assertOrgId(orgId) {
  if (!orgId) throw new Error('orgId is required for departmentRepository operations');
}

const departmentRepository = {
  findAll(orgId) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT d.*,
             COUNT(CASE WHEN e.status = 'active' THEN 1 END) AS employee_count
      FROM departments d
      LEFT JOIN employees e ON e.department_id = d.id AND e.org_id = d.org_id
      WHERE d.org_id = ?
      GROUP BY d.id
      ORDER BY d.name ASC
    `).all(orgId);
  },

  findById(orgId, id) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare('SELECT * FROM departments WHERE id = ? AND org_id = ?').get(id, orgId);
  },

  create(orgId, { name, description = '' }) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare(`
      INSERT INTO departments (org_id, name, description) VALUES (?, ?, ?)
    `).run(orgId, name, description);
    return this.findById(orgId, Number(result.lastInsertRowid));
  },

  update(orgId, id, { name, description = '' }) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare(`
      UPDATE departments SET name = ?, description = ? WHERE id = ? AND org_id = ?
    `).run(name, description, id, orgId);
    if (result.changes === 0) return null;
    return this.findById(orgId, id);
  },

  delete(orgId, id) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare('DELETE FROM departments WHERE id = ? AND org_id = ?').run(id, orgId);
    return result.changes > 0;
  }
};

module.exports = departmentRepository;
