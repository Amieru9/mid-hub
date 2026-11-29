import "dotenv/config";
import { PrismaClient } from "../src/generated/prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import bcrypt from "bcryptjs";

const adapter = new PrismaBetterSqlite3({ url: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

const ADMIN_PERMS = [
  "dashboard.view",
  "employee.view", "employee.manage",
  "attendance.view", "attendance.manage",
  "shift.view", "shift.manage",
  "dtr.view", "dtr.manage",
  "payroll.view",
  "user.view", "user.manage",
];
const USER_PERMS = ["dashboard.view", "attendance.view", "dtr.view", "payroll.view"];

async function main() {
  await prisma.role.upsert({
    where: { name: "SUPERADMIN" }, update: { permissions: JSON.stringify(["*"]), isSystem: true },
    create: { name: "SUPERADMIN", description: "Full system access", permissions: JSON.stringify(["*"]), isSystem: true },
  });
  await prisma.role.upsert({
    where: { name: "ADMIN" }, update: { isSystem: true, permissions: JSON.stringify(ADMIN_PERMS) },
    create: { name: "ADMIN", description: "Manages employees & attendance", permissions: JSON.stringify(ADMIN_PERMS), isSystem: true },
  });
  await prisma.role.upsert({
    where: { name: "USER" }, update: { isSystem: true },
    create: { name: "USER", description: "Read-only dashboard", permissions: JSON.stringify(USER_PERMS), isSystem: true },
  });

  const role = await prisma.role.findUniqueOrThrow({ where: { name: "SUPERADMIN" } });
  const email = (process.env.SUPERADMIN_EMAIL ?? "superadmin@midhub.local").toLowerCase();
  const password = process.env.SUPERADMIN_PASSWORD ?? "ChangeMe123!";
  await prisma.user.upsert({
    where: { email },
    update: { roleId: role.id, isActive: true },
    create: { email, name: "Super Admin", passwordHash: await bcrypt.hash(password, 10), roleId: role.id },
  });

  await prisma.shift.upsert({
    where: { name: "1st Shift" }, update: {},
    create: { name: "1st Shift", startTime: "07:00", endTime: "16:00" },
  });
  await prisma.shift.upsert({
    where: { name: "2nd Shift" }, update: {},
    create: { name: "2nd Shift", startTime: "10:00", endTime: "19:00" },
  });

  console.log(`✔ Superadmin ready: ${email} / ${password}`);
}

main().finally(() => prisma.$disconnect());