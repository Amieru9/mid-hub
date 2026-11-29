"use server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { isHHmm } from "@/lib/time-utils";
import { revalidatePath } from "next/cache";

type State = { error: string };

function readForm(fd: FormData) {
  const isFlexible = fd.get("isFlexible") === "on";
  return {
    name: String(fd.get("name") ?? "").trim(),
    startTime: String(fd.get("startTime") ?? ""),
    endTime: String(fd.get("endTime") ?? ""),
    isFlexible,
    flexInStart: isFlexible ? String(fd.get("flexInStart") ?? "") || null : null,
    flexInEnd:   isFlexible ? String(fd.get("flexInEnd")   ?? "") || null : null,
  };
}

function validate(v: ReturnType<typeof readForm>): string | null {
  if (!v.name) return "Name required.";
  if (!isHHmm(v.startTime) || !isHHmm(v.endTime)) return "Invalid shift time.";
  if (v.startTime >= v.endTime) return "Start must be before end.";
  if (v.isFlexible) {
    if (!v.flexInStart || !v.flexInEnd) return "Flexible shifts need flex-in start & end.";
    if (!isHHmm(v.flexInStart) || !isHHmm(v.flexInEnd)) return "Invalid flex window time.";
    if (v.flexInStart > v.flexInEnd) return "Flex-in start must be before flex-in end.";
  }
  return null;
}

export async function createShift(_p: State, fd: FormData): Promise<State> {
  try { await requirePermission(PERMISSIONS.SHIFT_MANAGE); } catch { return { error: "Not allowed." }; }
  const v = readForm(fd);
  const err = validate(v);
  if (err) return { error: err };
  try { await prisma.shift.create({ data: v }); }
  catch (e: any) { return { error: e?.code === "P2002" ? "Shift name already exists." : "Could not create." }; }
  revalidatePath("/shifts");
  return { error: "" };
}

export async function updateShift(_p: State, fd: FormData): Promise<State> {
  try { await requirePermission(PERMISSIONS.SHIFT_MANAGE); } catch { return { error: "Not allowed." }; }
  const id = String(fd.get("id") ?? "");
  const v = readForm(fd);
  const err = validate(v);
  if (!id || err) return { error: err ?? "Invalid input." };
  try { await prisma.shift.update({ where: { id }, data: v }); }
  catch { return { error: "Could not update." }; }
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