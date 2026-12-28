const { getDb } = require('../../db/database');
const { normalizePermissions } = require('../utils/permissions');

function assertOrgId(orgId) {
  if (!orgId) throw new Error('orgId is required for userRepository operations');
}

function formatUser(row, includeSecret = false) {
  if (!row) return null;
  const user = {
    id: row.id,
    org_id: row.org_id,
    full_name: row.full_name,
    email: row.email,
    role: row.role,
    permissions: normalizePermissions(row.role, row.permissions),
    is_active: Boolean(row.is_active),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
  if (includeSecret) {
    user.password_hash = row.password_hash;
  }
  return user;
}

const userRepository = {
  findByEmail(email, { includeSecret = false } = {}) {
    if (!email) return null;
    const db = getDb();
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    return formatUser(row, includeSecret);
  },

  findById(orgId, id, { includeSecret = false } = {}) {
    assertOrgId(orgId);
    const db = getDb();
    const row = db.prepare('SELECT * FROM users WHERE id = ? AND org_id = ?').get(id, orgId);
    return formatUser(row, includeSecret);
  },

  findByIdGlobal(id) {
    if (!id) return null;
    const db = getDb();
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    return formatUser(row, false);
  },

  findAllByOrg(orgId) {
    assertOrgId(orgId);
    const db = getDb();
    return db.prepare(`
      SELECT *
      FROM users
      WHERE org_id = ?
      ORDER BY
        CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END,
        full_name ASC
    `).all(orgId).map((r) => formatUser(r, false));
  },

  create({ id, org_id, full_name, email, password_hash, role = 'user', permissions = [], is_active = 1 }) {
    assertOrgId(org_id);
    const db = getDb();
    const perms = normalizePermissions(role, permissions);
    db.prepare(`
      INSERT INTO users (id, org_id, full_name, email, password_hash, role, permissions, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, org_id, full_name, email, password_hash, role, JSON.stringify(perms), is_active ? 1 : 0);
    return this.findById(org_id, id);
  },

  update(orgId, id, { full_name, role, permissions, is_active, password_hash = null }) {
    assertOrgId(orgId);
    const db = getDb();
    const perms = normalizePermissions(role, permissions);

    if (password_hash) {
      db.prepare(`
        UPDATE users
        SET full_name = ?,
            role = ?,
            permissions = ?,
            is_active = ?,
            password_hash = ?,
            updated_at = datetime('now', 'localtime')
        WHERE id = ? AND org_id = ?
      `).run(full_name, role, JSON.stringify(perms), is_active ? 1 : 0, password_hash, id, orgId);
    } else {
      db.prepare(`
        UPDATE users
        SET full_name = ?,
            role = ?,
            permissions = ?,
            is_active = ?,
            updated_at = datetime('now', 'localtime')
        WHERE id = ? AND org_id = ?
      `).run(full_name, role, JSON.stringify(perms), is_active ? 1 : 0, id, orgId);
    }

    return this.findById(orgId, id);
  },

  delete(orgId, id) {
    assertOrgId(orgId);
    const db = getDb();
    const result = db.prepare('DELETE FROM users WHERE id = ? AND org_id = ?').run(id, orgId);
    return result.changes > 0;
  }
};

module.exports = userRepository;
