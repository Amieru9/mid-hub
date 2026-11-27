"use server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { logEvent } from "@/lib/debug-log";
import { revalidatePath } from "next/cache";

type State = { error: string; ok?: string };

export async function createRole(_p: State, fd: FormData): Promise<State> {
  let me;
  try { me = await requirePermission(PERMISSIONS.ROLE_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const name = String(fd.get("name") ?? "").trim().toUpperCase().replace(/\s+/g, "_");
  const description = String(fd.get("description") ?? "").trim() || null;
  const permissions = fd.getAll("permissions").map(String);

  if (!name) return { error: "Role name required." };
  if (permissions.length === 0) return { error: "Select at least one permission." };

  try {
    await prisma.role.create({
      data: { name, description, permissions: JSON.stringify(permissions) },
    });
  } catch (e: any) {
    return { error: e?.code === "P2002" ? "Role name already exists." : "Could not create." };
  }
  logEvent("role.create", { by: me.email, name });
  revalidatePath("/admin/roles");
  return { error: "", ok: `Role "${name}" created.` };
}

export async function updateRolePermissions(_p: State, fd: FormData): Promise<State> {
  let me;
  try { me = await requirePermission(PERMISSIONS.ROLE_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const id = String(fd.get("id") ?? "");
  const description = String(fd.get("description") ?? "").trim() || null;
  const permissions = fd.getAll("permissions").map(String);

  const role = await prisma.role.findUnique({ where: { id } });
  if (!role) return { error: "Role not found." };
  if (role.name === "SUPERADMIN") return { error: "SUPERADMIN role is locked." };
  if (permissions.length === 0) return { error: "Select at least one permission." };

  await prisma.role.update({
    where: { id },
    data: { permissions: JSON.stringify(permissions), description },
  });
  logEvent("role.update", { by: me.email, role: role.name });
  revalidatePath("/admin/roles");
  return { error: "", ok: "Permissions updated." };
}

export async function deleteRole(fd: FormData) {
  const me = await requirePermission(PERMISSIONS.ROLE_MANAGE);
  const id = String(fd.get("id"));

  const role = await prisma.role.findUniqueOrThrow({
    where: { id }, include: { _count: { select: { users: true } } },
  });
  if (role.isSystem) throw new Error("System roles cannot be deleted.");
  if (role._count.users > 0) throw new Error("Reassign users before deleting.");

  await prisma.role.delete({ where: { id } });
  logEvent("role.delete", { by: me.email, role: role.name });
  revalidatePath("/admin/roles");
}