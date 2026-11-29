import { timeToMinutes } from "./time-utils";
import type { AppSettings } from "./settings";
import { eachDay, isWeekend } from "./date";
import { holidayFor, isNonWorking, loadHolidays, type HolidayRow } from "./holidays";
import type { TypeCfg } from "./employment";

// ───────────────────────── Types ─────────────────────────
export type HolidayTag = { kind: "PAID" | "WORKED"; name: string; extraRate?: number | null };

export type DtrInput = {
  date: Date; timeIn: string; timeOut: string;
  shiftStart: string; shiftEnd: string;
  isFlexible?: boolean;
  flexInEnd?: string | null;
  synthesizedHours?: number;
  holiday?: HolidayTag;               // NEW
};

export type DayComputation = {
  date: Date; dayOfWeek: number; isWeekend: boolean;
  timeIn: string; timeOut: string; shiftStart: string; shiftEnd: string;
  lateMinutes: number; undertimeMinutes: number;
  regularMinutes: number; otMinutes: number;
  minuteRate: number;
  regularPay: number; otPay: number;
  holidayPay: number;                 // NEW: flat holiday pay, or the worked-holiday bonus
  lateDeduction: number; undertimeDeduction: number;
  totalPay: number; notes: string[];
};

export type PayrollSummary = {
  payBasis: "DTR_DAILY" | "FIXED_DAILY" | "FIXED_MONTHLY";   // NEW
  fixedNote?: string;                                         // NEW
  days: DayComputation[];
  totalRegularPay: number; totalOtPay: number; totalHolidayPay: number; grossPay: number;
  totalLateMinutes: number; totalUndertimeMinutes: number; totalOtMinutes: number;
  totalLateDeductions: number; totalUndertimeDeductions: number;
  capEnabled: boolean; capDays: number;                       // NEW
  monthlyCap: number; capped: boolean; excessPay: number; payableGross: number;
  headroomRemaining: number;
  ytdGrossBefore: number; ytdGrossAfter: number;
  threshold: number; thresholdMode: "PER_EMPLOYEE" | "GLOBAL";
  surchargeApplied: boolean; taxExempt: boolean;
  baseTaxRate: number; surchargeTaxRate: number; effectiveTaxRate: number;
  taxAmount: number; netPay: number;
};

const MIN_OT_MIN = 120;
const MAX_OT_MIN = 180;
const STANDARD_HOURS = 8;              // an 8-hour paid status = one full day's rate
export const MONTH_BASIS_DAYS = 30;    // per-employee tax threshold = daily rate × 30 × 12
export const r2 = (n: number) => Math.round(n * 100) / 100;

// ───────────────────────── Day computation ─────────────────────────
function computeBase(entry: DtrInput, dailyRate: number): DayComputation {
  const dow = entry.date.getUTCDay();
  const isWknd = dow === 0 || dow === 6;
  const sStart = timeToMinutes(entry.shiftStart);
  const sEnd = timeToMinutes(entry.shiftEnd);
  const sDur = Math.max(1, sEnd - sStart);
  const tIn = timeToMinutes(entry.timeIn);
  const tOut = timeToMinutes(entry.timeOut);
  const rate = dailyRate / sDur;
  const notes: string[] = [];

  if (entry.synthesizedHours !== undefined && entry.synthesizedHours !== null) {
    const mins = Math.round(entry.synthesizedHours * 60);
    // CHANGED: pay = share of a full day (8h = 100% of the daily rate), not minutes × per-minute rate,
    // which paid an 8h status only 8/9 of the daily rate on a 9-hour shift span.
    const pay = r2(dailyRate * (entry.synthesizedHours / STANDARD_HOURS));
    notes.push(`Auto-hours from status (${entry.synthesizedHours}h).`);
    return {
      date: entry.date, dayOfWeek: dow, isWeekend: isWknd,
      timeIn: entry.timeIn, timeOut: entry.timeOut,
      shiftStart: entry.shiftStart, shiftEnd: entry.shiftEnd,
      lateMinutes: 0, undertimeMinutes: 0,
      regularMinutes: mins, otMinutes: 0,
      minuteRate: rate, regularPay: pay, otPay: 0, holidayPay: 0,
      lateDeduction: 0, undertimeDeduction: 0,
      totalPay: pay, notes,
    };
  }

  if (isWknd) {
    const worked = Math.max(0, tOut - tIn);
    const otPay = r2(worked * rate);
    notes.push("Weekend — whole worked time counted as OT.");
    return {
      date: entry.date, dayOfWeek: dow, isWeekend: true,
      timeIn: entry.timeIn, timeOut: entry.timeOut,
      shiftStart: entry.shiftStart, shiftEnd: entry.shiftEnd,
      lateMinutes: 0, undertimeMinutes: 0,
      regularMinutes: 0, otMinutes: worked,
      minuteRate: rate, regularPay: 0, otPay, holidayPay: 0,
      lateDeduction: 0, undertimeDeduction: 0,
      totalPay: otPay, notes,
    };
  }

  if (entry.isFlexible) {
    const flexEndMin = entry.flexInEnd ? timeToMinutes(entry.flexInEnd) : sStart + 120;
    const isLate = tIn > flexEndMin;
    const lateMinutes = isLate ? tIn - flexEndMin : 0;
    const worked = Math.max(0, tOut - tIn);
    const regularMinutes = Math.min(worked, sDur);
    const otRaw = Math.max(0, worked - sDur);
    let otMinutes = 0;
    if (otRaw > 0) {
      if (isLate) notes.push(`OT void — past flex-in window by ${lateMinutes} min.`);
      else if (otRaw < MIN_OT_MIN) notes.push(`OT void — ${otRaw} min below 2h min.`);
      else {
        otMinutes = Math.min(otRaw, MAX_OT_MIN);
        if (otRaw > MAX_OT_MIN) notes.push(`OT capped at 3h (raw ${otRaw} min).`);
      }
    }
    const lateDeduction = r2(lateMinutes * rate);
    const regularPay = r2(Math.max(0, regularMinutes * rate - lateDeduction));
    const otPay = r2(otMinutes * rate);
    return {
      date: entry.date, dayOfWeek: dow, isWeekend: false,
      timeIn: entry.timeIn, timeOut: entry.timeOut,
      shiftStart: entry.shiftStart, shiftEnd: entry.shiftEnd,
      lateMinutes, undertimeMinutes: Math.max(0, sDur - worked),
      regularMinutes, otMinutes,
      minuteRate: rate, regularPay, otPay, holidayPay: 0,
      lateDeduction, undertimeDeduction: 0,
      totalPay: r2(regularPay + otPay), notes,
    };
  }

  const isLate = tIn > sStart;
  const lateMinutes = isLate ? tIn - sStart : 0;
  const undertimeMinutes = Math.max(0, sEnd - tOut);
  const effIn = Math.max(tIn, sStart);
  const effOut = Math.min(tOut, sEnd);
  const regularMinutes = Math.max(0, effOut - effIn);
  const otRaw = Math.max(0, tOut - sEnd);
  let otMinutes = 0;
  if (otRaw > 0) {
    if (isLate) notes.push(`OT void — late by ${lateMinutes} min.`);
    else if (otRaw < MIN_OT_MIN) notes.push(`OT void — ${otRaw} min below 2h min.`);
    else {
      otMinutes = Math.min(otRaw, MAX_OT_MIN);
      if (otRaw > MAX_OT_MIN) notes.push(`OT capped at 3h (raw ${otRaw} min).`);
    }
  }
  const lateDeduction = r2(lateMinutes * rate);
  const undertimeDeduction = r2(undertimeMinutes * rate);
  const regularPay = r2(Math.max(0, dailyRate - lateDeduction - undertimeDeduction));
  const otPay = r2(otMinutes * rate);
  return {
    date: entry.date, dayOfWeek: dow, isWeekend: false,
    timeIn: entry.timeIn, timeOut: entry.timeOut,
    shiftStart: entry.shiftStart, shiftEnd: entry.shiftEnd,
    lateMinutes, undertimeMinutes, regularMinutes, otMinutes,
    minuteRate: rate, regularPay, otPay, holidayPay: 0, lateDeduction, undertimeDeduction,
    totalPay: r2(regularPay + otPay), notes,
  };
}

export function computeDay(entry: DtrInput, dailyRate: number, settings: AppSettings): DayComputation {
  // Unworked holiday: flat rate from settings
  if (entry.holiday?.kind === "PAID") {
    const dow = entry.date.getUTCDay();
    const pay = r2(dailyRate * settings.holidayPayRate);
    return {
      date: entry.date, dayOfWeek: dow, isWeekend: dow === 0 || dow === 6,
      timeIn: "—", timeOut: "—", shiftStart: entry.shiftStart, shiftEnd: entry.shiftEnd,
      lateMinutes: 0, undertimeMinutes: 0, regularMinutes: 0, otMinutes: 0,
      minuteRate: 0, regularPay: 0, otPay: 0, holidayPay: pay,
      lateDeduction: 0, undertimeDeduction: 0, totalPay: pay,
      notes: [`Holiday pay — ${entry.holiday.name} (${settings.holidayPayRate}× daily rate).`],
    };
  }

  const base = computeBase(entry, dailyRate);

  // Worked on a holiday: normal pay + optional bonus
  if (entry.holiday?.kind === "WORKED") {
    const extra = entry.holiday.extraRate ?? settings.holidayWorkedExtraRate;
    if (extra > 0) {
      const bonus = r2(dailyRate * extra);
      return {
        ...base,
        holidayPay: bonus,
        totalPay: r2(base.totalPay + bonus),
        notes: [...base.notes, `Holiday work bonus — ${entry.holiday.name} (+${extra}× daily rate).`],
      };
    }
    base.notes.push(`Worked on holiday — ${entry.holiday.name} (no bonus set).`);
  }
  return base;
}

// ───────────────────────── Cap / YTD / tax helpers ─────────────────────────
function applyCap(grossPay: number, holidayPay: number, dailyRate: number, s: AppSettings) {
  const monthlyCap = r2(dailyRate * s.capDays);
  const capBase = s.capIncludesHoliday ? grossPay : r2(grossPay - holidayPay);
  const capped = s.capEnabled && capBase > monthlyCap;
  const excessPay = capped ? r2(capBase - monthlyCap) : 0;
  return {
    monthlyCap, capped, excessPay,
    payableGross: r2(grossPay - excessPay),
    headroomRemaining: s.capEnabled ? Math.max(0, r2(monthlyCap - capBase)) : 0,
  };
}

function monthPayable(list: DtrInput[], dailyRate: number, s: AppSettings) {
  const ds = list.map(e => computeDay(e, dailyRate, s));
  const gross = r2(ds.reduce((t, d) => t + d.totalPay, 0));
  const hol = r2(ds.reduce((t, d) => t + d.holidayPay, 0));
  return applyCap(gross, hol, dailyRate, s).payableGross;
}

/** YTD = what was actually payable each prior month (capped per month). */
function ytdPayable(entries: DtrInput[], dailyRate: number, s: AppSettings) {
  const byMonth = new Map<string, DtrInput[]>();
  for (const e of entries) {
    const k = e.date.toISOString().slice(0, 7);
    const arr = byMonth.get(k);
    if (arr) arr.push(e); else byMonth.set(k, [e]);
  }
  let total = 0;
  for (const list of byMonth.values()) total += monthPayable(list, dailyRate, s);
  return r2(total);
}

function finishTax(payableGross: number, ytdBefore: number, threshold: number, taxExempt: boolean, s: AppSettings) {
  const ytdGrossAfter = r2(ytdBefore + payableGross);
  const surchargeApplied = ytdGrossAfter > threshold;
  const baseTaxRate = taxExempt ? 0 : s.baseTaxRate;
  const effectiveTaxRate = r2(baseTaxRate + (surchargeApplied ? s.surchargeTaxRate : 0));
  const taxAmount = r2(payableGross * (effectiveTaxRate / 100));
  return {
    ytdGrossAfter, surchargeApplied, baseTaxRate, effectiveTaxRate, taxAmount,
    netPay: r2(payableGross - taxAmount),
  };
}

// ───────────────────────── DTR-based payroll ─────────────────────────
export function computePayroll(
  monthEntries: DtrInput[],
  priorYtdEntries: DtrInput[],
  dailyRate: number,
  taxExempt: boolean,
  settings: AppSettings,
): PayrollSummary {
  const days = monthEntries
    .map(e => computeDay(e, dailyRate, settings))
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const sum = (f: (d: DayComputation) => number) => r2(days.reduce((s, d) => s + f(d), 0));

  const totalRegularPay = sum(d => d.regularPay);
  const totalOtPay = sum(d => d.otPay);
  const totalHolidayPay = sum(d => d.holidayPay);
  const grossPay = r2(totalRegularPay + totalOtPay + totalHolidayPay);

  const cap = applyCap(grossPay, totalHolidayPay, dailyRate, settings);
  const ytdGrossBefore = ytdPayable(priorYtdEntries, dailyRate, settings);
  const threshold = settings.thresholdMode === "PER_EMPLOYEE"
    ? r2(dailyRate * MONTH_BASIS_DAYS * 12)
    : settings.thresholdValue;
  const tax = finishTax(cap.payableGross, ytdGrossBefore, threshold, taxExempt, settings);

  return {
    payBasis: "DTR_DAILY", days,
    totalRegularPay, totalOtPay, totalHolidayPay, grossPay,
    totalLateMinutes: days.reduce((s, d) => s + d.lateMinutes, 0),
    totalUndertimeMinutes: days.reduce((s, d) => s + d.undertimeMinutes, 0),
    totalOtMinutes: days.reduce((s, d) => s + d.otMinutes, 0),
    totalLateDeductions: sum(d => d.lateDeduction),
    totalUndertimeDeductions: sum(d => d.undertimeDeduction),
    capEnabled: settings.capEnabled, capDays: settings.capDays,
    ...cap,
    ytdGrossBefore, threshold, thresholdMode: settings.thresholdMode,
    taxExempt, surchargeTaxRate: settings.surchargeTaxRate,
    ...tax,
  };
}

// ───────────────────────── Fixed-pay payroll (COS etc.) ─────────────────────────
function computeFixed(
  amount: number, fullMonthly: number, priorYtd: number,
  basis: "FIXED_DAILY" | "FIXED_MONTHLY", note: string,
  taxExempt: boolean, settings: AppSettings,
): PayrollSummary {
  const threshold = settings.thresholdMode === "PER_EMPLOYEE" ? r2(fullMonthly * 12) : settings.thresholdValue;
  const tax = finishTax(amount, priorYtd, threshold, taxExempt, settings);
  return {
    payBasis: basis, fixedNote: note, days: [],
    totalRegularPay: amount, totalOtPay: 0, totalHolidayPay: 0, grossPay: amount,
    totalLateMinutes: 0, totalUndertimeMinutes: 0, totalOtMinutes: 0,
    totalLateDeductions: 0, totalUndertimeDeductions: 0,
    capEnabled: false, capDays: 0,
    monthlyCap: fullMonthly, capped: false, excessPay: 0, payableGross: amount, headroomRemaining: 0,
    ytdGrossBefore: priorYtd, threshold, thresholdMode: settings.thresholdMode,
    taxExempt, surchargeTaxRate: settings.surchargeTaxRate,
    ...tax,
  };
}

// ───────────────────────── Synthesising entries from DTR + attendance + holidays ─────────────────────────
export type SynthCtx = {
  divisionId: string | null;
  sectionId: string | null;
  paysHoliday: boolean;                                 // from the employment type
  windows: { start: Date; end: Date | null }[];         // contract windows; empty = no restriction
  holidays: HolidayRow[];                               // preloaded for the period
};

const inWindow = (ctx: SynthCtx, d: Date) =>
  ctx.windows.length === 0 || ctx.windows.some(w => d >= w.start && (!w.end || d <= w.end));

export async function synthesizeDtrEntries(
  employeeId: string,
  monthStart: Date,
  monthEnd: Date,
  shiftStart: string,
  shiftEnd: string,
  ctx?: SynthCtx,
): Promise<DtrInput[]> {
  const { prisma } = await import("./prisma");
  const [dtrs, attendances, statusConfigs] = await Promise.all([
    prisma.dtrEntry.findMany({ where: { employeeId, date: { gte: monthStart, lte: monthEnd } } }),
    prisma.attendance.findMany({ where: { employeeId, date: { gte: monthStart, lte: monthEnd } } }),
    prisma.attendanceStatusConfig.findMany({ where: { NOT: { autoDtrHours: null } } }),
  ]);
  const configByValue = new Map(statusConfigs.map(c => [c.value, c.autoDtrHours]));
  const key = (d: Date) => d.toISOString().slice(0, 10);
  const dtrDates = new Set(dtrs.map(d => key(d.date)));
  const attDates = new Set(attendances.map(a => key(a.date)));
  const holidayOn = (d: Date) => (ctx ? holidayFor(ctx.holidays, d, ctx.divisionId, ctx.sectionId) : undefined);

  const entries: DtrInput[] = [];

  // 1) Real DTR rows. If worked on a holiday (weekday) and applicable → tag for the bonus.
  for (const e of dtrs) {
    const h = holidayOn(e.date);
    const tagged = !!ctx && ctx.paysHoliday && !!h && isNonWorking(h) && !isWeekend(e.date) && inWindow(ctx, e.date);
    entries.push({
      date: e.date, timeIn: e.timeIn, timeOut: e.timeOut,
      shiftStart: e.shiftStart, shiftEnd: e.shiftEnd,
      isFlexible: e.isFlexible, flexInEnd: e.flexInEnd,
      holiday: tagged ? { kind: "WORKED", name: h!.name, extraRate: h!.workedExtraRate } : undefined,
    });
  }

  // 2) Attendance statuses without a DTR row
  for (const att of attendances) {
    if (dtrDates.has(key(att.date))) continue;

    if (att.status === "HOLIDAY" && ctx) {
      if (!ctx.paysHoliday) continue;                       // not applicable to this employee type
      entries.push({
        date: att.date, timeIn: shiftStart, timeOut: shiftEnd, shiftStart, shiftEnd,
        holiday: { kind: "PAID", name: holidayOn(att.date)?.name ?? "Holiday" },
      });
      continue;
    }

    const hours = configByValue.get(att.status);
    if (hours === null || hours === undefined) continue;
    entries.push({
      date: att.date, timeIn: shiftStart, timeOut: shiftEnd, shiftStart, shiftEnd,
      isFlexible: false, synthesizedHours: hours,
    });
  }

  // 3) Calendar holidays with no DTR and no attendance → flat holiday pay (applicable types, weekdays, inside contract)
  if (ctx && ctx.paysHoliday) {
    for (const d of eachDay(monthStart, monthEnd)) {
      const h = holidayOn(d);
      if (!h || !isNonWorking(h) || isWeekend(d) || !inWindow(ctx, d)) continue;
      const k = key(d);
      if (dtrDates.has(k) || attDates.has(k)) continue;
      entries.push({
        date: d, timeIn: shiftStart, timeOut: shiftEnd, shiftStart, shiftEnd,
        holiday: { kind: "PAID", name: h.name },
      });
    }
  }
  return entries;
}

// ───────────────────────── One entry point for every page ─────────────────────────
export type PayrollEmployee = {
  id: string;
  dailyRate: number | null;
  monthlyRate: number | null;
  taxExempt: boolean;
  sectionId: string | null;
  employmentTypeId: string | null;
  section?: { divisionId: string } | null;
  shift: { startTime: string; endTime: string } | null;
};

/**
 * Returns null when the employee can't be computed (no rate).
 * Pass `holidays` (loaded once for Jan 1 → month end) from the batch page to avoid a query per employee.
 */
export async function buildPayroll(
  emp: PayrollEmployee,
  month: string,
  settings: AppSettings,
  opts: { cfgFor: (typeId?: string | null, divisionId?: string | null) => TypeCfg | null; holidays?: HolidayRow[] },
): Promise<PayrollSummary | null> {
  const { prisma } = await import("./prisma");
  const [y, m] = month.split("-").map(Number);
  const monthStart = new Date(Date.UTC(y, m - 1, 1));
  const monthEnd = new Date(Date.UTC(y, m, 0));
  const yearStart = new Date(Date.UTC(y, 0, 1));
  const priorEnd = new Date(Date.UTC(y, m - 1, 0));
  const divisionId = emp.section?.divisionId ?? null;
  const cfg = opts.cfgFor(emp.employmentTypeId, divisionId);

  const contracts = await prisma.contract.findMany({
    where: { employeeId: emp.id },
    select: { startDate: true, endDate: true },
  });

  // ── Fixed pay (COS): no DTR ──
  if (cfg && cfg.payBasis !== "DTR_DAILY") {
    const days = cfg.fixedPayDays ?? MONTH_BASIS_DAYS;
    const basis = cfg.payBasis === "FIXED_MONTHLY" ? "FIXED_MONTHLY" : "FIXED_DAILY";
    const fullMonthly =
      basis === "FIXED_MONTHLY" && emp.monthlyRate
        ? emp.monthlyRate
        : (emp.dailyRate ?? 0) * days;
    if (!fullMonthly) return null;

    const fraction = (s: Date, e: Date) => {
      if (contracts.length === 0) return 1;
      const all = eachDay(s, e);
      const covered = all.filter(d => contracts.some(c => d >= c.startDate && (!c.endDate || d <= c.endDate)));
      return covered.length / all.length;
    };
    const amount = r2(fullMonthly * fraction(monthStart, monthEnd));
    let prior = 0;
    for (let mm = 1; mm < m; mm++) {
      prior += r2(fullMonthly * fraction(new Date(Date.UTC(y, mm - 1, 1)), new Date(Date.UTC(y, mm, 0))));
    }
    const note =
      basis === "FIXED_MONTHLY"
        ? `Fixed monthly pay (no DTR). Pro-rated by contract dates.`
        : `Fixed pay: daily rate × ${days} days (no DTR). Pro-rated by contract dates.`;
    return computeFixed(amount, r2(fullMonthly), r2(prior), basis, note, emp.taxExempt, settings);
  }

  // ── DTR-based ──
  if (!emp.dailyRate) return null;
  const shiftStart = emp.shift?.startTime ?? "07:00";
  const shiftEnd = emp.shift?.endTime ?? "16:00";
  const holidays = opts.holidays ?? (await loadHolidays(yearStart, monthEnd));
  const ctx: SynthCtx = {
    divisionId,
    sectionId: emp.sectionId,
    paysHoliday: cfg ? cfg.paysHoliday : true,           // legacy employees (no type) keep holiday pay
    windows: contracts.map(c => ({ start: c.startDate, end: c.endDate })),
    holidays,
  };

  const [monthEntries, priorEntries] = await Promise.all([
    synthesizeDtrEntries(emp.id, monthStart, monthEnd, shiftStart, shiftEnd, ctx),
    m > 1
      ? synthesizeDtrEntries(emp.id, yearStart, priorEnd, shiftStart, shiftEnd, ctx)
      : Promise.resolve([] as DtrInput[]),
  ]);
  return computePayroll(monthEntries, priorEntries, emp.dailyRate, emp.taxExempt, settings);
}