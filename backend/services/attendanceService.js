const attendanceRepository = require('../repositories/attendanceRepository');
const employeeRepository = require('../repositories/employeeRepository');
const companyRepository = require('../repositories/companyRepository');
const { AppError } = require('../middleware/errorHandler');
const {
  isValidDate,
  isValidTime,
  getTodayDateString,
  parseTimeToMinutes,
  calculateWorkHours
} = require('../utils/dateUtils');

const VALID_STATUSES = ['present', 'late', 'absent', 'half_day', 'on_leave'];

function resolveStatusWithGrace(status, checkIn) {
  if (status) return status;
  if (!checkIn) return 'present';

  const settings = companyRepository.get();
  const startMins = parseTimeToMinutes(settings.work_start_time);
  const checkInMins = parseTimeToMinutes(checkIn);
  if (startMins !== null && checkInMins !== null) {
    if (checkInMins > startMins + Number(settings.grace_minutes || 0)) {
      return 'late';
    }
  }
  return 'present';
}

const attendanceService = {
  getByDate(date, departmentId = null) {
    const targetDate = date || getTodayDateString();
    if (!isValidDate(targetDate)) throw new AppError(400, 'Invalid date (expected YYYY-MM-DD).');

    const records = attendanceRepository.findByDate(targetDate, departmentId);
    const summary = attendanceRepository.getDailySummary(targetDate);
    return { date: targetDate, summary, records };
  },

  mark(payload) {
    const employee_id = Number(payload.employee_id);
    if (!employee_id || !employeeRepository.findById(employee_id)) {
      throw new AppError(400, 'Valid employee_id is required.');
    }

    const date = (payload.date || '').trim() || getTodayDateString();
    if (!isValidDate(date)) throw new AppError(400, 'Invalid date (expected YYYY-MM-DD).');

    const check_in = payload.check_in ? String(payload.check_in).trim() : null;
    const check_out = payload.check_out ? String(payload.check_out).trim() : null;

    if (check_in && !isValidTime(check_in)) {
      throw new AppError(400, 'Invalid check-in time (expected HH:MM).');
    }
    if (check_out && !isValidTime(check_out)) {
      throw new AppError(400, 'Invalid check-out time (expected HH:MM).');
    }

    const status = resolveStatusWithGrace(payload.status, check_in);
    if (!VALID_STATUSES.includes(status)) {
      throw new AppError(400, `Status must be one of: ${VALID_STATUSES.join(', ')}`);
    }

    let work_hours = null;
    if (status === 'absent' || status === 'on_leave') {
      work_hours = 0;
    } else if (check_in && check_out) {
      work_hours = calculateWorkHours(check_in, check_out);
    }

    return attendanceRepository.upsert({
      employee_id,
      date,
      check_in: status === 'absent' || status === 'on_leave' ? null : check_in,
      check_out: status === 'absent' || status === 'on_leave' ? null : check_out,
      status,
      work_hours,
      notes: (payload.notes || '').trim()
    });
  },

  bulkMark({ date, status = 'present', employee_ids = null, only_unmarked = true }) {
    const targetDate = (date || '').trim() || getTodayDateString();
    if (!isValidDate(targetDate)) throw new AppError(400, 'Invalid date (expected YYYY-MM-DD).');
    if (!VALID_STATUSES.includes(status)) {
      throw new AppError(400, `Status must be one of: ${VALID_STATUSES.join(', ')}`);
    }

    const settings = companyRepository.get();
    const currentRows = attendanceRepository.findByDate(targetDate);
    const allowedSet = Array.isArray(employee_ids) ? new Set(employee_ids.map(Number)) : null;

    const updated = [];
    for (const row of currentRows) {
      if (allowedSet && !allowedSet.has(row.employee_id)) continue;
      if (only_unmarked && row.status) continue;

      const check_in = status === 'present' ? settings.work_start_time : null;
      const check_out = status === 'present' ? settings.work_end_time : null;
      const work_hours = check_in && check_out ? calculateWorkHours(check_in, check_out) : 0;

      const saved = attendanceRepository.upsert({
        employee_id: row.employee_id,
        date: targetDate,
        check_in,
        check_out,
        status,
        work_hours,
        notes: row.notes || ''
      });
      updated.push(saved);
    }

    return { date: targetDate, updated_count: updated.length };
  },

  remove(employeeId, date) {
    if (!isValidDate(date)) throw new AppError(400, 'Invalid date (expected YYYY-MM-DD).');
    const deleted = attendanceRepository.delete(Number(employeeId), date);
    if (!deleted) throw new AppError(404, 'Attendance record not found.');
    return { deleted: true };
  }
};

module.exports = attendanceService;
