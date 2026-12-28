const { getDb } = require('../../db/database');

const companyRepository = {
  get() {
    const db = getDb();
    return db.prepare('SELECT * FROM company_settings WHERE id = 1').get();
  },

  update({ company_name, work_start_time, work_end_time, grace_minutes, weekend_days }) {
    const db = getDb();
    db.prepare(`
      UPDATE company_settings
      SET company_name = ?,
          work_start_time = ?,
          work_end_time = ?,
          grace_minutes = ?,
          weekend_days = ?,
          updated_at = datetime('now', 'localtime')
      WHERE id = 1
    `).run(company_name, work_start_time, work_end_time, grace_minutes, weekend_days);
    return this.get();
  }
};

module.exports = companyRepository;
