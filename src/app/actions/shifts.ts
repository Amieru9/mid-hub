"use server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { isHHmm } from "@/lib/time-utils";
import { revalidatePath } from "next/cache";

type State = { error: string };

export async function createShift(_p: State, fd: FormData): Promise<State> {
  try { await requirePermission(PERMISSIONS.SHIFT_MANAGE); } catch { return { error: "Not allowed." }; }
  const name = String(fd.get("name") ?? "").trim();
  const start = String(fd.get("startTime") ?? "");
  const end = String(fd.get("endTime") ?? "");
  if (!name) return { error: "Name required." };
  if (!isHHmm(start) || !isHHmm(end)) return { error: "Invalid time." };
  if (start >= end) return { error: "Start must be earlier than end." };
  try { await prisma.shift.create({ data: { name, startTime: start, endTime: end } }); }
  catch (e: any) { return { error: e?.code === "P2002" ? "Shift name already exists." : "Could not create." }; }
  revalidatePath("/shifts");
  return { error: "" };
}

export async function updateShift(_p: State, fd: FormData): Promise<State> {
  try { await requirePermission(PERMISSIONS.SHIFT_MANAGE); } catch { return { error: "Not allowed." }; }
  const id = String(fd.get("id") ?? "");
  const name = String(fd.get("name") ?? "").trim();
  const start = String(fd.get("startTime") ?? "");
  const end = String(fd.get("endTime") ?? "");
  if (!id || !name || !isHHmm(start) || !isHHmm(end) || start >= end) return { error: "Invalid input." };
  await prisma.shift.update({ where: { id }, data: { name, startTime: start, endTime: end } });
  revalidatePath("/shifts");
  return { error: "" };
}

export async function deleteShift(fd: FormData) {
  await requirePermission(PERMISSIONS.SHIFT_MANAGE);
  const id = String(fd.get("id"));
  const used = await prisma.employee.count({ where: { shiftId: id } });
  if (used > 0) throw new Error("Reassign employees first.");
  await prisma.shift.delete({ where: { id } });
  revalidatePath("/shifts");
}