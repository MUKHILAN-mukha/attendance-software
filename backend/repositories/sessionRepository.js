const { getDb } = require('../../db/database');

const sessionRepository = {
  create({ id, user_id, org_id, expires_at }) {
    const db = getDb();
    db.prepare(`
      INSERT INTO sessions (id, user_id, org_id, expires_at)
      VALUES (?, ?, ?, ?)
    `).run(id, user_id, org_id, expires_at);
    return this.findById(id);
  },

  findById(id) {
    if (!id) return null;
    const db = getDb();
    return db.prepare(`
      SELECT s.*,
             u.full_name,
             u.email,
             u.role,
             u.permissions,
             u.is_active,
             o.name AS org_name,
             o.slug AS org_slug,
             o.status AS org_status
      FROM sessions s
      INNER JOIN users u ON u.id = s.user_id AND u.org_id = s.org_id
      INNER JOIN organizations o ON o.id = s.org_id
      WHERE s.id = ?
    `).get(id);
  },

  deleteById(id) {
    if (!id) return false;
    const db = getDb();
    const result = db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
    return result.changes > 0;
  },

  deleteByUser(userId) {
    const db = getDb();
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  },

  purgeExpired() {
    const db = getDb();
    db.prepare(`DELETE FROM sessions WHERE expires_at <= datetime('now')`).run();
  }
};

module.exports = sessionRepository;
