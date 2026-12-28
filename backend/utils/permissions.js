const ALL_PERMISSIONS = [
  'dashboard',
  'attendance',
  'employees',
  'leaves',
  'reports',
  'settings',
  'users'
];

const PERMISSION_META = [
  { key: 'dashboard', label: 'Dashboard', description: 'View overview stats & 7-day trend' },
  { key: 'attendance', label: 'Attendance', description: 'View, mark, and bulk-update attendance' },
  { key: 'employees', label: 'Employees', description: 'View and manage employees directory' },
  { key: 'leaves', label: 'Leaves', description: 'Record, approve, and reject leave requests' },
  { key: 'reports', label: 'Reports', description: 'View monthly reports and export CSV' },
  { key: 'settings', label: 'Settings', description: 'Manage company profile, shifts & departments' },
  { key: 'users', label: 'Users & Access', description: 'Invite users, set roles & customize permissions' }
];

const VALID_ROLES = ['owner', 'admin', 'user'];

const DEFAULT_USER_PERMISSIONS = ['dashboard', 'attendance'];

function normalizePermissions(role, rawPermissions) {
  if (role === 'owner' || role === 'admin') {
    return [...ALL_PERMISSIONS];
  }

  let arr = [];
  if (Array.isArray(rawPermissions)) {
    arr = rawPermissions;
  } else if (typeof rawPermissions === 'string') {
    try {
      const parsed = JSON.parse(rawPermissions);
      if (Array.isArray(parsed)) arr = parsed;
    } catch {
      arr = [];
    }
  }

  const validSet = new Set(ALL_PERMISSIONS);
  const filtered = [...new Set(arr.filter((p) => validSet.has(p)))];
  return filtered;
}

function hasPermission(user, permission) {
  if (!user) return false;
  if (user.role === 'owner' || user.role === 'admin') return true;
  const perms = normalizePermissions(user.role, user.permissions);
  return perms.includes(permission);
}

function hasAnyPermission(user, permissions) {
  return permissions.some((p) => hasPermission(user, p));
}

module.exports = {
  ALL_PERMISSIONS,
  PERMISSION_META,
  VALID_ROLES,
  DEFAULT_USER_PERMISSIONS,
  normalizePermissions,
  hasPermission,
  hasAnyPermission
};
