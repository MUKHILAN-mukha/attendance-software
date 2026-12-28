let unauthorizedHandler = null;

export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function request(url, options = {}) {
  const config = {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  };

  if (config.body && typeof config.body !== 'string') {
    config.body = JSON.stringify(config.body);
  }

  const response = await fetch(url, config);
  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && unauthorizedHandler && !url.startsWith('/api/auth/')) {
    unauthorizedHandler();
  }

  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status})`);
  }
  return data;
}

export const api = {
  // Auth & Tenant
  getTenant: () => request('/api/auth/tenant'),
  consumeHandoff: (token) => request('/api/auth/handoff', { method: 'POST', body: { token } }),
  me: () => request('/api/auth/me'),
  login: (payload) => request('/api/auth/login', { method: 'POST', body: payload }),
  register: (payload) => request('/api/auth/register', { method: 'POST', body: payload }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  // Users & Permissions
  getPermissions: () => request('/api/users/permissions'),
  getUsers: () => request('/api/users'),
  createUser: (payload) => request('/api/users', { method: 'POST', body: payload }),
  updateUser: (id, payload) => request(`/api/users/${id}`, { method: 'PUT', body: payload }),
  deleteUser: (id) => request(`/api/users/${id}`, { method: 'DELETE' }),

  // Organization Settings
  getCompany: () => request('/api/company'),
  updateCompany: (payload) => request('/api/company', { method: 'PUT', body: payload }),

  // Departments
  getDepartments: () => request('/api/departments'),
  createDepartment: (payload) => request('/api/departments', { method: 'POST', body: payload }),
  updateDepartment: (id, payload) => request(`/api/departments/${id}`, { method: 'PUT', body: payload }),
  deleteDepartment: (id) => request(`/api/departments/${id}`, { method: 'DELETE' }),

  // Employees
  getEmployees: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/employees${qs ? `?${qs}` : ''}`);
  },
  getNextEmployeeCode: () => request('/api/employees/next-code'),
  getEmployee: (id) => request(`/api/employees/${id}`),
  createEmployee: (payload) => request('/api/employees', { method: 'POST', body: payload }),
  updateEmployee: (id, payload) => request(`/api/employees/${id}`, { method: 'PUT', body: payload }),
  deleteEmployee: (id) => request(`/api/employees/${id}`, { method: 'DELETE' }),

  // Attendance
  getAttendance: (date, departmentId = '') => {
    const params = { date };
    if (departmentId) params.department_id = departmentId;
    return request(`/api/attendance?${new URLSearchParams(params).toString()}`);
  },
  markAttendance: (payload) => request('/api/attendance', { method: 'POST', body: payload }),
  bulkMarkAttendance: (payload) => request('/api/attendance/bulk', { method: 'POST', body: payload }),
  deleteAttendance: (employeeId, date) => request(`/api/attendance/${employeeId}/${date}`, { method: 'DELETE' }),

  // Leaves
  getLeaves: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/leaves${qs ? `?${qs}` : ''}`);
  },
  createLeave: (payload) => request('/api/leaves', { method: 'POST', body: payload }),
  updateLeaveStatus: (id, status) => request(`/api/leaves/${id}/status`, { method: 'PATCH', body: { status } }),
  deleteLeave: (id) => request(`/api/leaves/${id}`, { method: 'DELETE' }),

  // Reports
  getDashboard: () => request('/api/reports/dashboard'),
  getMonthlyReport: (month, departmentId = '') => {
    const params = { month };
    if (departmentId) params.department_id = departmentId;
    return request(`/api/reports/monthly?${new URLSearchParams(params).toString()}`);
  }
};
