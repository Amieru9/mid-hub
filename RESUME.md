# MID Hub — Resume Guide

Attendance, DTR & Payroll for MID Service Desk.

- **Stack:** Next.js 16 (App Router, TS) · Prisma 7 + SQLite · Tailwind 4 · JWT (`jose`)
- **Repo:** `(paste GitHub URL)`
- **Local path:** `C:\Users\amiel\Desktop\mid-hub`
- **Login:** `superadmin@midhub.local` / `ChangeMe123!`

## What works

- Auth (JWT httpOnly cookie), role hierarchy (SUPERADMIN can't be created by users)
- Roles: SUPERADMIN / ADMIN / USER + custom — managed at `/admin/roles`
- Employees CRUD with search, shift assignment, daily rate (decimals), tax-exempt toggle
- Shifts CRUD with editable start/end times
- **Attendance** — monthly grid at `/attendance/monthly` (cutoff toggle Days 1–15 / 16–31), batch fill at `/attendance/batch` (any date range + per-employee/status/scope + skip-existing), auto-rules (past-weekday ABSENT, late-from-DTR)
- **DTR** — monthly grid at `/dtr/monthly` (cutoff toggle, `HH:MM-HH:MM` single-field cells, per-row **Fill** uses assigned shift), auto-syncs LATE into Attendance on save
- **Payroll** — single breakdown at `/payroll`, batch sheet at `/payroll/batch`. Cent-precision throughout (`r2()` helper)
- **Tax** — 3-layer model: base% (non-exempt) + surcharge% (when YTD > threshold). Threshold = monthly rate × 12 (per-employee) OR global fixed amount. All rates + threshold editable at `/admin/settings` (SUPERADMIN)
- **Dashboard** — KPI cards, status distribution bars, top-5 employees chart, per-employee breakdown with clickable status badges showing exact dates
- **Account settings** at `/account` — user changes own name/email/password
- **Debug tools** at `/admin/debug` (SUPERADMIN) — impersonate, wipe DTR/attendance/employees, reseed, in-memory event log

## Pending / ideas

- CSV export (payroll + attendance)
- Per-employee tax rate override
- Leave credits tracking
- Holiday calendar UI (HOLIDAY status exists but no calendar)
- Audit log persisted to DB (currently in-memory)
- Multi-section support
- Merge daily DTR / daily attendance fully into monthly (currently both exist, daily hidden from nav)

## Commands

```powershell
npx prisma7 generate            # after schema changes
npx prisma7 db push             # sync schema → DB
npm run seed                    # seed roles, superadmin, shifts, settings
npm run dev                     # localhost:3000
Remove-Item -Recurse -Force .next; npm run dev   # clean rebuild