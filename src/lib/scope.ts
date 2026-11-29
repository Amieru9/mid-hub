import type { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "./auth";

export type Scope = {
  divisionId: string | null;
  sectionId: string | null;
  employeeId: string | null;
  isGlobal: boolean;
};

export function getScope(user: SessionUser): Scope {
  // SUPERADMIN is always global, whatever its Role row says
  if (user.roleName === "SUPERADMIN" || user.scopeLevel === "GLOBAL")
    return { divisionId: null, sectionId: null, employeeId: null, isGlobal: true };
  if (user.scopeLevel === "DIVISION")
    return { divisionId: user.divisionId, sectionId: null, employeeId: null, isGlobal: false };
  if (user.scopeLevel === "SECTION")
    return { divisionId: null, sectionId: user.sectionId, employeeId: null, isGlobal: false };
  return { divisionId: null, sectionId: null, employeeId: user.employeeId, isGlobal: false };
}

const NONE = "__none__";

export function employeeWhere(user: SessionUser): Prisma.EmployeeWhereInput {
  const s = getScope(user);
  if (s.isGlobal) return {};
  if (s.sectionId) return { sectionId: s.sectionId };
  if (s.divisionId) return { section: { divisionId: s.divisionId } };
  if (s.employeeId) return { id: s.employeeId };
  return { id: NONE };
}

export function attendanceWhere(user: SessionUser): Prisma.AttendanceWhereInput {
  const s = getScope(user);
  if (s.isGlobal) return {};
  if (s.sectionId) return { employee: { sectionId: s.sectionId } };
  if (s.divisionId) return { employee: { section: { divisionId: s.divisionId } } };
  if (s.employeeId) return { employeeId: s.employeeId };
  return { id: NONE };
}

export function dtrWhere(user: SessionUser): Prisma.DtrEntryWhereInput {
  const s = getScope(user);
  if (s.isGlobal) return {};
  if (s.sectionId) return { employee: { sectionId: s.sectionId } };
  if (s.divisionId) return { employee: { section: { divisionId: s.divisionId } } };
  if (s.employeeId) return { employeeId: s.employeeId };
  return { id: NONE };
}

/**
 * Employee IDs (from a form) that the user is allowed to touch.
 * IMPORTANT: combine with AND. Spreading `...employeeWhere(user)` next to an
 * `id` filter lets a SELF-scope `{ id: own }` silently replace your `{ id: { in } }`.
 */
export async function filterToScope(user: SessionUser, ids: string[]): Promise<string[]> {
  const { prisma } = await import("./prisma");
  const rows = await prisma.employee.findMany({
    where: { AND: [employeeWhere(user), { id: { in: ids } }] },
    select: { id: true },
  });
  return rows.map(r => r.id);
}

export async function assertInScope(user: SessionUser, employeeId: string) {
  if ((await filterToScope(user, [employeeId])).length === 0) throw new Error("Employee not in your scope");
}