const { getDb, closeDb } = require('./database');
const companyRepository = require('../backend/repositories/companyRepository');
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

function seed({ force = false } = {}) {
  getDb();
  const existingEmployees = employeeRepository.countByStatus();
  if (existingEmployees.total > 0 && !force) {
    console.log('Database already contains employees. Skipping seed.');
    return false;
  }

  companyRepository.update({
    company_name: 'Northstar Studio',
    work_start_time: '09:00',
    work_end_time: '17:30',
    grace_minutes: 15,
    weekend_days: '0,6'
  });

  const deptNames = [
    { name: 'Engineering', description: 'Product development & infrastructure' },
    { name: 'Design', description: 'UI/UX and brand design' },
    { name: 'Operations', description: 'HR, admin & daily operations' },
    { name: 'Sales', description: 'Business development & client accounts' }
  ];

  const deptMap = {};
  for (const d of deptNames) {
    const existing = departmentRepository.findAll().find((x) => x.name.toLowerCase() === d.name.toLowerCase());
    deptMap[d.name] = existing ? existing.id : departmentRepository.create(d).id;
  }

  const sampleEmployees = [
    { employee_code: 'EMP-001', full_name: 'Aarav Mehta', email: 'aarav@northstar.local', phone: '9876543210', department_id: deptMap.Engineering, designation: 'Senior Engineer', join_date: '2024-03-15' },
    { employee_code: 'EMP-002', full_name: 'Priya Sharma', email: 'priya@northstar.local', phone: '9876543211', department_id: deptMap.Design, designation: 'Lead Designer', join_date: '2024-05-01' },
    { employee_code: 'EMP-003', full_name: 'Rohan Nair', email: 'rohan@northstar.local', phone: '9876543212', department_id: deptMap.Engineering, designation: 'Backend Developer', join_date: '2024-07-10' },
    { employee_code: 'EMP-004', full_name: 'Ananya Verma', email: 'ananya@northstar.local', phone: '9876543213', department_id: deptMap.Operations, designation: 'Operations Manager', join_date: '2023-11-20' },
    { employee_code: 'EMP-005', full_name: 'Kabir Patel', email: 'kabir@northstar.local', phone: '9876543214', department_id: deptMap.Sales, designation: 'Account Executive', join_date: '2025-01-08' },
    { employee_code: 'EMP-006', full_name: 'Sneha Iyer', email: 'sneha@northstar.local', phone: '9876543215', department_id: deptMap.Engineering, designation: 'Frontend Developer', join_date: '2025-02-14' }
  ];

  const employeeIds = sampleEmployees.map((emp) => employeeRepository.create(emp).id);

  // Seed last 7 working days of attendance (excluding weekends)
  const today = new Date();
  let addedDays = 0;
  for (let offset = 0; addedDays < 7 && offset < 14; offset++) {
    const dt = new Date(today);
    dt.setDate(today.getDate() - offset);
    const dow = dt.getDay();
    if (dow === 0 || dow === 6) continue;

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
      } else if (offset === 1 && idx === 4) {
        status = 'absent';
        check_in = null;
        check_out = null;
        work_hours = 0;
      } else if (offset === 2 && idx === 2) {
        status = 'half_day';
        check_in = '09:00';
        check_out = '13:00';
        work_hours = 4;
        notes = 'Personal errand';
      } else if (offset === 0 && idx === 5) {
        return; // Leave one employee unmarked today so user can try marking
      }

      attendanceRepository.upsert({ employee_id: empId, date: dateStr, check_in, check_out, status, work_hours, notes });
    });
    addedDays++;
  }

  // Seed 1 pending leave request
  const nextWeek = new Date(today);
  nextWeek.setDate(today.getDate() + 3);
  const nextWeekEnd = new Date(today);
  nextWeekEnd.setDate(today.getDate() + 4);
  leaveRepository.create({
    employee_id: employeeIds[1],
    leave_type: 'casual',
    start_date: formatDate(nextWeek),
    end_date: formatDate(nextWeekEnd),
    days: 2,
    reason: 'Family function',
    status: 'pending'
  });

  console.log(`Seeded ${sampleEmployees.length} employees across ${deptNames.length} departments.`);
  return true;
}

if (require.main === module) {
  seed({ force: false });
  closeDb();
}

module.exports = { seed };
