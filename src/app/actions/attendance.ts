"use server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { parseDateOnly, dk, isWeekend } from "@/lib/date";
import { STATUS_VALUES } from "@/lib/attendance-statuses";
import { timeToMinutes } from "@/lib/time-utils";
import { employeeWhere } from "@/lib/scope";
import { loadTypeConfigs, usesDtr } from "@/lib/employment";
import { loadHolidays, holidayFor, isNonWorking } from "@/lib/holidays";
import type { SessionUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";

type State = { error: string; ok?: string };

const refresh = () => {
  revalidatePath("/attendance");
  revalidatePath("/attendance/monthly");
  revalidatePath("/attendance/batch");
  revalidatePath("/dashboard");
};

/**
 * Employees this user may record attendance for:
 * in scope, active, and on a DTR-based employment type (COS has no DTR/attendance).
 * Uses AND so a SELF-scope `{ id: own }` can never be replaced by the `{ in: ids }` filter.
 */
async function editableEmployees(user: SessionUser, ids?: string[]) {
  const [cfgFor, rows] = await Promise.all([
    loadTypeConfigs(),
    prisma.employee.findMany({
      where: {
        AND: [
          { isActive: true },
          employeeWhere(user),
          ...(ids ? [{ id: { in: ids } }] : []),
        ],
      },
      select: { id: true, employmentTypeId: true, sectionId: true, section: { select: { divisionId: true } } },
    }),
  ]);
  return rows.filter(e => usesDtr(cfgFor(e.employmentTypeId, e.section?.divisionId)));
}

async function existingRows(employeeIds: string[], start: Date, end: Date) {
  const rows = await prisma.attendance.findMany({
    where: { employeeId: { in: employeeIds }, date: { gte: start, lte: end } },
  });
  return new Map(rows.map(r => [`${r.employeeId}|${dk(r.date)}`, r]));
}

const lockedNote = (n: number) => (n ? ` ${n} approved-leave day(s) were left untouched (cancel the leave request to change them).` : "");

// ───────────────────────── Daily ─────────────────────────
export async function saveAttendance(_p: State, fd: FormData): Promise<State> {
  let user: SessionUser;
  try { user = await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const dateStr = String(fd.get("date") ?? "");
  if (!dateStr) return { error: "Pick a date." };
  const date = parseDateOnly(dateStr);

  const ids = [...fd.keys()].filter(k => k.startsWith("status_")).map(k => k.slice("status_".length));
  const allowed = new Set((await editableEmployees(user, ids)).map(e => e.id));
  const existing = await existingRows([...allowed], date, date);

  const ops: Promise<unknown>[] = [];
  let locked = 0;
  for (const [key, raw] of fd.entries()) {
    if (!key.startsWith("status_")) continue;
    const employeeId = key.slice("status_".length);
    if (!allowed.has(employeeId)) continue;
    const status = String(raw);
    const cur = existing.get(`${employeeId}|${dk(date)}`);
    if (cur?.leaveRequestId) { locked++; continue; }

    if (status === "") {
      if (cur) ops.push(prisma.attendance.delete({ where: { id: cur.id } }));
    } else if ((STATUS_VALUES as readonly string[]).includes(status)) {
      if (cur?.status === status) continue;
      ops.push(prisma.attendance.upsert({
        where: { employeeId_date: { employeeId, date } },
        update: { status, createdById: user.id },
        create: { employeeId, date, status, createdById: user.id },
      }));
    }
  }
  await Promise.all(ops);
  refresh();
  return { error: "", ok: `Saved ${ops.length} record(s).${lockedNote(locked)}` };
}

// ───────────────────────── Monthly grid ─────────────────────────
export async function saveAttendanceMonth(_p: State, fd: FormData): Promise<State> {
  let user: SessionUser;
  try { user = await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const month = String(fd.get("month") ?? "");
  if (!month) return { error: "Pick a month." };
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return { error: "Invalid month." };
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m - 1, daysInMonth));

  const employees = await editableEmployees(user);
  const existing = await existingRows(employees.map(e => e.id), start, end);

  const ops: Promise<unknown>[] = [];
  let locked = 0;
  for (const emp of employees) {
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `status_${emp.id}_${d}`;
      if (!fd.has(key)) continue;
      const status = String(fd.get(key) ?? "");
      const date = new Date(Date.UTC(y, m - 1, d));
      const cur = existing.get(`${emp.id}|${dk(date)}`);
      if (cur?.leaveRequestId) { locked++; continue; }

      if (status === "") {
        if (cur) ops.push(prisma.attendance.delete({ where: { id: cur.id } }));
      } else if ((STATUS_VALUES as readonly string[]).includes(status)) {
        if (cur?.status === status) continue;
        ops.push(prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: emp.id, date } },
          update: { status, createdById: user.id },
          create: { employeeId: emp.id, date, status, createdById: user.id },
        }));
      }
    }
  }
  await Promise.all(ops);
  refresh();
  return { error: "", ok: `Saved ${ops.length} record(s) for ${month}.${lockedNote(locked)}` };
}

// ───────────────────────── Batch fill ─────────────────────────
export async function saveBatchAttendance(_p: State, fd: FormData): Promise<State> {
  let user: SessionUser;
  try { user = await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const startStr = String(fd.get("startDate") ?? "");
  const endStr = String(fd.get("endDate") ?? "");
  const status = String(fd.get("status") ?? "");
  const scope = String(fd.get("scope") ?? "all");
  const employeeIds = fd.getAll("employeeIds").map(String);
  const skipExisting = fd.get("skipExisting") === "on";

  if (!startStr || !endStr) return { error: "Pick start and end dates." };
  if (!status) return { error: "Pick a status." };
  if (employeeIds.length === 0) return { error: "Select at least one employee." };
  if (status !== "__CLEAR__" && !(STATUS_VALUES as readonly string[]).includes(status))
    return { error: "Invalid status." };

  const start = parseDateOnly(startStr);
  const end = parseDateOnly(endStr);
  if (start > end) return { error: "Start date must be before end date." };

  const allowed = (await editableEmployees(user, employeeIds)).map(e => e.id);
  if (allowed.length === 0) return { error: "None of the selected employees are in your scope." };
  const skippedOutOfScope = employeeIds.length - allowed.length;
  const existing = await existingRows(allowed, start, end);

  const ops: Promise<unknown>[] = [];
  let touched = 0, locked = 0;

  for (let t = start.getTime(); t <= end.getTime(); t += 86_400_000) {
    const date = new Date(t);
    const weekend = isWeekend(date);
    if (scope === "weekdays" && weekend) continue;
    if (scope === "weekends" && !weekend) continue;

    for (const employeeId of allowed) {
      const cur = existing.get(`${employeeId}|${dk(date)}`);
      if (cur?.leaveRequestId) { locked++; continue; }
      if (skipExisting && cur) continue;

      if (status === "__CLEAR__") {
        if (cur) { ops.push(prisma.attendance.delete({ where: { id: cur.id } })); touched++; }
      } else {
        ops.push(prisma.attendance.upsert({
          where: { employeeId_date: { employeeId, date } },
          update: { status, createdById: user.id },
          create: { employeeId, date, status, createdById: user.id },
        }));
        touched++;
      }
    }
  }
  await Promise.all(ops);
  refresh();
  return {
    error: "",
    ok: `Applied ${touched} record(s).${lockedNote(locked)}${skippedOutOfScope ? ` ${skippedOutOfScope} employee(s) skipped (out of scope or no DTR).` : ""}`,
  };
}

// ───────────────────────── Auto-rules ─────────────────────────
export async function applyAutoRules(_p: State, fd: FormData): Promise<State> {
  let user: SessionUser;
  try { user = await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const month = String(fd.get("month") ?? "");
  if (!month) return { error: "Pick a month." };
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return { error: "Invalid month." };
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m - 1, daysInMonth));
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  const employees = await editableEmployees(user);
  const ids = employees.map(e => e.id);

  // Preload everything once (no per-day queries)
  const [dtrRows, attRows, holidays, contracts] = await Promise.all([
    prisma.dtrEntry.findMany({ where: { employeeId: { in: ids }, date: { gte: start, lte: end } } }),
    prisma.attendance.findMany({ where: { employeeId: { in: ids }, date: { gte: start, lte: end } } }),
    loadHolidays(start, end),
    prisma.contract.findMany({ where: { employeeId: { in: ids } }, select: { employeeId: true, startDate: true, endDate: true } }),
  ]);
  const dtrMap = new Map(dtrRows.map(r => [`${r.employeeId}|${dk(r.date)}`, r]));
  const attMap = new Map(attRows.map(r => [`${r.employeeId}|${dk(r.date)}`, r]));
  const windows = new Map<string, { start: Date; end: Date | null }[]>();
  for (const c of contracts) {
    const arr = windows.get(c.employeeId) ?? [];
    arr.push({ start: c.startDate, end: c.endDate });
    windows.set(c.employeeId, arr);
  }

  const absents: { employeeId: string; date: Date; status: string; createdById: string }[] = [];
  const lates: Promise<unknown>[] = [];
  let late = 0;

  for (const emp of employees) {
    const w = windows.get(emp.id) ?? [];
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(Date.UTC(y, m - 1, d));
      if (date >= todayUtc) continue;
      if (isWeekend(date)) continue;

      // Holidays are never ABSENT (payroll derives holiday pay from the calendar)
      if (isNonWorking(holidayFor(holidays, date, emp.section?.divisionId, emp.sectionId))) continue;
      // Outside the contract term → nothing to record
      if (w.length && !w.some(x => date >= x.start && (!x.end || date <= x.end))) continue;

      const k = `${emp.id}|${dk(date)}`;
      const dtr = dtrMap.get(k);
      const att = attMap.get(k);

      if (!dtr && !att) {
        absents.push({ employeeId: emp.id, date, status: "ABSENT", createdById: user.id });
        continue;
      }
      if (dtr && !att?.leaveRequestId) {
        const isLate = timeToMinutes(dtr.timeIn) > timeToMinutes(dtr.shiftStart);
        if (isLate && (!att || att.status === "LATE")) {
          lates.push(prisma.attendance.upsert({
            where: { employeeId_date: { employeeId: emp.id, date } },
            update: { status: "LATE", createdById: user.id },
            create: { employeeId: emp.id, date, status: "LATE", createdById: user.id },
          }));
          if (!att) late++;
        }
      }
    }
  }

  if (absents.length) await prisma.attendance.createMany({ data: absents });
  await Promise.all(lates);
  refresh();
  return { error: "", ok: `Auto-rules: ${absents.length} absent + ${late} late created.` };
}