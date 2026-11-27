"use server";
import { prisma } from "@/lib/prisma";
import { getSessionUser, hashPassword, verifyPassword } from "@/lib/auth";
import { revalidatePath } from "next/cache";

type State = { error: string; ok?: string };

export async function updateProfile(_p: State, fd: FormData): Promise<State> {
  const me = await getSessionUser();
  if (!me) return { error: "Not authenticated." };

  const name = String(fd.get("name") ?? "").trim();
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (!name || !email) return { error: "Name and email required." };

  try {
    await prisma.user.update({ where: { id: me.id }, data: { name, email } });
  } catch (e: any) {
    return { error: e?.code === "P2002" ? "That email is already used." : "Could not save." };
  }
  revalidatePath("/account");
  revalidatePath("/");
  return { error: "", ok: "Profile updated." };
}

export async function changePassword(_p: State, fd: FormData): Promise<State> {
  const me = await getSessionUser();
  if (!me) return { error: "Not authenticated." };

  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const confirm = String(fd.get("confirm") ?? "");

  if (!current || !next) return { error: "Fill all fields." };
  if (next.length < 8) return { error: "New password must be at least 8 characters." };
  if (next !== confirm) return { error: "New passwords do not match." };

  const u = await prisma.user.findUnique({ where: { id: me.id } });
  if (!u) return { error: "User not found." };
  if (!(await verifyPassword(current, u.passwordHash)))
    return { error: "Current password is incorrect." };

  await prisma.user.update({
    where: { id: me.id },
    data: { passwordHash: await hashPassword(next) },
  });
  return { error: "", ok: "Password changed." };
}