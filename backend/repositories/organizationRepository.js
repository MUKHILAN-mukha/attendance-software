const { getDb } = require('../../db/database');

const organizationRepository = {
  findAll() {
    const db = getDb();
    return db.prepare('SELECT * FROM organizations ORDER BY name ASC').all();
  },

  findById(id) {
    if (!id) return null;
    const db = getDb();
    return db.prepare('SELECT * FROM organizations WHERE id = ?').get(id);
  },

  findBySlug(slug) {
    if (!slug) return null;
    const db = getDb();
    return db.prepare('SELECT * FROM organizations WHERE slug = ?').get(slug);
  },

  create({ id, name, slug, work_start_time = '09:00', work_end_time = '17:30', grace_minutes = 15, weekend_days = '0,6' }) {
    const db = getDb();
    db.prepare(`
      INSERT INTO organizations (id, name, slug, work_start_time, work_end_time, grace_minutes, weekend_days, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(id, name, slug, work_start_time, work_end_time, grace_minutes, weekend_days);
    return this.findById(id);
  },

  update(id, { name, slug, work_start_time, work_end_time, grace_minutes, weekend_days }) {
    const db = getDb();
    db.prepare(`
      UPDATE organizations
      SET name = ?,
          slug = ?,
          work_start_time = ?,
          work_end_time = ?,
          grace_minutes = ?,
          weekend_days = ?,
          updated_at = datetime('now', 'localtime')
      WHERE id = ?
    `).run(name, slug, work_start_time, work_end_time, grace_minutes, weekend_days, id);
    return this.findById(id);
  }
};

module.exports = organizationRepository;
