"use server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { parseDateOnly } from "@/lib/date";
import { STATUS_VALUES } from "@/lib/attendance-statuses";
import { timeToMinutes } from "@/lib/time-utils";
import { revalidatePath } from "next/cache";

type State = { error: string; ok?: string };

export async function saveAttendance(_p: State, fd: FormData): Promise<State> {
  let user;
  try { user = await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE); }
  catch { return { error: "Not allowed." }; }
  const dateStr = String(fd.get("date") ?? "");
  if (!dateStr) return { error: "Pick a date." };
  const date = parseDateOnly(dateStr);
  const ops: Promise<unknown>[] = [];
  for (const [key, raw] of fd.entries()) {
    if (!key.startsWith("status_")) continue;
    const employeeId = key.slice("status_".length);
    const status = String(raw);
    if (status === "") {
      ops.push(prisma.attendance.deleteMany({ where: { employeeId, date } }));
    } else if (STATUS_VALUES.includes(status as any)) {
      ops.push(prisma.attendance.upsert({
        where: { employeeId_date: { employeeId, date } },
        update: { status, createdById: user.id },
        create: { employeeId, date, status, createdById: user.id },
      }));
    }
  }
  await Promise.all(ops);
  revalidatePath("/attendance");
  revalidatePath("/attendance/monthly");
  revalidatePath("/dashboard");
  return { error: "", ok: `Saved ${ops.length} record(s).` };
}

export async function saveAttendanceMonth(_p: State, fd: FormData): Promise<State> {
  let user;
  try { user = await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const month = String(fd.get("month") ?? "");
  if (!month) return { error: "Pick a month." };
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return { error: "Invalid month." };
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const employees = await prisma.employee.findMany({ where: { isActive: true } });
  const ops: Promise<unknown>[] = [];

  for (const emp of employees) {
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `status_${emp.id}_${d}`;
      if (!fd.has(key)) continue;
      const status = String(fd.get(key) ?? "");
      const date = new Date(Date.UTC(y, m - 1, d));
      if (status === "") {
        ops.push(prisma.attendance.deleteMany({ where: { employeeId: emp.id, date } }));
      } else if (STATUS_VALUES.includes(status as any)) {
        ops.push(prisma.attendance.upsert({
          where: { employeeId_date: { employeeId: emp.id, date } },
          update: { status, createdById: user.id },
          create: { employeeId: emp.id, date, status, createdById: user.id },
        }));
      }
    }
  }
  await Promise.all(ops);
  revalidatePath("/attendance");
  revalidatePath("/attendance/monthly");
  revalidatePath("/dashboard");
  return { error: "", ok: `Saved ${ops.length} record(s) for ${month}.` };
}

export async function saveBatchAttendance(_p: State, fd: FormData): Promise<State> {
  let user;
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
  if (status !== "__CLEAR__" && !STATUS_VALUES.includes(status as any))
    return { error: "Invalid status." };

  const start = parseDateOnly(startStr);
  const end = parseDateOnly(endStr);
  if (start > end) return { error: "Start date must be before end date." };

  const ops: Promise<unknown>[] = [];
  let touched = 0;

  for (let t = start.getTime(); t <= end.getTime(); t += 86400000) {
    const date = new Date(t);
    const dow = date.getUTCDay();
    const isWeekend = dow === 0 || dow === 6;
    if (scope === "weekdays" && isWeekend) continue;
    if (scope === "weekends" && !isWeekend) continue;

    for (const employeeId of employeeIds) {
      if (skipExisting) {
        const exists = await prisma.attendance.findUnique({
          where: { employeeId_date: { employeeId, date } },
        });
        if (exists) continue;
      }

      if (status === "__CLEAR__") {
        ops.push(prisma.attendance.deleteMany({ where: { employeeId, date } }));
      } else {
        ops.push(prisma.attendance.upsert({
          where: { employeeId_date: { employeeId, date } },
          update: { status, createdById: user.id },
          create: { employeeId, date, status, createdById: user.id },
        }));
      }
      touched++;
    }
  }

  await Promise.all(ops);
  revalidatePath("/attendance");
  revalidatePath("/attendance/monthly");
  revalidatePath("/attendance/batch");
  revalidatePath("/dashboard");
  return { error: "", ok: `Applied ${touched} record(s).` };
}

export async function applyAutoRules(_p: State, fd: FormData): Promise<State> {
  let user;
  try { user = await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const month = String(fd.get("month") ?? "");
  if (!month) return { error: "Pick a month." };
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return { error: "Invalid month." };
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = new Date();
  const todayUtc = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));

  const employees = await prisma.employee.findMany({ where: { isActive: true } });
  let absent = 0, late = 0;

  for (const emp of employees) {
    for (let d = 1; d <= daysInMonth; d++) {
      const date = new Date(Date.UTC(y, m - 1, d));
      if (date >= todayUtc) continue;
      const dow = date.getUTCDay();
      const isWeekend = dow === 0 || dow === 6;

      const [dtr, att] = await Promise.all([
        prisma.dtrEntry.findUnique({ where: { employeeId_date: { employeeId: emp.id, date } } }),
        prisma.attendance.findUnique({ where: { employeeId_date: { employeeId: emp.id, date } } }),
      ]);

      if (!isWeekend && !dtr && !att) {
        await prisma.attendance.create({
          data: { employeeId: emp.id, date, status: "ABSENT", createdById: user.id },
        });
        absent++;
        continue;
      }

      if (dtr && !isWeekend) {
        const isLate = timeToMinutes(dtr.timeIn) > timeToMinutes(dtr.shiftStart);
        if (isLate && (!att || att.status === "LATE")) {
          await prisma.attendance.upsert({
            where: { employeeId_date: { employeeId: emp.id, date } },
            update: { status: "LATE", createdById: user.id },
            create: { employeeId: emp.id, date, status: "LATE", createdById: user.id },
          });
          if (!att) late++;
        }
      }
    }
  }

  revalidatePath("/attendance");
  revalidatePath("/attendance/monthly");
  revalidatePath("/dashboard");
  return { error: "", ok: `Auto-rules: ${absent} absent + ${late} late created.` };
}