import type { SessionUser } from "./auth";

export type Scope = {
  divisionId: string | null;
  sectionId: string | null;
  employeeId: string | null;
  isGlobal: boolean;
};

export function getScope(user: SessionUser): Scope {
  if (user.roleName === "SUPERADMIN") {
    return { divisionId: null, sectionId: null, employeeId: null, isGlobal: true };
  }
  if (user.roleName === "DIVISION_ADMIN") {
    return { divisionId: user.divisionId ?? null, sectionId: null, employeeId: null, isGlobal: false };
  }
  if (user.roleName === "SECTION_ADMIN") {
    return { divisionId: null, sectionId: user.sectionId ?? null, employeeId: null, isGlobal: false };
  }
  // USER
  return { divisionId: null, sectionId: null, employeeId: user.employeeId ?? null, isGlobal: false };
}

/**
 * Returns a Prisma where fragment that restricts a query to what the user can see.
 * Apply to every `employee`, `attendance`, `dtrEntry`, and payroll query.
 */
export function employeeWhere(user: SessionUser): Record<string, unknown> {
  const s = getScope(user);
  if (s.isGlobal) return {};
  if (s.sectionId) return { sectionId: s.sectionId };
  if (s.divisionId) return { section: { divisionId: s.divisionId } };
  if (s.employeeId) return { id: s.employeeId };
  return { id: "__none__" }; // no access
}

export function attendanceWhere(user: SessionUser): Record<string, unknown> {
  const s = getScope(user);
  if (s.isGlobal) return {};
  if (s.sectionId) return { employee: { sectionId: s.sectionId } };
  if (s.divisionId) return { employee: { section: { divisionId: s.divisionId } } };
  if (s.employeeId) return { employeeId: s.employeeId };
  return { id: "__none__" };
}

export function dtrWhere(user: SessionUser): Record<string, unknown> {
  const s = getScope(user);
  if (s.isGlobal) return {};
  if (s.sectionId) return { employee: { sectionId: s.sectionId } };
  if (s.divisionId) return { employee: { section: { divisionId: s.divisionId } } };
  if (s.employeeId) return { employeeId: s.employeeId };
  return { id: "__none__" };
}