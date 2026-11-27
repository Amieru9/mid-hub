"use server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { hashPassword } from "@/lib/auth";
import { canCreateUserWithRole, canManageUser } from "@/lib/role-hierarchy";
import { logEvent } from "@/lib/debug-log";
import { revalidatePath } from "next/cache";

type State = { error: string };

export async function createUser(_p: State, fd: FormData): Promise<State> {
  let me;
  try { me = await requirePermission(PERMISSIONS.USER_MANAGE); }
  catch { return { error: "Not allowed." }; }

  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const roleId = String(fd.get("roleId") ?? "");
  if (!name || !email || password.length < 8 || !roleId)
    return { error: "Name, email, role required — password min 8 chars." };

  const role = await prisma.role.findUnique({ where: { id: roleId } });
  if (!role) return { error: "Role not found." };

  if (!canCreateUserWithRole(me.roleName, role.name))
    return { error: `${me.roleName} cannot create accounts with role ${role.name}.` };

  try {
    await prisma.user.create({
      data: { name, email, roleId, passwordHash: await hashPassword(password) },
    });
  } catch (e: any) {
    return { error: e?.code === "P2002" ? "Email already registered." : "Could not create." };
  }
  logEvent("user.create", { by: me.email, email, role: role.name });
  revalidatePath("/admin/users");
  return { error: "" };
}

export async function toggleUserActive(fd: FormData) {
  const me = await requirePermission(PERMISSIONS.USER_MANAGE);
  const id = String(fd.get("id"));
  if (id === me.id) throw new Error("You cannot disable your own account.");
  const target = await prisma.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
  if (!canManageUser(me.roleName, target.role.name))
    throw new Error("You cannot manage that user.");
  await prisma.user.update({ where: { id }, data: { isActive: !target.isActive } });
  logEvent("user.toggle", { by: me.email, target: target.email, active: !target.isActive });
  revalidatePath("/admin/users");
}

export async function updateUserRole(fd: FormData) {
  const me = await requirePermission(PERMISSIONS.USER_MANAGE);
  if (me.roleName !== "SUPERADMIN") throw new Error("Only SUPERADMIN can change roles.");
  const id = String(fd.get("id"));
  const roleId = String(fd.get("roleId"));
  if (id === me.id) throw new Error("You cannot change your own role.");
  const target = await prisma.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
  const newRole = await prisma.role.findUniqueOrThrow({ where: { id: roleId } });
  if (newRole.name === "SUPERADMIN") throw new Error("Cannot assign SUPERADMIN (seed-only).");
  await prisma.user.update({ where: { id }, data: { roleId } });
  logEvent("user.changeRole", { by: me.email, target: target.email, from: target.role.name, to: newRole.name });
  revalidatePath("/admin/users");
}

export async function deleteUser(fd: FormData) {
  const me = await requirePermission(PERMISSIONS.USER_MANAGE);
  if (me.roleName !== "SUPERADMIN") throw new Error("Only SUPERADMIN can delete users.");
  const id = String(fd.get("id"));
  if (id === me.id) throw new Error("You cannot delete yourself.");
  const target = await prisma.user.findUniqueOrThrow({ where: { id }, include: { role: true } });
  if (target.role.name === "SUPERADMIN") {
    const count = await prisma.user.count({ where: { role: { name: "SUPERADMIN" } } });
    if (count <= 1) throw new Error("Cannot delete the last SUPERADMIN.");
  }
  await prisma.user.delete({ where: { id } });
  logEvent("user.delete", { by: me.email, target: target.email });
  revalidatePath("/admin/users");
}