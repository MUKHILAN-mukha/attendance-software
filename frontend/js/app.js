import { api, setUnauthorizedHandler } from './api.js';
import { showToast } from './components/toast.js';
import { renderAuthView } from './views/authView.js';
import { renderDashboardView } from './views/dashboardView.js';
import { renderAttendanceView } from './views/attendanceView.js';
import { renderEmployeesView } from './views/employeesView.js';
import { renderLeavesView } from './views/leavesView.js';
import { renderReportsView } from './views/reportsView.js';
import { renderUsersView } from './views/usersView.js';
import { renderSettingsView } from './views/settingsView.js';

const views = {
  dashboard: renderDashboardView,
  attendance: renderAttendanceView,
  employees: renderEmployeesView,
  leaves: renderLeavesView,
  reports: renderReportsView,
  users: renderUsersView,
  settings: renderSettingsView
};

let currentUser = null;
let currentTenant = null;
let currentCompany = {
  id: '',
  name: 'My Company',
  company_name: 'My Company',
  slug: '',
  work_start_time: '09:00',
  work_end_time: '17:30',
  grace_minutes: 15
};

const authRootEl = document.getElementById('auth-root');
const appShellEl = document.getElementById('app-shell');
const contentEl = document.getElementById('app-content');
const titleEl = document.getElementById('page-title');
const subtitleEl = document.getElementById('page-subtitle');
const actionsEl = document.getElementById('topbar-actions');
const sidebarEl = document.getElementById('sidebar');
const backdropEl = document.getElementById('sidebar-backdrop');
const pendingBadgeEl = document.getElementById('nav-pending-leaves');

function hasPerm(perm) {
  if (!currentUser) return false;
  if (currentUser.role === 'owner' || currentUser.role === 'admin') return true;
  return Array.isArray(currentUser.permissions) && currentUser.permissions.includes(perm);
}

function getFirstAllowedView() {
  const order = ['dashboard', 'attendance', 'employees', 'leaves', 'reports', 'users', 'settings'];
  return order.find((v) => hasPerm(v)) || null;
}

function setCompany(company) {
  currentCompany = {
    ...company,
    company_name: company.company_name || company.name
  };
  const name = currentCompany.company_name;
  document.getElementById('sidebar-company-name').textContent = name;
  document.getElementById('sidebar-org-slug').textContent = currentCompany.slug || 'Attendance & HR';
  document.getElementById('brand-mark').textContent = (name || 'A').charAt(0).toUpperCase();
  document.getElementById('sidebar-shift-hours').textContent = `${currentCompany.work_start_time} – ${currentCompany.work_end_time}`;
  document.title = `${name} · Attendance Manager`;
}

function applyUserToSidebar() {
  document.getElementById('sidebar-user-name').textContent = currentUser ? currentUser.full_name : '—';
  document.getElementById('sidebar-user-role').textContent = currentUser ? currentUser.role : '—';

  document.querySelectorAll('.nav-item[data-perm]').forEach((el) => {
    el.classList.toggle('hidden', !hasPerm(el.dataset.perm));
  });
}

function updatePendingBadge(count) {
  if (count > 0 && hasPerm('leaves')) {
    pendingBadgeEl.textContent = count;
    pendingBadgeEl.classList.remove('hidden');
  } else {
    pendingBadgeEl.classList.add('hidden');
  }
}

function closeMobileSidebar() {
  sidebarEl.classList.remove('open');
  backdropEl.classList.add('hidden');
}

function showLoginScreen() {
  currentUser = null;
  pendingBadgeEl.classList.add('hidden');
  renderAuthView({
    tenant: currentTenant,
    onAuthenticated: async ({ user, organization }) => {
      currentUser = user;
      setCompany(organization);
      authRootEl.classList.add('hidden');
      appShellEl.classList.remove('hidden');
      applyUserToSidebar();
      const target = getFirstAllowedView();
      if (target) window.location.hash = `#${target}`;
      await renderCurrentRoute();
    }
  });
}

const ctx = {
  contentEl,
  setHeader(title, subtitle = '') {
    titleEl.textContent = title;
    subtitleEl.textContent = subtitle;
  },
  setActions(html) {
    actionsEl.innerHTML = html;
  },
  getUser() {
    return currentUser;
  },
  getCompany() {
    return currentCompany;
  },
  setCompany,
  updatePendingBadge,
  hasPerm,
  navigate(viewName) {
    if (!views[viewName] || !hasPerm(viewName)) return;
    window.location.hash = `#${viewName}`;
  }
};

async function renderCurrentRoute() {
  if (!currentUser) {
    showLoginScreen();
    return;
  }

  const hash = (window.location.hash || '').replace('#', '');
  let viewName = views[hash] ? hash : getFirstAllowedView();

  if (!viewName) {
    ctx.setHeader('No Access', 'Contact your administrator');
    ctx.setActions('');
    contentEl.innerHTML = '<div class="empty-state">Your account currently has no service permissions enabled.</div>';
    return;
  }

  if (!hasPerm(viewName)) {
    viewName = getFirstAllowedView();
    if (!viewName) {
      contentEl.innerHTML = '<div class="empty-state">Access denied.</div>';
      return;
    }
    window.location.hash = `#${viewName}`;
    return;
  }

  document.querySelectorAll('.nav-item').forEach((el) => {
    el.classList.toggle('active', el.dataset.view === viewName);
  });

  closeMobileSidebar();
  contentEl.innerHTML = '<div class="loading-state">Loading…</div>';

  try {
    await views[viewName](ctx);
  } catch (err) {
    console.error(err);
    contentEl.innerHTML = `<div class="empty-state">Failed to load view: ${err.message}</div>`;
    showToast(err.message, 'error');
  }
}

async function init() {
  setUnauthorizedHandler(() => showLoginScreen());

  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    sidebarEl.classList.toggle('open');
    backdropEl.classList.toggle('hidden');
  });
  backdropEl.addEventListener('click', closeMobileSidebar);

  document.getElementById('logout-btn').addEventListener('click', async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    showToast('Signed out.');
    showLoginScreen();
  });

  window.addEventListener('hashchange', renderCurrentRoute);

  // 1. Handle single-use session handoff from root portal -> <slug>.localhost
  if (window.location.hash.startsWith('#handoff=')) {
    const token = decodeURIComponent(window.location.hash.slice('#handoff='.length));
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    try {
      const { user, organization } = await api.consumeHandoff(token);
      currentTenant = { mode: 'tenant', slug: organization.slug, organization };
      currentUser = user;
      setCompany(organization);
      authRootEl.classList.add('hidden');
      appShellEl.classList.remove('hidden');
      applyUserToSidebar();
      const target = getFirstAllowedView();
      if (target) window.location.hash = `#${target}`;
      renderCurrentRoute();
      return;
    } catch (err) {
      showToast(err.message, 'error');
    }
  }

  // 2. Resolve subdomain tenant context
  try {
    currentTenant = await api.getTenant();
  } catch (err) {
    // 404 for unknown subdomain returns structured JSON via fetch; parse cleanly
    const res = await fetch('/api/auth/tenant', { credentials: 'same-origin' });
    currentTenant = await res.json().catch(() => ({ mode: 'root' }));
  }

  if (currentTenant && currentTenant.not_found) {
    showLoginScreen();
    return;
  }

  try {
    const { user, organization } = await api.me();
    currentUser = user;
    setCompany(organization);
    authRootEl.classList.add('hidden');
    appShellEl.classList.remove('hidden');
    applyUserToSidebar();
    renderCurrentRoute();
  } catch {
    showLoginScreen();
  }
}

init();
