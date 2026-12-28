const leaveRepository = require('../repositories/leaveRepository');
const employeeRepository = require('../repositories/employeeRepository');
const attendanceRepository = require('../repositories/attendanceRepository');
const { AppError } = require('../middleware/errorHandler');
const { isValidDate, enumerateDates } = require('../utils/dateUtils');

const VALID_TYPES = ['casual', 'sick', 'paid', 'unpaid'];
const VALID_STATUSES = ['pending', 'approved', 'rejected'];

const leaveService = {
  list(orgId, filters) {
    return leaveRepository.findAll(orgId, filters);
  },

  create(orgId, payload) {
    const employee_id = Number(payload.employee_id);
    if (!employee_id || !employeeRepository.findById(orgId, employee_id)) {
      throw new AppError(400, 'Employee does not exist in this organization.');
    }

    const leave_type = payload.leave_type;
    if (!VALID_TYPES.includes(leave_type)) {
      throw new AppError(400, `Leave type must be one of: ${VALID_TYPES.join(', ')}`);
    }

    const start_date = (payload.start_date || '').trim();
    const end_date = (payload.end_date || '').trim();
    if (!isValidDate(start_date) || !isValidDate(end_date)) {
      throw new AppError(400, 'Valid start and end dates are required (YYYY-MM-DD).');
    }
    if (end_date < start_date) {
      throw new AppError(400, 'End date cannot be earlier than start date.');
    }

    const dates = enumerateDates(start_date, end_date);
    if (dates.length > 90) {
      throw new AppError(400, 'Leave duration cannot exceed 90 days in a single request.');
    }

    const status = payload.status && VALID_STATUSES.includes(payload.status) ? payload.status : 'pending';

    const created = leaveRepository.create(orgId, {
      employee_id,
      leave_type,
      start_date,
      end_date,
      days: dates.length,
      reason: (payload.reason || '').trim(),
      status
    });

    if (status === 'approved') {
      this.syncLeaveToAttendance(orgId, created);
    }

    return created;
  },

  updateStatus(orgId, id, status) {
    const leave = leaveRepository.findById(orgId, id);
    if (!leave) throw new AppError(404, 'Leave request not found.');
    if (!VALID_STATUSES.includes(status)) {
      throw new AppError(400, `Status must be one of: ${VALID_STATUSES.join(', ')}`);
    }

    const updated = leaveRepository.updateStatus(orgId, id, status);
    if (status === 'approved') {
      this.syncLeaveToAttendance(orgId, updated);
    }
    return updated;
  },

  syncLeaveToAttendance(orgId, leave) {
    const dates = enumerateDates(leave.start_date, leave.end_date);
    for (const date of dates) {
      attendanceRepository.upsert(orgId, {
        employee_id: leave.employee_id,
        date,
        check_in: null,
        check_out: null,
        status: 'on_leave',
        work_hours: 0,
        notes: `${leave.leave_type.toUpperCase()} leave${leave.reason ? `: ${leave.reason}` : ''}`
      });
    }
  },

  remove(orgId, id) {
    const deleted = leaveRepository.delete(orgId, id);
    if (!deleted) throw new AppError(404, 'Leave request not found.');
    return { deleted: true };
  }
};

module.exports = leaveService;
