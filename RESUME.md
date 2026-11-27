# MID Hub — Resume Guide

Attendance, DTR & Payroll system for MID Service Desk.

- **Stack:** Next.js 16 (App Router, TS), Prisma 7 + SQLite, Tailwind 4, JWT auth (`jose`)
- **Repo:** (paste your GitHub URL here)
- **Local path:** `C:\Users\amiel\Desktop\mid-hub`
- **Login:** `superadmin@midhub.local` / `ChangeMe123!`

## Features that work

- ✅ Auth (JWT httpOnly cookie)
- ✅ Roles: SUPERADMIN / ADMIN / USER + custom (created in `/admin/roles`)
- ✅ Role hierarchy: SUPERADMIN can't be created by users; ADMIN only creates USER
- ✅ Employees CRUD (ID No., names, birthday, shift, daily rate, tax exempt toggle)
- ✅ Shifts CRUD (start/end per shift)
- ✅ Attendance: daily grid, monthly grid (split 1–15 / 16–31), batch fill, auto-rules
- ✅ DTR: daily, monthly grid (split 1–15 / 16–31), auto-syncs Late into Attendance
- ✅ Dashboard: filter by period + status, expand status badge to see exact dates
- ✅ Payroll: single employee breakdown + batch sheet (all employees, totals)
- ✅ Tax: base % (non-exempt) + surcharge % when YTD > threshold. Threshold = per-employee (monthly rate × 12) or global fixed amount. All editable in `/admin/settings`. Cent-precision throughout.
- ✅ Debug tools (SUPERADMIN): impersonate, wipe DTR/attendance/employees, reseed, event log

## Pending / ideas

- CSV export (payroll + attendance)
- Per-employee tax rate override
- Leave credits tracking
- Holiday calendar UI (HOLIDAY status exists but no calendar)
- Audit log persisted to DB (currently in-memory in debug-log.ts)
- Multi-section support

## Commands

```powershell
npx prisma7 generate            # after schema changes
npx prisma7 db push             # sync schema → DB
npm run seed                    # seed roles, superadmin, shifts
npm run dev                     # localhost:3000
Remove-Item -Recurse -Force .next; npm run dev   # clean rebuild
npm run db:reset                # wipe DB and reseed (destroys data!)