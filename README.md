# Attendance Manager

A minimalistic, single-company employee and attendance management application built for personal/local use. Uses **Node.js (v24+) + Express + built-in SQLite (`node:sqlite`)** on the backend and clean modular **HTML / CSS / ES Modules** on the frontend — zero build step and zero external UI dependencies.

## Features

- **Dashboard**: Today's headcount, present/late/unmarked stats, attendance rate, 7-day trend chart, and status breakdown.
- **Attendance**: Date picker, department filter, one-click status pills (`P`, `L`, `H`, `A`, `OL`), check-in/check-out time inputs with automatic work-hour calculation, notes, and bulk "Mark Unmarked Present".
- **Employees**: Searchable directory with department & status filters, auto-suggested employee codes (`EMP-XXX`), add/edit/delete modals.
- **Leaves**: Record casual/sick/paid/unpaid leaves; approving a leave automatically syncs `on_leave` entries into the attendance table for every date in the range.
- **Reports**: Monthly per-employee summary (Present, Late, Half Day, Absent, Leave, Total Hours, Attendance %) with CSV export.
- **Settings**: Single-company profile, shift start/end times, grace period, and department management.

## Project Structure

```
backend/
  config.js              # Port, host, paths, defaults
  index.js               # Express entry point & static hosting
  middleware/
    errorHandler.js      # AppError, 404 & SQLite error mapping
  repositories/          # Parameterized SQL data access layer
  services/              # Validation & business logic layer
  routes/                # Express REST API routes
  utils/
    dateUtils.js         # Date/time validation & hour math

frontend/
  index.html             # App shell
  css/styles.css         # Minimalistic design system
  js/
    app.js               # Hash router & layout bootstrap
    api.js               # Centralized API client
    utils.js             # Formatting, escaping, CSV export
    components/          # Reusable modal & toast components
    views/               # Dashboard, Attendance, Employees, Leaves, Reports, Settings

db/
  database.js            # SQLite connection & schema setup
  seed.js                # First-run sample data seeder
  attendance.db          # Local SQLite database (auto-created)
```

## Quick Start

```bash
npm install
npm start
```

Open **http://127.0.0.1:3000** in your browser.

On first run, the database is automatically created at `db/attendance.db` and seeded with a small sample company (`Northstar Studio`), 4 departments, 6 employees, 7 working days of attendance, and 1 pending leave request.

For development with auto-reload:

```bash
npm run dev
```

## API Overview

- `GET /api/health`
- `GET / PUT /api/company`
- `GET / POST / PUT /:id / DELETE /:id /api/departments`
- `GET / GET /next-code / GET /:id / POST / PUT /:id / DELETE /:id /api/employees`
- `GET / POST / POST /bulk / DELETE /:employeeId/:date /api/attendance`
- `GET / POST / PATCH /:id/status / DELETE /:id /api/leaves`
- `GET /api/reports/dashboard`
- `GET /api/reports/monthly?month=YYYY-MM&department_id=...`
