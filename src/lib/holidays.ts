import { dk } from "./date";

export async function loadHolidays(start: Date, end: Date) {
  const { prisma } = await import("./prisma");   // dynamic, same pattern as payroll.ts
  return prisma.holiday.findMany({ where: { isActive: true, date: { gte: start, lte: end } } });
}
export type HolidayRow = Awaited<ReturnType<typeof loadHolidays>>[number];

/** Section holiday beats division holiday beats nationwide. */
export function holidayFor(list: HolidayRow[], date: Date, divisionId?: string | null, sectionId?: string | null) {
  const k = dk(date);
  let best: HolidayRow | undefined;
  let bestRank = -1;
  for (const h of list) {
    if (dk(h.date) !== k) continue;
    if (h.divisionId && h.divisionId !== divisionId) continue;
    if (h.sectionId && h.sectionId !== sectionId) continue;
    const rank = h.sectionId ? 2 : h.divisionId ? 1 : 0;
    if (rank > bestRank) { best = h; bestRank = rank; }
  }
  return best;
}

/** SPECIAL_WORKING days are normal working days. */
export const isNonWorking = (h?: { type: string } | null) => !!h && h.type !== "SPECIAL_WORKING";