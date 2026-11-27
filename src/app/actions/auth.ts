"use server";
import { prisma } from "@/lib/prisma";
import { createSession, destroySession, verifyPassword } from "@/lib/auth";
import { logEvent } from "@/lib/debug-log";
import { redirect } from "next/navigation";

export async function loginAction(_prev: { error: string }, fd: FormData) {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!email || !password) return { error: "Email and password required." };

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive || !(await verifyPassword(password, user.passwordHash))) {
    logEvent("auth.loginFailed", { email });
    return { error: "Invalid credentials." };
  }
  logEvent("auth.login", { email });
  await createSession(user.id);
  redirect("/dashboard");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}