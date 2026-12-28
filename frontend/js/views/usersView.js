import { api } from '../api.js';
import { escapeHtml } from '../utils.js';
import { openModal } from '../components/modal.js';
import { showToast } from '../components/toast.js';

export async function renderUsersView(ctx) {
  ctx.setHeader('Users & Access', 'Manage admins, regular users, and service permissions');
  ctx.setActions(`
    <button class="btn btn-primary" id="user-add-btn">+ Add User</button>
  `);

  const [users, permMeta] = await Promise.all([
    api.getUsers(),
    api.getPermissions()
  ]);

  const currentUser = ctx.getUser();

  document.getElementById('user-add-btn').addEventListener('click', () => {
    openUserModal({ permMeta, onSaved: () => renderUsersView(ctx) });
  });

  const rowsHtml = users.length
    ? users.map((u) => {
        const isFull = u.role === 'owner' || u.role === 'admin';
        const permDisplay = isFull
          ? '<span class="perm-tag">All services</span>'
          : (u.permissions.length
              ? u.permissions.map((p) => `<span class="perm-tag">${escapeHtml(p)}</span>`).join('')
              : '<span class="cell-secondary">None</span>');

        const canEdit = u.role !== 'owner' || u.id === currentUser.id;
        const canDelete = u.role !== 'owner' && u.id !== currentUser.id;

        return `
          <tr>
            <td>
              <div class="cell-primary">${escapeHtml(u.full_name)} ${u.id === currentUser.id ? '<span class="cell-secondary">(you)</span>' : ''}</div>
              <div class="cell-secondary">${escapeHtml(u.email)}</div>
            </td>
            <td><span class="badge badge-${u.role}">${escapeHtml(u.role)}</span></td>
            <td><div class="perm-tags">${permDisplay}</div></td>
            <td><span class="badge badge-${u.is_active ? 'active' : 'inactive'}">${u.is_active ? 'Active' : 'Disabled'}</span></td>
            <td class="text-right">
              ${canEdit ? `<button class="btn btn-xs" data-action="edit" data-id="${escapeHtml(u.id)}">Edit</button>` : ''}
              ${canDelete ? `<button class="btn btn-xs btn-danger" data-action="delete" data-id="${escapeHtml(u.id)}" data-name="${escapeHtml(u.full_name)}">Delete</button>` : ''}
            </td>
          </tr>
        `;
      }).join('')
    : `<tr><td colspan="5" class="empty-state">No users found.</td></tr>`;

  ctx.contentEl.innerHTML = `
    <section class="card">
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Role</th>
              <th>Service Access</th>
              <th>Status</th>
              <th class="text-right">Actions</th>
            </tr>
          </thead>
          <tbody id="users-tbody">${rowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;

  document.getElementById('users-tbody').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;

    if (btn.dataset.action === 'edit') {
      const target = users.find((x) => x.id === id);
      if (target) openUserModal({ permMeta, user: target, onSaved: () => renderUsersView(ctx) });
    } else if (btn.dataset.action === 'delete') {
      if (!window.confirm(`Delete user "${btn.dataset.name}"? Their active sessions will be revoked.`)) return;
      try {
        await api.deleteUser(id);
        showToast('User deleted.');
        renderUsersView(ctx);
      } catch (err) {
        showToast(err.message, 'error');
      }
    }
  });
}

function openUserModal({ permMeta, user = null, onSaved }) {
  const isEdit = Boolean(user);
  const isOwner = user && user.role === 'owner';
  const selectedRole = user ? user.role : 'user';
  const selectedPerms = new Set(user ? user.permissions : ['dashboard', 'attendance']);

  const bodyHtml = `
    <form id="user-form" class="form-grid">
      <div class="form-field full">
        <label>Full Name *</label>
        <input class="input" name="full_name" required value="${escapeHtml(user ? user.full_name : '')}" placeholder="e.g. Jordan Lee" />
      </div>
      ${!isEdit ? `
        <div class="form-field full">
          <label>Email *</label>
          <input class="input" type="email" name="email" required placeholder="user@company.com" />
        </div>
      ` : ''}
      <div class="form-field">
        <label>${isEdit ? 'New Password (optional)' : 'Password *'}</label>
        <input class="input" type="password" name="password" ${isEdit ? '' : 'required'} minlength="6" placeholder="${isEdit ? 'Leave blank to keep' : 'Min 6 characters'}" />
      </div>
      <div class="form-field">
        <label>Role</label>
        <select class="select" name="role" id="user-role-select" ${isOwner ? 'disabled' : ''}>
          ${isOwner ? `<option value="owner" selected>Owner</option>` : ''}
          <option value="user" ${selectedRole === 'user' ? 'selected' : ''}>Regular User</option>
          <option value="admin" ${selectedRole === 'admin' ? 'selected' : ''}>Admin</option>
        </select>
      </div>
      ${isEdit && !isOwner ? `
        <div class="form-field full">
          <label>Account Status</label>
          <select class="select" name="is_active">
            <option value="true" ${user.is_active ? 'selected' : ''}>Active</option>
            <option value="false" ${!user.is_active ? 'selected' : ''}>Disabled (revokes sessions)</option>
          </select>
        </div>
      ` : ''}
      <div class="form-field full" id="perm-section">
        <label>Customized Service Access</label>
        <div class="cell-secondary" id="perm-admin-note" style="margin-bottom:6px">
          Admins and owners automatically have access to all services.
        </div>
        <div class="perm-grid" id="perm-checkboxes">
          ${permMeta.map((p) => `
            <label class="perm-item">
              <input type="checkbox" name="perm" value="${escapeHtml(p.key)}" ${selectedPerms.has(p.key) ? 'checked' : ''} />
              <div>
                <div class="perm-item-label">${escapeHtml(p.label)}</div>
                <div class="perm-item-desc">${escapeHtml(p.description)}</div>
              </div>
            </label>
          `).join('')}
        </div>
      </div>
    </form>
  `;

  const footerHtml = `
    <button class="btn" id="modal-cancel-btn">Cancel</button>
    <button class="btn btn-primary" id="modal-save-btn">${isEdit ? 'Save Changes' : 'Create User'}</button>
  `;

  openModal({
    title: isEdit ? 'Edit User & Access' : 'Add User',
    bodyHtml,
    footerHtml,
    onMount: (root, close) => {
      const roleSelect = root.querySelector('#user-role-select');
      const permGrid = root.querySelector('#perm-checkboxes');
      const adminNote = root.querySelector('#perm-admin-note');

      const syncPermVisibility = () => {
        const r = isOwner ? 'owner' : roleSelect.value;
        const isFull = r === 'owner' || r === 'admin';
        permGrid.style.opacity = isFull ? '0.45' : '1';
        permGrid.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
          cb.disabled = isFull;
        });
        adminNote.classList.toggle('hidden', !isFull);
      };

      syncPermVisibility();
      roleSelect.addEventListener('change', syncPermVisibility);
      root.querySelector('#modal-cancel-btn').addEventListener('click', close);

      root.querySelector('#modal-save-btn').addEventListener('click', async () => {
        const form = root.querySelector('#user-form');
        if (!form.reportValidity()) return;

        const fd = new FormData(form);
        const role = isOwner ? 'owner' : fd.get('role');
        const permissions = Array.from(permGrid.querySelectorAll('input[type="checkbox"]:checked')).map((cb) => cb.value);

        const payload = {
          full_name: fd.get('full_name'),
          role,
          permissions
        };

        const pw = fd.get('password');
        if (pw) payload.password = pw;
        if (!isEdit) payload.email = fd.get('email');
        if (isEdit && !isOwner) payload.is_active = fd.get('is_active') === 'true';

        try {
          if (isEdit) {
            await api.updateUser(user.id, payload);
            showToast('User updated.');
          } else {
            await api.createUser(payload);
            showToast('User created.');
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
