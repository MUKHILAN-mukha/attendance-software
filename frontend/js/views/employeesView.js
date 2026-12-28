import { api } from '../api.js';
import { escapeHtml, getTodayString, statusLabel } from '../utils.js';
import { openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

let searchTerm = '';
let filterDept = '';
let filterStatus = 'active';

export async function renderEmployeesView(ctx) {
  ctx.setHeader('Employees', 'Manage team directory');
  ctx.setActions(`
    <button class="btn btn-primary" id="emp-add-btn">+ Add Employee</button>
  `);

  const [departments, employees] = await Promise.all([
    api.getDepartments(),
    api.getEmployees({ search: searchTerm, department_id: filterDept, status: filterStatus })
  ]);

  document.getElementById('emp-add-btn').addEventListener('click', async () => {
    const { employee_code } = await api.getNextEmployeeCode();
    openEmployeeModal({ departments, defaultCode: employee_code, onSaved: () => renderEmployeesView(ctx) });
  });

  const rowsHtml = employees.length
    ? employees.map((e) => `
        <tr>
          <td>
            <div class="cell-primary">${escapeHtml(e.full_name)}</div>
            <div class="cell-secondary">${escapeHtml(e.employee_code)}${e.email ? ` · ${escapeHtml(e.email)}` : ''}</div>
          </td>
          <td>${escapeHtml(e.department_name || '—')}</td>
          <td>${escapeHtml(e.designation || '—')}</td>
          <td class="mono">${escapeHtml(e.join_date)}</td>
          <td><span class="badge badge-${e.status}">${statusLabel(e.status)}</span></td>
          <td class="text-right">
            <button class="btn btn-xs" data-action="edit" data-id="${e.id}">Edit</button>
            <button class="btn btn-xs btn-danger" data-action="delete" data-id="${e.id}" data-name="${escapeHtml(e.full_name)}">Delete</button>
          </td>
        </tr>
      `).join('')
    : `<tr><td colspan="6" class="empty-state">No employees match your filter.</td></tr>`;

  ctx.contentEl.innerHTML = `
    <div class="toolbar">
      <div class="toolbar-group">
        <input type="search" class="input" id="emp-search" placeholder="Search name, code, email…" value="${escapeHtml(searchTerm)}" style="min-width:230px" />
        <select class="select" id="emp-dept-filter">
          <option value="">All Departments</option>
          ${departments.map((d) => `<option value="${d.id}" ${String(d.id) === String(filterDept) ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
        </select>
        <select class="select" id="emp-status-filter">
          <option value="active" ${filterStatus === 'active' ? 'selected' : ''}>Active</option>
          <option value="inactive" ${filterStatus === 'inactive' ? 'selected' : ''}>Inactive</option>
          <option value="" ${filterStatus === '' ? 'selected' : ''}>All Statuses</option>
        </select>
      </div>
      <div class="cell-secondary">${employees.length} employee(s)</div>
    </div>

    <section class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>Department</th>
              <th>Designation</th>
              <th>Joined</th>
              <th>Status</th>
              <th class="text-right">Actions</th>
            </tr>
          </thead>
          <tbody id="emp-tbody">${rowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;

  let debounceTimer;
  document.getElementById('emp-search').addEventListener('input', (e) => {
    clearTimeout(debounceTimer);
    searchTerm = e.target.value;
    debounceTimer = setTimeout(() => renderEmployeesView(ctx), 220);
  });

  document.getElementById('emp-dept-filter').addEventListener('change', (e) => {
    filterDept = e.target.value;
    renderEmployeesView(ctx);
  });

  document.getElementById('emp-status-filter').addEventListener('change', (e) => {
    filterStatus = e.target.value;
    renderEmployeesView(ctx);
  });

  document.getElementById('emp-tbody').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = Number(btn.dataset.id);

    if (btn.dataset.action === 'edit') {
      const emp = employees.find((x) => x.id === id);
      if (emp) openEmployeeModal({ departments, employee: emp, onSaved: () => renderEmployeesView(ctx) });
    } else if (btn.dataset.action === 'delete') {
      const ok = window.confirm(`Delete ${btn.dataset.name}? This also removes their attendance and leave records.`);
      if (!ok) return;
      try {
        await api.deleteEmployee(id);
        showToast('Employee deleted.');
        renderEmployeesView(ctx);
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });
}

function openEmployeeModal({ departments, employee = null, defaultCode = '', onSaved }) {
  const isEdit = Boolean(employee);
  const bodyHtml = `
    <form id="employee-form" class="form-grid">
      <div class="form-field">
        <label>Employee Code *</label>
        <input class="input" name="employee_code" required value="${escapeHtml(employee ? employee.employee_code : defaultCode)}" />
      </div>
      <div class="form-field">
        <label>Join Date *</label>
        <input class="input" type="date" name="join_date" required value="${escapeHtml(employee ? employee.join_date : getTodayString())}" />
      </div>
      <div class="form-field full">
        <label>Full Name *</label>
        <input class="input" name="full_name" required value="${escapeHtml(employee ? employee.full_name : '')}" placeholder="e.g. Aarav Mehta" />
      </div>
      <div class="form-field">
        <label>Email</label>
        <input class="input" type="email" name="email" value="${escapeHtml(employee ? employee.email : '')}" placeholder="name@company.com" />
      </div>
      <div class="form-field">
        <label>Phone</label>
        <input class="input" name="phone" value="${escapeHtml(employee ? employee.phone : '')}" placeholder="Optional" />
      </div>
      <div class="form-field">
        <label>Department</label>
        <select class="select" name="department_id">
          <option value="">None</option>
          ${departments.map((d) => `<option value="${d.id}" ${employee && employee.department_id === d.id ? 'selected' : ''}>${escapeHtml(d.name)}</option>`).join('')}
        </select>
      </div>
      <div class="form-field">
        <label>Designation</label>
        <input class="input" name="designation" value="${escapeHtml(employee ? employee.designation : '')}" placeholder="e.g. Software Engineer" />
      </div>
      <div class="form-field full">
        <label>Status</label>
        <select class="select" name="status">
          <option value="active" ${!employee || employee.status === 'active' ? 'selected' : ''}>Active</option>
          <option value="inactive" ${employee && employee.status === 'inactive' ? 'selected' : ''}>Inactive</option>
        </select>
      </div>
    </form>
  `;

  const footerHtml = `
    <button class="btn" id="modal-cancel-btn">Cancel</button>
    <button class="btn btn-primary" id="modal-save-btn">${isEdit ? 'Save Changes' : 'Add Employee'}</button>
  `;

  openModal({
    title: isEdit ? 'Edit Employee' : 'Add Employee',
    bodyHtml,
    footerHtml,
    onMount: (root, close) => {
      root.querySelector('#modal-cancel-btn').addEventListener('click', close);
      root.querySelector('#modal-save-btn').addEventListener('click', async () => {
        const form = root.querySelector('#employee-form');
        if (!form.reportValidity()) return;

        const fd = new FormData(form);
        const payload = Object.fromEntries(fd.entries());
        try {
          if (isEdit) {
            await api.updateEmployee(employee.id, payload);
            showToast('Employee updated.');
          } else {
            await api.createEmployee(payload);
            showToast('Employee added.');
          }
          close();
          onSaved();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    }
  });
}
