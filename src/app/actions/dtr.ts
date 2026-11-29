"use server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { parseDateOnly } from "@/lib/date";
import { isHHmm, timeToMinutes } from "@/lib/time-utils";
import { revalidatePath } from "next/cache";

type State = { error: string; ok?: string };

async function syncLateStatus(employeeId: string, date: Date, createdById: string) {
  const entry = await prisma.dtrEntry.findUnique({
    where: { employeeId_date: { employeeId, date } },
  });
  if (!entry) return;

  const shift = await prisma.employee.findUnique({
    where: { id: employeeId }, include: { shift: true },
  });
  if (!shift?.shift) return;

  let isLate: boolean;
  if (entry.isFlexible && entry.flexInEnd) {
    isLate = timeToMinutes(entry.timeIn) > timeToMinutes(entry.flexInEnd);
  } else {
    isLate = timeToMinutes(entry.timeIn) > timeToMinutes(entry.shiftStart);
  }

  const current = await prisma.attendance.findUnique({
    where: { employeeId_date: { employeeId, date } },
  });
  if (isLate) {
    if (!current || current.status === "LATE") {
      await prisma.attendance.upsert({
        where: { employeeId_date: { employeeId, date } },
        update: { status: "LATE", createdById },
        create: { employeeId, date, status: "LATE", createdById },
      });
    }
  } else if (current?.status === "LATE") {
    await prisma.attendance.delete({ where: { id: current.id } });
  }
}

export async function saveDtr(_p: State, fd: FormData): Promise<State> {
  let user;
  try { user = await requirePermission(PERMISSIONS.DTR_MANAGE); }
  catch { return { error: "Not allowed." }; }
  const dateStr = String(fd.get("date") ?? "");
  if (!dateStr) return { error: "Pick a date." };
  const date = parseDateOnly(dateStr);

  const employees = await prisma.employee.findMany({ include: { shift: true } });
  const byId = new Map(employees.map(e => [e.id, e]));
  const ops: Promise<unknown>[] = [];
  const touched: { employeeId: string; date: Date }[] = [];

  for (const [key, raw] of fd.entries()) {
    if (!key.startsWith("in_")) continue;
    const employeeId = key.slice(3);
    const timeIn = String(raw).trim();
    const timeOut = String(fd.get(`out_${employeeId}`) ?? "").trim();

    if (!timeIn && !timeOut) {
      ops.push(prisma.dtrEntry.deleteMany({ where: { employeeId, date } }));
      touched.push({ employeeId, date });
      continue;
    }
    if (!timeIn || !timeOut) return { error: "Both time-in and time-out required." };
    if (!isHHmm(timeIn) || !isHHmm(timeOut)) return { error: "Invalid time." };
    if (timeIn >= timeOut) return { error: "Time-in must be earlier than time-out." };

    const emp = byId.get(employeeId);
    if (!emp?.shift) return { error: `${emp?.idNumber ?? "Employee"} has no shift.` };

    ops.push(prisma.dtrEntry.upsert({
      where: { employeeId_date: { employeeId, date } },
      update: {
        timeIn, timeOut,
        shiftStart: emp.shift.startTime, shiftEnd: emp.shift.endTime,
        isFlexible: emp.shift.isFlexible,
        flexInEnd: emp.shift.flexInEnd,
        createdById: user.id,
      },
      create: {
        employeeId, date, timeIn, timeOut,
        shiftStart: emp.shift.startTime, shiftEnd: emp.shift.endTime,
        isFlexible: emp.shift.isFlexible,
        flexInEnd: emp.shift.flexInEnd,
        createdById: user.id,
      },
    }));
    touched.push({ employeeId, date });
  }
  await Promise.all(ops);
  for (const t of touched) await syncLateStatus(t.employeeId, t.date, user.id);
  revalidatePath("/dtr");
  revalidatePath("/dtr/monthly");
  revalidatePath("/attendance");
  revalidatePath("/attendance/monthly");
  return { error: "", ok: `Saved ${ops.length} row(s).` };
}

export async function saveDtrMonth(_p: State, fd: FormData): Promise<State> {
  let user;
  try { user = await requirePermission(PERMISSIONS.DTR_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const month = String(fd.get("month") ?? "");
  if (!month) return { error: "Pick a month." };
  const [y, m] = month.split("-").map(Number);
  if (!y || !m) return { error: "Invalid month." };
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();

  const employees = await prisma.employee.findMany({ where: { isActive: true }, include: { shift: true } });

  const ops: Promise<unknown>[] = [];
  const touched: { employeeId: string; date: Date }[] = [];
  const errors: string[] = [];

  for (const emp of employees) {
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `cell_${emp.id}_${d}`;
      if (!fd.has(key)) continue;
      const raw = String(fd.get(key) ?? "").trim();
      const date = new Date(Date.UTC(y, m - 1, d));

      if (!raw) {
        ops.push(prisma.dtrEntry.deleteMany({ where: { employeeId: emp.id, date } }));
        touched.push({ employeeId: emp.id, date });
        continue;
      }

      const match = raw.match(/^(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/);
      if (!match) {
        errors.push(`${emp.idNumber} d${d}: use HH:MM-HH:MM`);
        continue;
      }
      const timeIn = match[1].padStart(5, "0");
      const timeOut = match[2].padStart(5, "0");

      if (!isHHmm(timeIn) || !isHHmm(timeOut)) {
        errors.push(`${emp.idNumber} d${d}: invalid time`);
        continue;
      }
      if (timeIn >= timeOut) {
        errors.push(`${emp.idNumber} d${d}: in must be before out`);
        continue;
      }
      if (!emp.shift) {
        errors.push(`${emp.idNumber}: no shift`);
        continue;
      }

      ops.push(prisma.dtrEntry.upsert({
        where: { employeeId_date: { employeeId: emp.id, date } },
        update: {
          timeIn, timeOut,
          shiftStart: emp.shift.startTime, shiftEnd: emp.shift.endTime,
          isFlexible: emp.shift.isFlexible,
          flexInEnd: emp.shift.flexInEnd,
          createdById: user.id,
        },
        create: {
          employeeId: emp.id, date, timeIn, timeOut,
          shiftStart: emp.shift.startTime, shiftEnd: emp.shift.endTime,
          isFlexible: emp.shift.isFlexible,
          flexInEnd: emp.shift.flexInEnd,
          createdById: user.id,
        },
      }));
      touched.push({ employeeId: emp.id, date });
    }
  }

  await Promise.all(ops);
  for (const t of touched) await syncLateStatus(t.employeeId, t.date, user.id);

  revalidatePath("/dtr");
  revalidatePath("/dtr/monthly");
  revalidatePath("/attendance");
  revalidatePath("/attendance/monthly");

  if (errors.length > 0)
    return { error: `Saved ${ops.length}. Skipped: ${errors.slice(0, 3).join(" · ")}${errors.length > 3 ? "…" : ""}` };
  return { error: "", ok: `Saved ${ops.length} row(s) for ${month}.` };
}