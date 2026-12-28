const employeeRepository = require('../repositories/employeeRepository');
const departmentRepository = require('../repositories/departmentRepository');
const attendanceRepository = require('../repositories/attendanceRepository');
const { AppError } = require('../middleware/errorHandler');
const { isValidDate, getCurrentMonthString, getTodayDateString } = require('../utils/dateUtils');

const employeeService = {
  list(orgId, filters) {
    return employeeRepository.findAll(orgId, filters);
  },

  getById(orgId, id) {
    const employee = employeeRepository.findById(orgId, id);
    if (!employee) throw new AppError(404, 'Employee not found.');

    const month = getCurrentMonthString();
    const monthlyStats = attendanceRepository.getEmployeeMonthlyStats(orgId, id, month);
    const today = getTodayDateString();
    const recentStart = `${month}-01`;
    const recentAttendance = attendanceRepository.findByEmployeeAndRange(orgId, id, recentStart, today);

    return {
      ...employee,
      current_month: month,
      monthly_stats: monthlyStats,
      recent_attendance: recentAttendance
    };
  },

  getNextCode(orgId) {
    return employeeRepository.getNextCode(orgId);
  },

  create(orgId, payload) {
    const full_name = (payload.full_name || '').trim();
    if (!full_name) throw new AppError(400, 'Employee full name is required.');

    const employee_code = (payload.employee_code || '').trim() || employeeRepository.getNextCode(orgId);
    const join_date = (payload.join_date || '').trim() || getTodayDateString();
    if (!isValidDate(join_date)) throw new AppError(400, 'Invalid join date (expected YYYY-MM-DD).');

    const status = payload.status || 'active';
    if (status !== 'active' && status !== 'inactive') {
      throw new AppError(400, 'Status must be "active" or "inactive".');
    }

    let department_id = null;
    if (payload.department_id !== undefined && payload.department_id !== null && payload.department_id !== '') {
      department_id = Number(payload.department_id);
      if (!departmentRepository.findById(orgId, department_id)) {
        throw new AppError(400, 'Selected department does not exist in this organization.');
      }
    }

    return employeeRepository.create(orgId, {
      employee_code,
      full_name,
      email: (payload.email || '').trim(),
      phone: (payload.phone || '').trim(),
      department_id,
      designation: (payload.designation || '').trim(),
      join_date,
      status
    });
  },

  update(orgId, id, payload) {
    const existing = employeeRepository.findById(orgId, id);
    if (!existing) throw new AppError(404, 'Employee not found.');

    const full_name = payload.full_name !== undefined ? String(payload.full_name).trim() : existing.full_name;
    if (!full_name) throw new AppError(400, 'Employee full name is required.');

    const employee_code = payload.employee_code !== undefined
      ? String(payload.employee_code).trim()
      : existing.employee_code;
    if (!employee_code) throw new AppError(400, 'Employee code is required.');

    const join_date = payload.join_date !== undefined ? String(payload.join_date).trim() : existing.join_date;
    if (!isValidDate(join_date)) throw new AppError(400, 'Invalid join date (expected YYYY-MM-DD).');

    const status = payload.status !== undefined ? payload.status : existing.status;
    if (status !== 'active' && status !== 'inactive') {
      throw new AppError(400, 'Status must be "active" or "inactive".');
    }

    let department_id = existing.department_id;
    if (payload.department_id !== undefined) {
      if (payload.department_id === null || payload.department_id === '') {
        department_id = null;
      } else {
        department_id = Number(payload.department_id);
        if (!departmentRepository.findById(orgId, department_id)) {
          throw new AppError(400, 'Selected department does not exist in this organization.');
        }
      }
    }

    return employeeRepository.update(orgId, id, {
      employee_code,
      full_name,
      email: payload.email !== undefined ? String(payload.email).trim() : existing.email,
      phone: payload.phone !== undefined ? String(payload.phone).trim() : existing.phone,
      department_id,
      designation: payload.designation !== undefined ? String(payload.designation).trim() : existing.designation,
      join_date,
      status
    });
  },

  remove(orgId, id) {
    const deleted = employeeRepository.delete(orgId, id);
    if (!deleted) throw new AppError(404, 'Employee not found.');
    return { deleted: true };
  }
};

module.exports = employeeService;
