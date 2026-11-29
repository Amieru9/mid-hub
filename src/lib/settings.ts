import { prisma } from "./prisma";

export type AppSettings = {
  baseTaxRate: number;
  surchargeTaxRate: number;
  thresholdMode: "PER_EMPLOYEE" | "GLOBAL";
  thresholdValue: number;
  // holiday pay (applies only to employment types with paysHoliday)
  holidayPayRate: number;          // × daily rate, unworked holiday
  holidayWorkedExtraRate: number;  // extra × daily rate when the holiday is worked
  // budget cap
  capEnabled: boolean;
  capDays: number;                 // cap = dailyRate × capDays per month
  capIncludesHoliday: boolean;
};

export async function getSettings(): Promise<AppSettings> {
  const s = await prisma.settings.upsert({
    where: { id: "singleton" },
    update: {},
    create: { id: "singleton" },
  });
  return {
    baseTaxRate: s.baseTaxRate,
    surchargeTaxRate: s.surchargeTaxRate,
    thresholdMode: s.thresholdMode === "GLOBAL" ? "GLOBAL" : "PER_EMPLOYEE",
    thresholdValue: s.thresholdValue,
    holidayPayRate: s.holidayPayRate,
    holidayWorkedExtraRate: s.holidayWorkedExtraRate,
    capEnabled: s.capEnabled,
    capDays: s.capDays,
    capIncludesHoliday: s.capIncludesHoliday,
  };
}