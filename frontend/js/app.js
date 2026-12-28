import { api } from './api.js';
import { showToast } from './components/toast.js';
import { renderDashboardView } from './views/dashboardView.js';
import { renderAttendanceView } from './views/attendanceView.js';
import { renderEmployeesView } from './views/employeesView.js';
import { renderLeavesView } from './views/leavesView.js';
import { renderReportsView } from './views/reportsView.js';
import { renderSettingsView } from './views/settingsView.js';

const views = {
  dashboard: renderDashboardView,
  attendance: renderAttendanceView,
  employees: renderEmployeesView,
  leaves: renderLeavesView,
  reports: renderReportsView,
  settings: renderSettingsView
};

let currentCompany = {
  company_name: 'My Company',
  work_start_time: '09:00',
  work_end_time: '17:30',
  grace_minutes: 15
};

const contentEl = document.getElementById('app-content');
const titleEl = document.getElementById('page-title');
const subtitleEl = document.getElementById('page-subtitle');
const actionsEl = document.getElementById('topbar-actions');
const sidebarEl = document.getElementById('sidebar');
const backdropEl = document.getElementById('sidebar-backdrop');
const pendingBadgeEl = document.getElementById('nav-pending-leaves');

function setCompany(company) {
  currentCompany = company;
  document.getElementById('sidebar-company-name').textContent = company.company_name;
  document.getElementById('sidebar-shift-hours').textContent = `${company.work_start_time} – ${company.work_end_time}`;
  document.title = `${company.company_name} · Attendance Manager`;
}

function updatePendingBadge(count) {
  if (count > 0) {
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

const ctx = {
  contentEl,
  setHeader(title, subtitle = '') {
    titleEl.textContent = title;
    subtitleEl.textContent = subtitle;
  },
  setActions(html) {
    actionsEl.innerHTML = html;
  },
  getCompany() {
    return currentCompany;
  },
  setCompany,
  updatePendingBadge,
  navigate(viewName) {
    if (!views[viewName]) return;
    window.location.hash = `#${viewName}`;
  }
};

async function renderCurrentRoute() {
  const hash = (window.location.hash || '#dashboard').replace('#', '');
  const viewName = views[hash] ? hash : 'dashboard';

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
  document.getElementById('mobile-menu-btn').addEventListener('click', () => {
    sidebarEl.classList.toggle('open');
    backdropEl.classList.toggle('hidden');
  });
  backdropEl.addEventListener('click', closeMobileSidebar);

  window.addEventListener('hashchange', renderCurrentRoute);

  try {
    const company = await api.getCompany();
    setCompany(company);
  } catch (err) {
    showToast('Could not connect to server.', 'error');
  }

  renderCurrentRoute();
}

init();
