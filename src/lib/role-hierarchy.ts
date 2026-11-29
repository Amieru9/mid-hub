export function canCreateUserWithRole(actorRole: string, targetRole: string): boolean {
  if (actorRole === "SUPERADMIN") return targetRole !== "SUPERADMIN"; // SUPERADMIN created only via seed
  if (actorRole === "DIVISION_ADMIN") return targetRole === "SECTION_ADMIN" || targetRole === "USER";
  if (actorRole === "SECTION_ADMIN") return targetRole === "USER";
  return false;
}

export function canManageUser(actorRole: string, targetRole: string): boolean {
  if (actorRole === "SUPERADMIN") return true;
  if (actorRole === "DIVISION_ADMIN") return targetRole === "SECTION_ADMIN" || targetRole === "USER";
  if (actorRole === "SECTION_ADMIN") return targetRole === "USER";
  return false;
}