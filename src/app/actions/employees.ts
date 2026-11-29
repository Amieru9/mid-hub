"use server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { parseDateOnly } from "@/lib/date";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

type State = { error: string };

function parseNum(raw: FormDataEntryValue | null): number | null {
  if (raw === null) return null;
  const s = String(raw).trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function readForm(fd: FormData) {
  return {
    idNumber:   String(fd.get("idNumber")   ?? "").trim().toUpperCase(),
    firstName:  String(fd.get("firstName")  ?? "").trim().toUpperCase(),
    middleName: String(fd.get("middleName") ?? "").trim().toUpperCase() || null,
    lastName:   String(fd.get("lastName")   ?? "").trim().toUpperCase(),
    birthday:   String(fd.get("birthday")   ?? ""),
    shiftId:    String(fd.get("shiftId")    ?? "") || null,
    dailyRate:  parseNum(fd.get("dailyRate")),
    taxExempt:  fd.get("taxExempt") === "on",
  };
}

export async function createEmployee(_p: State, fd: FormData): Promise<State> {
  try { await requirePermission(PERMISSIONS.EMPLOYEE_MANAGE); } catch { return { error: "Not allowed." }; }
  const v = readForm(fd);
  if (!v.idNumber || !v.firstName || !v.lastName || !v.birthday)
    return { error: "Fill in required fields." };
  if (v.dailyRate !== null && v.dailyRate < 0)
    return { error: "Daily rate must be zero or positive." };
  try {
    await prisma.employee.create({ data: { ...v, birthday: parseDateOnly(v.birthday) } });
  } catch (e: any) {
    return { error: e?.code === "P2002" ? "That ID number already exists." : "Could not save." };
  }
  revalidatePath("/employees");
  redirect("/employees");
}

export async function updateEmployee(_p: State, fd: FormData): Promise<State> {
  try { await requirePermission(PERMISSIONS.EMPLOYEE_MANAGE); } catch { return { error: "Not allowed." }; }
  const id = String(fd.get("id") ?? "");
  const v = readForm(fd);
  if (!id || !v.idNumber || !v.firstName || !v.lastName || !v.birthday)
    return { error: "Fill in required fields." };
  if (v.dailyRate !== null && v.dailyRate < 0)
    return { error: "Daily rate must be zero or positive." };
  try {
    await prisma.employee.update({ where: { id }, data: { ...v, birthday: parseDateOnly(v.birthday) } });
  } catch { return { error: "Could not update." }; }
  revalidatePath("/employees");
  redirect("/employees");
}

export async function deleteEmployee(fd: FormData) {
  await requirePermission(PERMISSIONS.EMPLOYEE_MANAGE);
  await prisma.employee.delete({ where: { id: String(fd.get("id")) } });
  revalidatePath("/employees");
}

export async function deactivateEmployee(fd: FormData) {
  await requirePermission(PERMISSIONS.EMPLOYEE_MANAGE);
  const id = String(fd.get("id"));
  const reason = String(fd.get("reason") ?? "RESIGNED");
  const note = String(fd.get("note") ?? "").trim() || null;

  await prisma.employee.update({
    where: { id },
    data: {
      isActive: false,
      inactiveReason: reason,
      inactiveDate: new Date(),
      inactiveNote: note,
    },
  });
  revalidatePath("/employees");
}

export async function reactivateEmployee(fd: FormData) {
  await requirePermission(PERMISSIONS.EMPLOYEE_MANAGE);
  const id = String(fd.get("id"));
  await prisma.employee.update({
    where: { id },
    data: { isActive: true, inactiveReason: null, inactiveDate: null, inactiveNote: null },
  });
  revalidatePath("/employees");
}