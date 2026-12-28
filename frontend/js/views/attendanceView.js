import { api } from '../api.js';
import { escapeHtml, getTodayString, formatReadableDate, statusLabel } from '../utils.js';
import { showToast } from '../components/toast.js';

let selectedDate = getTodayString();
let selectedDept = '';

export async function renderAttendanceView(ctx) {
  ctx.setHeader('Attendance', formatReadableDate(selectedDate));
  ctx.setActions(`
    <button class="btn" id="att-bulk-present">Mark Unmarked Present</button>
  `);

  const [departments, payload] = await Promise.all([
    api.getDepartments(),
    api.getAttendance(selectedDate, selectedDept)
  ]);

  const company = ctx.getCompany();
  const { summary, records } = payload;

  const statuses = [
    { key: 'present', short: 'P', title: 'Present' },
    { key: 'late', short: 'L', title: 'Late' },
    { key: 'half_day', short: 'H', title: 'Half Day' },
    { key: 'absent', short: 'A', title: 'Absent' },
    { key: 'on_leave', short: 'OL', title: 'On Leave' }
  ];

  const rowsHtml = records.length
    ? records.map((r) => `
        <tr data-emp-id="${r.employee_id}">
          <td>
            <div class="cell-primary">${escapeHtml(r.full_name)}</div>
            <div class="cell-secondary">${escapeHtml(r.employee_code)}${r.department_name ? ` · ${escapeHtml(r.department_name)}` : ''}</div>
          </td>
          <td>
            <div class="status-pills">
              ${statuses.map((s) => `
                <button
                  type="button"
                  class="status-btn ${r.status === s.key ? `active-${s.key}` : ''}"
                  data-action="status"
                  data-status="${s.key}"
                  title="${s.title}"
                >${s.short}</button>
              `).join('')}
            </div>
          </td>
          <td>
            <input type="time" class="input time-input" data-field="check_in" value="${escapeHtml(r.check_in || '')}" ${r.status === 'absent' || r.status === 'on_leave' ? 'disabled' : ''} />
          </td>
          <td>
            <input type="time" class="input time-input" data-field="check_out" value="${escapeHtml(r.check_out || '')}" ${r.status === 'absent' || r.status === 'on_leave' ? 'disabled' : ''} />
          </td>
          <td class="mono">${r.work_hours !== null && r.work_hours !== undefined ? `${r.work_hours}h` : '—'}</td>
          <td>
            <input type="text" class="input notes-input" data-field="notes" placeholder="Note…" value="${escapeHtml(r.notes || '')}" />
          </td>
          <td class="text-right">
            <span class="badge badge-${r.status || 'unmarked'}">${statusLabel(r.status)}</span>
          </td>
        </tr>
      `).join('')
    : `<tr><td colspan="7" class="empty-state">No active employees found.</td></tr>`;

  ctx.contentEl.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-group">
        <input type="date" class="input" id="att-date-picker" value="${escapeHtml(selectedDate)}" />
        <button class="btn btn-sm" id="att-today-btn">Today</button>
        <select class="select" id="att-dept-filter">
          <option value="">All Departments</option>
          ${departments.map((d) => `<option value="${d.id}" ${String(d.id) === String(selectedDept) ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
        </select>
      </div>
      <div class="toolbar-group">
        <span class="cell-secondary">Shift: ${escapeHtml(company.work_start_time)}–${escapeHtml(company.work_end_time)} (+${company.grace_minutes}m grace)</span>
      </div>
    </div>

    <div class="summary-strip">
      <span class="summary-chip">Present: <strong>${summary.present}</strong></span>
      <span class="summary-chip">Late: <strong>${summary.late}</strong></span>
      <span class="summary-chip">Half Day: <strong>${summary.half_day}</strong></span>
      <span class="summary-chip">On Leave: <strong>${summary.on_leave}</strong></span>
      <span class="summary-chip">Absent: <strong>${summary.absent}</strong></span>
      <span class="summary-chip">Marked: <strong>${summary.marked}</strong></span>
    </div>

    <section class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Mark</th>
              <th>Check In</th>
              <th>Check Out</th>
              <th>Hours</th>
              <th>Notes</th>
              <th class="text-right">Status</th>
            </tr>
          </thead>
          <tbody id="att-tbody">${rowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('att-date-picker').addEventListener('change', (e) => {
    if (e.target.value) {
      selectedDate = e.target.value;
      renderAttendanceView(ctx);
    }
  });

  document.getElementById('att-today-btn').addEventListener('click', () => {
    selectedDate = getTodayString();
    renderAttendanceView(ctx);
  });

  document.getElementById('att-dept-filter').addEventListener('change', (e) => {
    selectedDept = e.target.value;
    renderAttendanceView(ctx);
  });

  document.getElementById('att-bulk-present').addEventListener('click', async () => {
    try {
      const result = await api.bulkMarkAttendance({
        date: selectedDate,
        status: 'present',
        only_unmarked: true
      });
      showToast(result.updated_count ? `Marked ${result.updated_count} employee(s) present.` : 'Everyone is already marked.');
      renderAttendanceView(ctx);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  const saveRow = async (tr, overrideStatus = null) => {
    const employee_id = Number(tr.dataset.empId);
    const checkInInput = tr.querySelector('[data-field="check_in"]');
    const checkOutInput = tr.querySelector('[data-field="check_out"]');
    const notesInput = tr.querySelector('[data-field="notes"]');
    const existingRecord = records.find((x) => x.employee_id === employee_id) || {};
    const status = overrideStatus || existingRecord.status || 'present';

    let check_in = checkInInput.value || null;
    let check_out = checkOutInput.value || null;

    if (overrideStatus === 'present' && !check_in) {
      check_in = company.work_start_time;
      check_out = check_out || company.work_end_time;
    }

    if (status === 'absent' || status === 'on_leave') {
      check_in = null;
      check_out = null;
    }

    try {
      await api.markAttendance({
        employee_id,
        date: selectedDate,
        status,
        check_in,
        check_out,
        notes: notesInput.value
      });
      showToast(`Saved ${existingRecord.full_name || 'attendance'}.`);
      renderAttendanceView(ctx);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  document.getElementById('att-tbody').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="status"]');
    if (!btn) return;
    const tr = btn.closest('tr');
    saveRow(tr, btn.dataset.status);
  });

  document.getElementById('att-tbody').addEventListener('change', (e) => {
    if (!e.target.dataset.field) return;
    const tr = e.target.closest('tr');
    saveRow(tr);
  });
}
