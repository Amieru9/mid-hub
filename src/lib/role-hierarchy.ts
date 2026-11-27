export function canCreateUserWithRole(actorRole: string, targetRole: string): boolean {
  if (actorRole === "SUPERADMIN") return targetRole !== "SUPERADMIN";
  if (actorRole === "ADMIN") return targetRole === "USER";
  return false;
}

export function canManageUser(actorRole: string, targetRole: string): boolean {
  if (actorRole === "SUPERADMIN") return true;
  if (actorRole === "ADMIN") return targetRole === "USER";
  return false;
}