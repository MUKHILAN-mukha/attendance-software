const { getDb, closeDb } = require('./database');
const { generateId, hashPassword } = require('../backend/utils/cryptoUtils');
const { ALL_PERMISSIONS } = require('../backend/utils/permissions');
const organizationRepository = require('../backend/repositories/organizationRepository');
const userRepository = require('../backend/repositories/userRepository');
const departmentRepository = require('../backend/repositories/departmentRepository');
const employeeRepository = require('../backend/repositories/employeeRepository');
const attendanceRepository = require('../backend/repositories/attendanceRepository');
const leaveRepository = require('../backend/repositories/leaveRepository');

function formatDate(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function seedOrganization({ name, slug, ownerName, ownerEmail, ownerPass, departments, employees, pendingLeave }) {
  let org = organizationRepository.findBySlug(slug);
  if (org) return org;

  org = organizationRepository.create({
    id: generateId('org'),
    name,
    slug,
    work_start_time: '09:00',
    work_end_time: '17:30',
    grace_minutes: 15,
    weekend_days: '0,6'
  });

  userRepository.create({
    id: generateId('usr'),
    org_id: org.id,
    full_name: ownerName,
    email: ownerEmail,
    password_hash: hashPassword(ownerPass),
    role: 'owner',
    permissions: ALL_PERMISSIONS,
    is_active: 1
  });

  // Also add one regular user with customized access (dashboard + attendance only)
  userRepository.create({
    id: generateId('usr'),
    org_id: org.id,
    full_name: `${name} Desk`,
    email: `desk@${slug}.local`,
    password_hash: hashPassword('user123'),
    role: 'user',
    permissions: ['dashboard', 'attendance'],
    is_active: 1
  });

  const deptMap = {};
  for (const d of departments) {
    deptMap[d.name] = departmentRepository.create(org.id, d).id;
  }

  const employeeIds = employees.map((emp) =>
    employeeRepository.create(org.id, {
      ...emp,
      department_id: emp.dept ? deptMap[emp.dept] : null
    }).id
  );

  // Seed last 7 working days of attendance
  const today = new Date();
  let addedDays = 0;
  for (let offset = 0; addedDays < 7 && offset < 14; offset++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - offset);
    if (dt.getDay() === 0 || dt.getDay() === 6) continue;
    const dateStr = formatDate(dt);

    employeeIds.forEach((empId, idx) => {
      let status = 'present';
      let check_in = '08:55';
      let check_out = '17:35';
      let work_hours = 8.67;
      let notes = '';

      if ((idx + offset) % 7 === 3) {
        status = 'late';
        check_in = '09:32';
        check_out = '17:45';
        work_hours = 8.22;
        notes = 'Traffic delay';
      } else if (offset === 1 && idx === employeeIds.length - 1) {
        status = 'absent';
        check_in = null;
        check_out = null;
        work_hours = 0;
      }

      attendanceRepository.upsert(org.id, { employee_id: empId, date: dateStr, check_in, check_out, status, work_hours, notes });
    });
    addedDays++;
  }

  if (pendingLeave && employeeIds.length > 0) {
    const start = new Date(today);
    start.setDate(today.getDate() + 3);
    const end = new Date(today);
    end.setDate(today.getDate() + 4);
    leaveRepository.create(org.id, {
      employee_id: employeeIds[0],
      leave_type: 'casual',
      start_date: formatDate(start),
      end_date: formatDate(end),
      days: 2,
      reason: pendingLeave,
      status: 'pending'
    });
  }

  console.log(`Seeded org "${name}" (slug: ${slug}) -> owner: ${ownerEmail} / ${ownerPass}`);
  return org;
}

function seed({ force = false } = {}) {
  getDb();
  const orgs = organizationRepository.findAll();
  if (orgs.length > 0 && !force) {
    console.log('Database already contains organizations. Skipping seed.');
    return false;
  }

  seedOrganization({
    name: 'Northstar Studio',
    slug: 'northstar-studio',
    ownerName: 'Northstar Owner',
    ownerEmail: 'owner@northstar-studio.local',
    ownerPass: 'admin123',
    departments: [
      { name: 'Engineering', description: 'Product development & infrastructure' },
      { name: 'Design', description: 'UI/UX and brand design' },
      { name: 'Operations', description: 'HR, admin & daily operations' }
    ],
    employees: [
      { employee_code: 'EMP-001', full_name: 'Aarav Mehta', email: 'aarav@northstar.local', dept: 'Engineering', designation: 'Senior Engineer', join_date: '2024-03-15' },
      { employee_code: 'EMP-002', full_name: 'Priya Sharma', email: 'priya@northstar.local', dept: 'Design', designation: 'Lead Designer', join_date: '2024-05-01' },
      { employee_code: 'EMP-003', full_name: 'Rohan Nair', email: 'rohan@northstar.local', dept: 'Engineering', designation: 'Backend Developer', join_date: '2024-07-10' },
      { employee_code: 'EMP-004', full_name: 'Ananya Verma', email: 'ananya@northstar.local', dept: 'Operations', designation: 'Operations Manager', join_date: '2023-11-20' }
    ],
    pendingLeave: 'Family function'
  });

  seedOrganization({
    name: 'Apex Labs',
    slug: 'apex-labs',
    ownerName: 'Apex Owner',
    ownerEmail: 'owner@apex-labs.local',
    ownerPass: 'admin123',
    departments: [
      { name: 'Engineering', description: 'Core systems team' },
      { name: 'Sales', description: 'Client accounts & growth' }
    ],
    employees: [
      { employee_code: 'EMP-001', full_name: 'Maya Krishnan', email: 'maya@apexlabs.local', dept: 'Engineering', designation: 'Tech Lead', join_date: '2024-02-01' },
      { employee_code: 'EMP-002', full_name: 'Vikram Singh', email: 'vikram@apexlabs.local', dept: 'Sales', designation: 'Account Lead', join_date: '2024-09-12' },
      { employee_code: 'EMP-003', full_name: 'Divya Rao', email: 'divya@apexlabs.local', dept: 'Engineering', designation: 'QA Engineer', join_date: '2025-01-20' }
    ],
    pendingLeave: 'Medical appointment'
  });

  return true;
}

if (require.main === module) {
  seed({ force: false });
  closeDb();
}

module.exports = { seed, seedOrganization };
