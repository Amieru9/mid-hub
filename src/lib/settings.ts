import { prisma } from "./prisma";

export type AppSettings = {
  baseTaxRate: number;
  surchargeTaxRate: number;
  thresholdMode: "PER_EMPLOYEE" | "GLOBAL";
  thresholdValue: number;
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
  };
}