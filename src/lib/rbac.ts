import { getSessionUser } from "./auth";

export const can = (permissions: string[], required: string) =>
  permissions.includes("*") || permissions.includes(required);

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) throw new Error("UNAUTHENTICATED");
  return user;
}

export async function requirePermission(required: string) {
  const user = await requireUser();
  if (!can(user.permissions, required)) throw new Error("FORBIDDEN");
  return user;
}
