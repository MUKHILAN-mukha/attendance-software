const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { DB_PATH, DEFAULT_COMPANY } = require('../backend/config');
const { generateId, hashPassword, slugify } = require('../backend/utils/cryptoUtils');
const { ALL_PERMISSIONS } = require('../backend/utils/permissions');

let dbInstance = null;

function tableExists(db, name) {
  const row = db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?`).get(name);
  return Boolean(row);
}

function getTableColumns(db, name) {
  return db.prepare(`PRAGMA table_info(${name})`).all().map((c) => c.name);
}

function getDb() {
  if (dbInstance) return dbInstance;

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA journal_mode = WAL;');

  initSchemaAndMigrate(db);
  dbInstance = db;
  return db;
}

function createCoreTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS organizations (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
      work_start_time TEXT NOT NULL DEFAULT '09:00',
      work_end_time TEXT NOT NULL DEFAULT '17:30',
      grace_minutes INTEGER NOT NULL DEFAULT 15,
      weekend_days TEXT NOT NULL DEFAULT '0,6',
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('owner', 'admin', 'user')),
      permissions TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      name TEXT NOT NULL COLLATE NOCASE,
      description TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(org_id, name)
    );

    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      employee_code TEXT NOT NULL COLLATE NOCASE,
      full_name TEXT NOT NULL,
      email TEXT DEFAULT '',
      phone TEXT DEFAULT '',
      department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
      designation TEXT DEFAULT '',
      join_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(org_id, employee_code)
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      check_in TEXT DEFAULT NULL,
      check_out TEXT DEFAULT NULL,
      status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent', 'half_day', 'on_leave')),
      work_hours REAL DEFAULT NULL,
      notes TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      UNIQUE(org_id, employee_id, date)
    );

    CREATE TABLE IF NOT EXISTS leaves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      leave_type TEXT NOT NULL CHECK (leave_type IN ('casual', 'sick', 'paid', 'unpaid')),
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      days INTEGER NOT NULL,
      reason TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);
}

function createIndexes(db) {
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_organizations_slug ON organizations(slug);
    CREATE INDEX IF NOT EXISTS idx_users_org ON users(org_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_org ON sessions(org_id);
    CREATE INDEX IF NOT EXISTS idx_departments_org ON departments(org_id);
    CREATE INDEX IF NOT EXISTS idx_employees_org_status ON employees(org_id, status);
    CREATE INDEX IF NOT EXISTS idx_employees_org_dept ON employees(org_id, department_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_org_date ON attendance(org_id, date);
    CREATE INDEX IF NOT EXISTS idx_attendance_org_emp_date ON attendance(org_id, employee_id, date);
    CREATE INDEX IF NOT EXISTS idx_leaves_org_status ON leaves(org_id, status);
    CREATE INDEX IF NOT EXISTS idx_leaves_org_emp ON leaves(org_id, employee_id);
  `);
}

function initSchemaAndMigrate(db) {
  const hasOrganizations = tableExists(db, 'organizations');
  const hasLegacyDepartments = tableExists(db, 'departments') && !getTableColumns(db, 'departments').includes('org_id');

  if (hasOrganizations && !hasLegacyDepartments) {
    createCoreTables(db);
    createIndexes(db);
    return;
  }

  // Fresh database (no legacy tables)
  if (!hasLegacyDepartments && !tableExists(db, 'company_settings')) {
    createCoreTables(db);
    createIndexes(db);
    return;
  }

  // Legacy single-company schema detected -> migrate safely in a transaction
  console.log('[DB Migration] Migrating single-company database to multi-tenant schema...');
  db.exec('PRAGMA foreign_keys = OFF;');
  db.exec('BEGIN IMMEDIATE;');
  try {
    const legacyCompany = tableExists(db, 'company_settings')
      ? db.prepare('SELECT * FROM company_settings WHERE id = 1').get()
      : null;

    const orgId = generateId('org');
    const orgName = legacyCompany ? legacyCompany.company_name : DEFAULT_COMPANY.company_name;
    const baseSlug = slugify(orgName) || 'default-company';

    db.exec(`
      CREATE TABLE IF NOT EXISTS organizations (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
        work_start_time TEXT NOT NULL DEFAULT '09:00',
        work_end_time TEXT NOT NULL DEFAULT '17:30',
        grace_minutes INTEGER NOT NULL DEFAULT 15,
        weekend_days TEXT NOT NULL DEFAULT '0,6',
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('owner', 'admin', 'user')),
        permissions TEXT NOT NULL DEFAULT '[]',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );
    `);

    db.prepare(`
      INSERT INTO organizations (id, name, slug, work_start_time, work_end_time, grace_minutes, weekend_days, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(
      orgId,
      orgName,
      baseSlug,
      legacyCompany ? legacyCompany.work_start_time : DEFAULT_COMPANY.work_start_time,
      legacyCompany ? legacyCompany.work_end_time : DEFAULT_COMPANY.work_end_time,
      legacyCompany ? legacyCompany.grace_minutes : DEFAULT_COMPANY.grace_minutes,
      legacyCompany ? legacyCompany.weekend_days : DEFAULT_COMPANY.weekend_days
    );

    // Default owner account for the migrated organization
    const ownerEmail = `owner@${baseSlug}.local`;
    db.prepare(`
      INSERT INTO users (id, org_id, full_name, email, password_hash, role, permissions, is_active)
      VALUES (?, ?, ?, ?, ?, 'owner', ?, 1)
    `).run(
      generateId('usr'),
      orgId,
      'Organization Owner',
      ownerEmail,
      hashPassword('admin123'),
      JSON.stringify(ALL_PERMISSIONS)
    );

    // Rebuild departments
    db.exec(`
      CREATE TABLE departments_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        name TEXT NOT NULL COLLATE NOCASE,
        description TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        UNIQUE(org_id, name)
      );
    `);
    if (tableExists(db, 'departments')) {
      db.prepare(`
        INSERT INTO departments_new (id, org_id, name, description, created_at)
        SELECT id, ?, name, COALESCE(description, ''), COALESCE(created_at, datetime('now', 'localtime'))
        FROM departments
      `).run(orgId);
      db.exec('DROP TABLE departments;');
    }
    db.exec('ALTER TABLE departments_new RENAME TO departments;');

    // Rebuild employees
    db.exec(`
      CREATE TABLE employees_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        employee_code TEXT NOT NULL COLLATE NOCASE,
        full_name TEXT NOT NULL,
        email TEXT DEFAULT '',
        phone TEXT DEFAULT '',
        department_id INTEGER REFERENCES departments(id) ON DELETE SET NULL,
        designation TEXT DEFAULT '',
        join_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        UNIQUE(org_id, employee_code)
      );
    `);
    if (tableExists(db, 'employees')) {
      db.prepare(`
        INSERT INTO employees_new (id, org_id, employee_code, full_name, email, phone, department_id, designation, join_date, status, created_at, updated_at)
        SELECT id, ?, employee_code, full_name, COALESCE(email, ''), COALESCE(phone, ''), department_id, COALESCE(designation, ''), join_date, status,
               COALESCE(created_at, datetime('now', 'localtime')), COALESCE(updated_at, datetime('now', 'localtime'))
        FROM employees
      `).run(orgId);
      db.exec('DROP TABLE employees;');
    }
    db.exec('ALTER TABLE employees_new RENAME TO employees;');

    // Rebuild attendance
    db.exec(`
      CREATE TABLE attendance_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        check_in TEXT DEFAULT NULL,
        check_out TEXT DEFAULT NULL,
        status TEXT NOT NULL CHECK (status IN ('present', 'late', 'absent', 'half_day', 'on_leave')),
        work_hours REAL DEFAULT NULL,
        notes TEXT DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        UNIQUE(org_id, employee_id, date)
      );
    `);
    if (tableExists(db, 'attendance')) {
      db.prepare(`
        INSERT INTO attendance_new (id, org_id, employee_id, date, check_in, check_out, status, work_hours, notes, created_at, updated_at)
        SELECT id, ?, employee_id, date, check_in, check_out, status, work_hours, COALESCE(notes, ''),
               COALESCE(created_at, datetime('now', 'localtime')), COALESCE(updated_at, datetime('now', 'localtime'))
        FROM attendance
      `).run(orgId);
      db.exec('DROP TABLE attendance;');
    }
    db.exec('ALTER TABLE attendance_new RENAME TO attendance;');

    // Rebuild leaves
    db.exec(`
      CREATE TABLE leaves_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        org_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
        employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
        leave_type TEXT NOT NULL CHECK (leave_type IN ('casual', 'sick', 'paid', 'unpaid')),
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        days INTEGER NOT NULL,
        reason TEXT DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
      );
    `);
    if (tableExists(db, 'leaves')) {
      db.prepare(`
        INSERT INTO leaves_new (id, org_id, employee_id, leave_type, start_date, end_date, days, reason, status, created_at, updated_at)
        SELECT id, ?, employee_id, leave_type, start_date, end_date, days, COALESCE(reason, ''), status,
               COALESCE(created_at, datetime('now', 'localtime')), COALESCE(updated_at, datetime('now', 'localtime'))
        FROM leaves
      `).run(orgId);
      db.exec('DROP TABLE leaves;');
    }
    db.exec('ALTER TABLE leaves_new RENAME TO leaves;');

    if (tableExists(db, 'company_settings')) {
      db.exec('DROP TABLE company_settings;');
    }

    createIndexes(db);
    db.exec('COMMIT;');
    console.log(`[DB Migration] Done! Migrated "${orgName}" (slug: ${baseSlug}). Owner login: ${ownerEmail} / admin123`);
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = { getDb, closeDb };
