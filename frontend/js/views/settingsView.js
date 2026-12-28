import { api } from '../api.js';
import { escapeHtml } from '../utils.js';
import { showToast } from '../components/toast.js';

export async function renderSettingsView(ctx) {
  ctx.setHeader('Settings', 'Company profile, shift timing & departments');
  ctx.setActions('');

  const [company, departments] = await Promise.all([
    api.getCompany(),
    api.getDepartments()
  ]);

  const deptListHtml = departments.length
    ? departments.map((d) => `
        <div class="dept-item">
          <div>
            <div class="cell-primary">${escapeHtml(d.name)}</div>
            <div class="cell-secondary">${escapeHtml(d.description || 'No description')} · ${d.employee_count} active employee(s)</div>
          </div>
          <button class="btn btn-xs btn-danger" data-action="delete-dept" data-id="${d.id}" data-name="${escapeHtml(d.name)}">Delete</button>
        </div>
      `).join('')
    : '<div class="empty-state">No departments yet.</div>';

  ctx.contentEl.innerHTML = `
    <div class="two-col">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Company Profile &amp; Shift</h2>
        </div>
        <div class="card-body">
          <form id="company-form" class="form-grid">
            <div class="form-field full">
              <label>Company Name *</label>
              <input class="input" name="company_name" required value="${escapeHtml(company.company_name)}" />
            </div>
            <div class="form-field">
              <label>Work Start Time *</label>
              <input class="input" type="time" name="work_start_time" required value="${escapeHtml(company.work_start_time)}" />
            </div>
            <div class="form-field">
              <label>Work End Time *</label>
              <input class="input" type="time" name="work_end_time" required value="${escapeHtml(company.work_end_time)}" />
            </div>
            <div class="form-field full">
              <label>Grace Period (minutes)</label>
              <input class="input" type="number" min="0" max="180" name="grace_minutes" value="${company.grace_minutes}" />
            </div>
            <div class="form-field full">
              <button type="submit" class="btn btn-primary" style="align-self:flex-start">Save Settings</button>
            </div>
          </form>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Departments</h2>
        </div>
        <div class="card-body">
          <form id="dept-form" style="display:flex; gap:8px; margin-bottom:16px; flex-wrap:wrap;">
            <input class="input" name="name" required placeholder="Department name" style="flex:1; min-width:140px;" />
            <input class="input" name="description" placeholder="Short note (optional)" style="flex:1; min-width:140px;" />
            <button type="submit" class="btn btn-primary btn-sm">Add</button>
          </form>
          <div id="dept-list">${deptListHtml}</div>
        </div>
      </section>
    </div>
  `;

  document.getElementById('company-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    try {
      const updated = await api.updateCompany(payload);
      ctx.setCompany(updated);
      showToast('Company settings saved.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('dept-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(new FormData(e.target).entries());
    try {
      await api.createDepartment(payload);
      showToast('Department added.');
      renderSettingsView(ctx);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('dept-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action="delete-dept"]');
    if (!btn) return;
    if (!window.confirm(`Delete department "${btn.dataset.name}"? Employees in it will be unassigned.`)) return;
    try {
      await api.deleteDepartment(Number(btn.dataset.id));
      showToast('Department deleted.');
      renderSettingsView(ctx);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}
