const attendanceRepository = require('../repositories/attendanceRepository');
const employeeRepository = require('../repositories/employeeRepository');
const leaveRepository = require('../repositories/leaveRepository');
const departmentRepository = require('../repositories/departmentRepository');
const { AppError } = require('../middleware/errorHandler');
const { isValidMonth, getCurrentMonthString, getTodayDateString } = require('../utils/dateUtils');

const reportService = {
  getDashboard(orgId) {
    const today = getTodayDateString();
    const employees = employeeRepository.countByStatus(orgId);
    const todaySummary = attendanceRepository.getDailySummary(orgId, today);
    const pendingLeaves = leaveRepository.countPending(orgId);
    const departments = departmentRepository.findAll(orgId);
    const trend = attendanceRepository.getRecentDailyTrend(orgId, 7, today);
    const unmarked = Math.max(0, employees.active - todaySummary.marked);

    const effectivePresent = todaySummary.present + todaySummary.late + todaySummary.half_day * 0.5;
    const attendanceRate = employees.active > 0
      ? Math.round((effectivePresent / employees.active) * 100)
      : 0;

    return {
      date: today,
      employees,
      today: {
        ...todaySummary,
        unmarked,
        attendance_rate: attendanceRate
      },
      pending_leaves: pendingLeaves,
      department_count: departments.length,
      trend
    };
  },

  getMonthlyReport(orgId, month, departmentId = null) {
    const targetMonth = month || getCurrentMonthString();
    if (!isValidMonth(targetMonth)) {
      throw new AppError(400, 'Invalid month format (expected YYYY-MM).');
    }

    const rows = attendanceRepository.getMonthlyReport(orgId, targetMonth, departmentId).map((row) => {
      const attendedUnits = row.present + row.late + row.half_day * 0.5;
      const attendance_rate = row.total_marked > 0
        ? Math.round((attendedUnits / row.total_marked) * 100)
        : 0;
      return {
        ...row,
        attendance_rate
      };
    });

    const totals = rows.reduce(
      (acc, r) => ({
        present: acc.present + r.present,
        late: acc.late + r.late,
        absent: acc.absent + r.absent,
        half_day: acc.half_day + r.half_day,
        on_leave: acc.on_leave + r.on_leave,
        total_hours: Math.round((acc.total_hours + r.total_hours) * 100) / 100
      }),
      { present: 0, late: 0, absent: 0, half_day: 0, on_leave: 0, total_hours: 0 }
    );

    return { month: targetMonth, totals, rows };
  }
};

module.exports = reportService;
