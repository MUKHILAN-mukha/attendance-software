import { api } from '../api.js';
import { escapeHtml, formatReadableDate, formatShortDay } from '../utils.js';

export async function renderDashboardView(ctx) {
  ctx.setHeader('Dashboard', 'Snapshot for today');
  ctx.setActions(`
    <button class="btn btn-primary" id="dash-mark-btn">Mark Attendance</button>
  `);

  document.getElementById('dash-mark-btn').addEventListener('click', () => {
    ctx.navigate('attendance');
  });

  const data = await api.getDashboard();
  ctx.setHeader('Dashboard', formatReadableDate(data.date));
  ctx.updatePendingBadge(data.pending_leaves);

  const { employees, today, pending_leaves, department_count, trend } = data;
  const totalActive = employees.active || 1;

  const breakdownRows = [
    { label: 'Present', count: today.present, color: 'var(--present-bar)' },
    { label: 'Late', count: today.late, color: 'var(--late-bar)' },
    { label: 'Half Day', count: today.half_day, color: 'var(--half-bar)' },
    { label: 'On Leave', count: today.on_leave, color: 'var(--leave-bar)' },
    { label: 'Absent', count: today.absent, color: 'var(--absent-bar)' },
    { label: 'Unmarked', count: today.unmarked, color: '#d1d5db' }
  ];

  const maxTotal = Math.max(
    employees.active,
    ...trend.map((d) => d.present + d.late + d.half_day + d.on_leave + d.absent),
    1
  );

  const trendHtml = trend.length
    ? trend.map((day) => {
        const pct = (v) => `${Math.round((v / maxTotal) * 100)}%`;
        return `
          <div class="trend-col" title="${escapeHtml(day.date)}: ${day.present} present, ${day.late} late, ${day.absent} absent">
            <div class="trend-bar-stack">
              <div class="trend-seg absent" style="height:${pct(day.absent)}"></div>
              <div class="trend-seg on_leave" style="height:${pct(day.on_leave)}"></div>
              <div class="trend-seg half_day" style="height:${pct(day.half_day)}"></div>
              <div class="trend-seg late" style="height:${pct(day.late)}"></div>
              <div class="trend-seg present" style="height:${pct(day.present)}"></div>
            </div>
            <div class="trend-label">${escapeHtml(formatShortDay(day.date))}</div>
          </div>
        `;
      }).join('')
    : '<div class="empty-state">No attendance history yet.</div>';

  ctx.contentEl.innerHTML = `
    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Active Employees</div>
        <div class="stat-value mono">${employees.active}</div>
        <div class="stat-hint">${department_count} departments · ${employees.inactive} inactive</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Present Today</div>
        <div class="stat-value mono">${today.present + today.late}</div>
        <div class="stat-hint">${today.late} late · ${today.half_day} half day</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Attendance Rate</div>
        <div class="stat-value mono">${today.attendance_rate}%</div>
        <div class="stat-hint">${today.unmarked} unmarked remaining</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Pending Leaves</div>
        <div class="stat-value mono">${pending_leaves}</div>
        <div class="stat-hint">${today.on_leave} on leave today</div>
      </div>
    </div>

    <div class="two-col">
      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Recent 7-Day Attendance</h2>
          <button class="btn btn-sm" id="dash-view-report">Monthly Report</button>
        </div>
        <div class="card-body">
          <div class="trend-chart">${trendHtml}</div>
          <div class="legend">
            <span class="legend-item"><span class="legend-dot" style="background:var(--present-bar)"></span>Present</span>
            <span class="legend-item"><span class="legend-dot" style="background:var(--late-bar)"></span>Late</span>
            <span class="legend-item"><span class="legend-dot" style="background:var(--half-bar)"></span>Half Day</span>
            <span class="legend-item"><span class="legend-dot" style="background:var(--leave-bar)"></span>On Leave</span>
            <span class="legend-item"><span class="legend-dot" style="background:var(--absent-bar)"></span>Absent</span>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="card-title">Today's Breakdown</h2>
        </div>
        <div class="card-body">
          <div class="breakdown-list">
            ${breakdownRows.map((row) => `
              <div class="breakdown-row">
                <div class="breakdown-meta">
                  <span>${row.label}</span>
                  <span class="mono"><strong>${row.count}</strong></span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width:${Math.round((row.count / totalActive) * 100)}%; background:${row.color}"></div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      </section>
    </div>
  `;

  document.getElementById('dash-view-report').addEventListener('click', () => {
    ctx.navigate('reports');
  });
}
