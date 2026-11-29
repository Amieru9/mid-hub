import { prisma } from "./prisma";

export type TypeCfg = {
  id: string; code: string; name: string;
  hasDtr: boolean; termMonths: number | null; renewable: boolean;
  payBasis: string; fixedPayDays: number | null; paysHoliday: boolean;
};

/** Loads all types + division overrides once; resolve per employee in memory. */
export async function loadTypeConfigs() {
  const [types, overrides] = await Promise.all([
    prisma.employmentType.findMany(),
    prisma.employmentTypeOverride.findMany(),
  ]);
  const byId = new Map(types.map(t => [t.id, t]));
  const ov = new Map(overrides.map(o => [`${o.employmentTypeId}|${o.divisionId}`, o]));

  return function cfgFor(typeId?: string | null, divisionId?: string | null): TypeCfg | null {
    if (!typeId) return null;
    const t = byId.get(typeId);
    if (!t) return null;
    const o = divisionId ? ov.get(`${typeId}|${divisionId}`) : undefined;
    return {
      id: t.id, code: t.code, name: t.name, renewable: t.renewable,
      hasDtr:       o?.hasDtr       ?? t.hasDtr,
      termMonths:   o?.termMonths   ?? t.termMonths,
      payBasis:     o?.payBasis     ?? t.payBasis,
      fixedPayDays: o?.fixedPayDays ?? t.fixedPayDays,
      paysHoliday:  o?.paysHoliday  ?? t.paysHoliday,
    };
  };
}

/** Legacy employees with no type behave as before: DTR-based. */
export const usesDtr = (c: TypeCfg | null) => (c ? c.hasDtr : true);