import { api } from '../api.js';
import { escapeHtml, getCurrentMonthString, downloadCsv } from '../utils.js';
import { showToast } from '../components/toast.js';

let selectedMonth = getCurrentMonthString();
let selectedDept = '';

export async function renderReportsView(ctx) {
  ctx.setHeader('Reports', `Monthly summary for ${selectedMonth}`);
  ctx.setActions(`
    <button class="btn" id="report-export-btn">Export CSV</button>
  `);

  const [departments, report] = await Promise.all([
    api.getDepartments(),
    api.getMonthlyReport(selectedMonth, selectedDept)
  ]);

  const { totals, rows } = report;

  document.getElementById('report-export-btn').addEventListener('click', () => {
    if (!rows.length) {
      showToast('No data to export.', 'error');
      return;
    }
    const headers = ['Code', 'Name', 'Department', 'Present', 'Late', 'Half Day', 'Absent', 'On Leave', 'Total Hours', 'Attendance %'];
    const csvRows = rows.map((r) => [
      r.employee_code,
      r.full_name,
      r.department_name || '',
      r.present,
      r.late,
      r.half_day,
      r.absent,
      r.on_leave,
      r.total_hours,
      `${r.attendance_rate}%`
    ]);
    downloadCsv(`attendance-report-${selectedMonth}.csv`, headers, csvRows);
    showToast('CSV exported.');
  });

  const rowsHtml = rows.length
    ? rows.map((r) => `
        <tr>
          <td>
            <div class="cell-primary">${escapeHtml(r.full_name)}</div>
            <div class="cell-secondary">${escapeHtml(r.employee_code)}${r.department_name ? ` · ${escapeHtml(r.department_name)}` : ''}</div>
          </td>
          <td class="mono text-center">${r.present}</td>
          <td class="mono text-center">${r.late}</td>
          <td class="mono text-center">${r.half_day}</td>
          <td class="mono text-center">${r.absent}</td>
          <td class="mono text-center">${r.on_leave}</td>
          <td class="mono text-right">${r.total_hours}h</td>
          <td class="text-right">
            <div class="rate-wrap">
              <div class="rate-bar"><div class="rate-fill" style="width:${r.attendance_rate}%"></div></div>
              <span class="mono">${r.attendance_rate}%</span>
            </div>
          </td>
        </tr>
      `).join('')
    : `<tr><td colspan="8" class="empty-state">No records for this month.</td></tr>`;

  ctx.contentEl.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-group">
        <input type="month" class="input" id="report-month-picker" value="${escapeHtml(selectedMonth)}" />
        <select class="select" id="report-dept-filter">
          <option value="">All Departments</option>
          ${departments.map((d) => `<option value="${d.id}" ${String(d.id) === String(selectedDept) ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
        </select>
      </div>
    </div>

    <div class="summary-strip">
      <span class="summary-chip">Present: <strong>${totals.present}</strong></span>
      <span class="summary-chip">Late: <strong>${totals.late}</strong></span>
      <span class="summary-chip">Half Day: <strong>${totals.half_day}</strong></span>
      <span class="summary-chip">Absent: <strong>${totals.absent}</strong></span>
      <span class="summary-chip">On Leave: <strong>${totals.on_leave}</strong></span>
      <span class="summary-chip">Total Hours: <strong>${totals.total_hours}h</strong></span>
    </div>

    <section class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th class="text-center">Present</th>
              <th class="text-center">Late</th>
              <th class="text-center">Half Day</th>
              <th class="text-center">Absent</th>
              <th class="text-center">Leave</th>
              <th class="text-right">Hours</th>
              <th class="text-right">Rate</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('report-month-picker').addEventListener('change', (e) => {
    if (e.target.value) {
      selectedMonth = e.target.value;
      renderReportsView(ctx);
    }
  });

  document.getElementById('report-dept-filter').addEventListener('change', (e) => {
    selectedDept = e.target.value;
    renderReportsView(ctx);
  });
}
