import { api } from '../api.js';
import { escapeHtml, getTodayString, statusLabel } from '../utils.js';
import { openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

let filterStatus = '';

export async function renderLeavesView(ctx) {
  ctx.setHeader('Leaves', 'Requests and approvals (approved leaves auto-sync to attendance)');
  ctx.setActions(`
    <button class="btn btn-primary" id="leave-add-btn">+ Record Leave</button>
  `);

  const [employees, leaves] = await Promise.all([
    api.getEmployees({ status: 'active' }),
    api.getLeaves({ status: filterStatus })
  ]);

  const pendingCount = leaves.filter((l) => l.status === 'pending').length;
  if (!filterStatus) ctx.updatePendingBadge(pendingCount);

  document.getElementById('leave-add-btn').addEventListener('click', () => {
    openLeaveModal({ employees, onSaved: () => renderLeavesView(ctx) });
  });

  const rowsHtml = leaves.length
    ? leaves.map((l) => `
        <tr>
          <td>
            <div class="cell-primary">${escapeHtml(l.full_name)}</div>
            <div class="cell-secondary">${escapeHtml(l.employee_code)}${l.department_name ? ` · ${escapeHtml(l.department_name)}` : ''}</div>
          </td>
          <td style="text-transform:capitalize">${escapeHtml(l.leave_type)}</td>
          <td class="mono">${escapeHtml(l.start_date)} → ${escapeHtml(l.end_date)}</td>
          <td class="mono">${l.days}d</td>
          <td>${escapeHtml(l.reason || '—')}</td>
          <td><span class="badge badge-${l.status}">${statusLabel(l.status)}</span></td>
          <td class="text-right">
            ${l.status === 'pending' ? `
              <button class="btn btn-xs" data-action="approve" data-id="${l.id}">Approve</button>
              <button class="btn btn-xs" data-action="reject" data-id="${l.id}">Reject</button>
            ` : ''}
            <button class="btn btn-xs btn-danger" data-action="delete" data-id="${l.id}">Delete</button>
          </td>
        </tr>
      `).join('')
    : `<tr><td colspan="7" class="empty-state">No leave records found.</td></tr>`;

  ctx.contentEl.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-group">
        <select class="select" id="leave-status-filter">
          <option value="" ${filterStatus === '' ? 'selected' : ''}>All Statuses</option>
          <option value="pending" ${filterStatus === 'pending' ? 'selected' : ''}>Pending</option>
          <option value="approved" ${filterStatus === 'approved' ? 'selected' : ''}>Approved</option>
          <option value="rejected" ${filterStatus === 'rejected' ? 'selected' : ''}>Rejected</option>
        </select>
      </div>
      <div class="cell-secondary">${leaves.length} request(s)</div>
    </div>

    <section class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Type</th>
              <th>Dates</th>
              <th>Days</th>
              <th>Reason</th>
              <th>Status</th>
              <th class="text-right">Actions</th>
            </tr>
          </thead>
          <tbody id="leave-tbody">${rowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('leave-status-filter').addEventListener('change', (e) => {
    filterStatus = e.target.value;
    renderLeavesView(ctx);
  });

  document.getElementById('leave-tbody').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const action = btn.dataset.action;

    try {
      if (action === 'approve') {
        await api.updateLeaveStatus(id, 'approved');
        showToast('Leave approved and synced to attendance.');
      } else if (action === 'reject') {
        await api.updateLeaveStatus(id, 'rejected');
        showToast('Leave rejected.');
      } else if (action === 'delete') {
        if (!window.confirm('Delete this leave record?')) return;
        await api.deleteLeave(id);
        showToast('Leave record deleted.');
      }
      renderLeavesView(ctx);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

function openLeaveModal({ employees, onSaved }) {
  const today = getTodayString();
  const bodyHtml = `
    <form id="leave-form" class="form-grid">
      <div class="form-field full">
        <label>Employee *</label>
        <select class="select" name="employee_id" required>
          <option value="">Select employee…</option>
          ${employees.map((e) => `<option value="${e.id}">${escapeHtml(e.full_name)} (${escapeHtml(e.employee_code)})</option>`).join('')}
        </select>
      </div>
      <div class="form-field">
        <label>Leave Type *</label>
        <select class="select" name="leave_type" required>
          <option value="casual">Casual</option>
          <option value="sick">Sick</option>
          <option value="paid">Paid</option>
          <option value="unpaid">Unpaid</option>
        </select>
      </div>
      <div class="form-field">
        <label>Initial Status</label>
        <select class="select" name="status">
          <option value="pending">Pending</option>
          <option value="approved">Approved (syncs attendance)</option>
        </select>
      </div>
      <div class="form-field">
        <label>Start Date *</label>
        <input class="input" type="date" name="start_date" required value="${today}" />
      </div>
      <div class="form-field">
        <label>End Date *</label>
        <input class="input" type="date" name="end_date" required value="${today}" />
      </div>
      <div class="form-field full">
        <label>Reason</label>
        <textarea class="textarea" name="reason" placeholder="Optional note…"></textarea>
      </div>
    </form>
  `;

  const footerHtml = `
    <button class="btn" id="modal-cancel-btn">Cancel</button>
    <button class="btn btn-primary" id="modal-save-btn">Save Leave</button>
  `;

  openModal({
    title: 'Record Leave Request',
    bodyHtml,
    footerHtml,
    onMount: (root, close) => {
      root.querySelector('#modal-cancel-btn').addEventListener('click', close);
      root.querySelector('#modal-save-btn').addEventListener('click', async () => {
        const form = root.querySelector('#leave-form');
        if (!form.reportValidity()) return;
        const payload = Object.fromEntries(new FormData(form).entries());
        try {
          await api.createLeave(payload);
          showToast('Leave request saved.');
          close();
          onSaved();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}
