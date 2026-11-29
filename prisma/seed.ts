import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import bcrypt from "bcryptjs";
import { ATTENDANCE_STATUSES } from "../src/lib/attendance-statuses";

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

// ───────────── Permissions per role ─────────────
const BASE_OPS = [
  "dashboard.view",
  "employee.view", "employee.manage",
  "attendance.view", "attendance.manage",
  "shift.view", "shift.manage",
  "dtr.view", "dtr.manage",
  "payroll.view",
  "user.view", "user.manage",
];
const ADMIN_PERMS = [
  ...BASE_OPS,
  "dashboard.multi", "leave.request", "leave.approve", "holiday.view", "holiday.manage", "contract.manage",
];
const DIVISION_ADMIN_PERMS = [
  ...BASE_OPS,
  "dashboard.multi", "leave.request", "leave.approve", "leave.policy.manage",
  "holiday.view", "holiday.manage", "contract.manage",
];
const SECTION_ADMIN_PERMS = [
  ...BASE_OPS,
  "leave.request", "leave.approve", "holiday.view", "holiday.manage", "contract.manage",
];
const USER_PERMS = ["dashboard.view", "attendance.view", "dtr.view", "payroll.view", "leave.request", "holiday.view"];

/** Creates the role, or on re-seed APPENDS missing permissions (keeps edits made in /admin/roles). */
async function ensureRole(name: string, description: string, scopeLevel: string, perms: string[]) {
  const existing = await prisma.role.findUnique({ where: { name } });
  if (!existing) {
    await prisma.role.create({
      data: { name, description, scopeLevel, permissions: JSON.stringify(perms), isSystem: true },
    });
    return;
  }
  const merged = Array.from(new Set([...(JSON.parse(existing.permissions) as string[]), ...perms]));
  await prisma.role.update({
    where: { name },
    data: { isSystem: true, scopeLevel, permissions: JSON.stringify(merged) },
  });
}

// ───────────── Fixed-date PH holidays (movable ones are entered each year from the proclamation) ─────────────
async function seedFixedHolidays(year: number) {
  const list: [string, string, string][] = [
    ["01-01", "New Year's Day", "REGULAR"],
    ["04-09", "Araw ng Kagitingan", "REGULAR"],
    ["05-01", "Labor Day", "REGULAR"],
    ["06-12", "Independence Day", "REGULAR"],
    ["11-30", "Bonifacio Day", "REGULAR"],
    ["12-25", "Christmas Day", "REGULAR"],
    ["12-30", "Rizal Day", "REGULAR"],
    ["08-21", "Ninoy Aquino Day", "SPECIAL_NON_WORKING"],
    ["11-01", "All Saints' Day", "SPECIAL_NON_WORKING"],
    ["12-08", "Feast of the Immaculate Conception", "SPECIAL_NON_WORKING"],
    ["12-31", "Last Day of the Year", "SPECIAL_NON_WORKING"],
  ];
  for (const [md, name, type] of list) {
    const date = new Date(`${year}-${md}T00:00:00.000Z`);
    const exists = await prisma.holiday.findFirst({ where: { date, divisionId: null, sectionId: null } });
    if (!exists) await prisma.holiday.create({ data: { date, name, type } });
  }
}

async function policy(leaveCode: string, typeCode: string, data: {
  daysPerYear: number; accrual?: string; prorate?: boolean; carryOver?: boolean; carryOverMax?: number;
}) {
  const lt = await prisma.leaveType.findUniqueOrThrow({ where: { code: leaveCode } });
  const et = await prisma.employmentType.findUniqueOrThrow({ where: { code: typeCode } });
  const exists = await prisma.leavePolicy.findFirst({
    where: { leaveTypeId: lt.id, employmentTypeId: et.id, divisionId: null },
  });
  if (!exists) await prisma.leavePolicy.create({ data: { leaveTypeId: lt.id, employmentTypeId: et.id, ...data } });
}

async function main() {
  // ── Roles ──
  await prisma.role.upsert({
    where: { name: "SUPERADMIN" },
    update: { permissions: JSON.stringify(["*"]), isSystem: true, scopeLevel: "GLOBAL" },
    create: { name: "SUPERADMIN", description: "Full system access", permissions: JSON.stringify(["*"]), isSystem: true, scopeLevel: "GLOBAL" },
  });
  // Legacy ADMIN keeps today's behaviour (sees everything)
  await ensureRole("ADMIN", "Manages employees & attendance (all divisions)", "GLOBAL", ADMIN_PERMS);
  await ensureRole("DIVISION_ADMIN", "Manages one division", "DIVISION", DIVISION_ADMIN_PERMS);
  await ensureRole("SECTION_ADMIN", "Manages one section", "SECTION", SECTION_ADMIN_PERMS);
  await ensureRole("USER", "Own records only", "SELF", USER_PERMS);

  // ── Superadmin ──
  const role = await prisma.role.findUniqueOrThrow({ where: { name: "SUPERADMIN" } });
  const email = (process.env.SUPERADMIN_EMAIL ?? "superadmin@midhub.local").toLowerCase();
  const password = process.env.SUPERADMIN_PASSWORD ?? "ChangeMe123!";
  await prisma.user.upsert({
    where: { email },
    update: { roleId: role.id, isActive: true },
    create: { email, name: "Super Admin", passwordHash: await bcrypt.hash(password, 10), roleId: role.id },
  });

  // ── Shifts ──
  await prisma.shift.upsert({ where: { name: "1st Shift" }, update: {}, create: { name: "1st Shift", startTime: "07:00", endTime: "16:00" } });
  await prisma.shift.upsert({ where: { name: "2nd Shift" }, update: {}, create: { name: "2nd Shift", startTime: "10:00", endTime: "19:00" } });

  // ── Default division/section so scoped roles can see existing employees ──
  const division = await prisma.division.upsert({
    where: { code: "MID" }, update: {}, create: { name: "MID", code: "MID" },
  });
  const section = await prisma.section.upsert({
    where: { divisionId_code: { divisionId: division.id, code: "MID-SD" } },
    update: {},
    create: { name: "Service Desk", code: "MID-SD", divisionId: division.id },
  });
  await prisma.employee.updateMany({ where: { sectionId: null }, data: { sectionId: section.id } });

  // ── Settings row (defaults come from the schema) ──
  await prisma.settings.upsert({ where: { id: "singleton" }, update: {}, create: { id: "singleton" } });

  // ── Attendance statuses: create any missing rows (never overwrites edited hours) ──
  for (const s of ATTENDANCE_STATUSES) {
    await prisma.attendanceStatusConfig.upsert({
      where: { value: s.value },
      update: {},
      create: { value: s.value, label: s.label, short: s.short, badge: s.badge, autoDtrHours: s.autoDtrHours, isSystem: true },
    });
  }

  // ── Employment types ──
  const types = [
    { code: "JOB_ORDER", name: "Job Order",           hasDtr: true,  termMonths: 6,    renewable: true,  payBasis: "DTR_DAILY",  fixedPayDays: null, paysHoliday: false },
    { code: "REGULAR",   name: "Regular",             hasDtr: true,  termMonths: null, renewable: false, payBasis: "DTR_DAILY",  fixedPayDays: null, paysHoliday: true  },
    { code: "CASUAL",    name: "Casual",              hasDtr: true,  termMonths: 6,    renewable: true,  payBasis: "DTR_DAILY",  fixedPayDays: null, paysHoliday: true  },
    { code: "COS",       name: "Contract of Service", hasDtr: false, termMonths: 6,    renewable: true,  payBasis: "FIXED_DAILY", fixedPayDays: 30,  paysHoliday: false },
  ];
  for (const t of types) await prisma.employmentType.upsert({ where: { code: t.code }, update: {}, create: t });

  // ── Leave types (attendanceStatus = what gets written to Attendance on approval) ──
  const leaveTypes = [
    { code: "WELLNESS", name: "Wellness Leave",      sortOrder: 1, attendanceStatus: "WELLNESS_LEAVE" },
    { code: "VL",       name: "Vacation Leave",      sortOrder: 2, attendanceStatus: "LEAVE" },
    { code: "SL",       name: "Sick Leave",          sortOrder: 3, attendanceStatus: "LEAVE" },
    { code: "ML",       name: "Maternity/Paternity", sortOrder: 4, attendanceStatus: "LEAVE", deductsCredit: false },
    { code: "UL",       name: "Leave Without Pay",   sortOrder: 9, attendanceStatus: "LWOP", isPaid: false, deductsCredit: false },
  ];
  for (const l of leaveTypes) await prisma.leaveType.upsert({ where: { code: l.code }, update: {}, create: l });

  // ── Global leave policies (edit in the UI afterwards) ──
  await policy("WELLNESS", "JOB_ORDER", { daysPerYear: 5, accrual: "ANNUAL", prorate: false });
  await policy("VL", "REGULAR", { daysPerYear: 15, accrual: "MONTHLY", carryOver: true, carryOverMax: 15 });
  await policy("SL", "REGULAR", { daysPerYear: 15, accrual: "MONTHLY", carryOver: true, carryOverMax: 15 });

  // ── Backfill employees without a type ──
  const reg = await prisma.employmentType.findUniqueOrThrow({ where: { code: "REGULAR" } });
  await prisma.employee.updateMany({ where: { employmentTypeId: null }, data: { employmentTypeId: reg.id } });

  // ── Holidays ──
  for (const y of [2026, 2027]) await seedFixedHolidays(y);

  console.log(`✔ Superadmin ready: ${email} / ${password}`);
}

main().finally(() => prisma.$disconnect());