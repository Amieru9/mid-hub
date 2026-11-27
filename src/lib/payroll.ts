import { timeToMinutes } from "./time-utils";
import type { AppSettings } from "./settings";

export type DtrInput = {
  date: Date; timeIn: string; timeOut: string;
  shiftStart: string; shiftEnd: string;
};

export type DayComputation = {
  date: Date; dayOfWeek: number; isWeekend: boolean;
  timeIn: string; timeOut: string; shiftStart: string; shiftEnd: string;
  lateMinutes: number; undertimeMinutes: number;
  regularMinutes: number; otMinutes: number;
  minuteRate: number;
  regularPay: number; otPay: number;
  lateDeduction: number; undertimeDeduction: number;
  totalPay: number; notes: string[];
};

export type PayrollSummary = {
  days: DayComputation[];
  totalRegularPay: number; totalOtPay: number; grossPay: number;
  totalLateMinutes: number; totalUndertimeMinutes: number; totalOtMinutes: number;
  totalLateDeductions: number; totalUndertimeDeductions: number;
  monthlyCap: number; capped: boolean; excessPay: number; payableGross: number;
  headroomRemaining: number;
  ytdGrossBefore: number;  // YTD excluding this month
  ytdGrossAfter: number;   // YTD including this month
  threshold: number;
  thresholdMode: "PER_EMPLOYEE" | "GLOBAL";
  surchargeApplied: boolean;
  taxExempt: boolean;
  baseTaxRate: number; surchargeTaxRate: number; effectiveTaxRate: number;
  taxAmount: number; netPay: number;
};

const MIN_OT_MIN = 120;
const MAX_OT_MIN = 180;
export const r2 = (n: number) => Math.round(n * 100) / 100;

export function computeDay(entry: DtrInput, dailyRate: number): DayComputation {
  const dow = entry.date.getUTCDay();
  const isWeekend = dow === 0 || dow === 6;
  const sStart = timeToMinutes(entry.shiftStart);
  const sEnd   = timeToMinutes(entry.shiftEnd);
  const sDur   = Math.max(1, sEnd - sStart);
  const tIn    = timeToMinutes(entry.timeIn);
  const tOut   = timeToMinutes(entry.timeOut);
  const rate   = dailyRate / sDur;
  const notes: string[] = [];

  if (isWeekend) {
    const worked = Math.max(0, tOut - tIn);
    const otPay = r2(worked * rate);
    notes.push("Weekend — whole worked time counted as OT.");
    return {
      date: entry.date, dayOfWeek: dow, isWeekend: true,
      timeIn: entry.timeIn, timeOut: entry.timeOut,
      shiftStart: entry.shiftStart, shiftEnd: entry.shiftEnd,
      lateMinutes: 0, undertimeMinutes: 0, regularMinutes: 0, otMinutes: worked,
      minuteRate: rate, regularPay: 0, otPay, lateDeduction: 0, undertimeDeduction: 0,
      totalPay: otPay, notes,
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
    minuteRate: rate, regularPay, otPay, lateDeduction, undertimeDeduction,
    totalPay: r2(regularPay + otPay), notes,
  };
}

function sumEntries(entries: DtrInput[], dailyRate: number): number {
  return r2(entries.reduce((s, e) => {
    const d = computeDay(e, dailyRate);
    return s + d.totalPay;
  }, 0));
}

export function computePayroll(
  monthEntries: DtrInput[],
  priorYtdEntries: DtrInput[],
  dailyRate: number,
  taxExempt: boolean,
  settings: AppSettings,
): PayrollSummary {
  const days = monthEntries
    .map(e => computeDay(e, dailyRate))
    .sort((a, b) => a.date.getTime() - b.date.getTime());

  const sum = (f: (d: DayComputation) => number) => r2(days.reduce((s, d) => s + f(d), 0));

  const totalRegularPay = sum(d => d.regularPay);
  const totalOtPay = sum(d => d.otPay);
  const totalLateMinutes = days.reduce((s, d) => s + d.lateMinutes, 0);
  const totalUndertimeMinutes = days.reduce((s, d) => s + d.undertimeMinutes, 0);
  const totalOtMinutes = days.reduce((s, d) => s + d.otMinutes, 0);
  const totalLateDeductions = sum(d => d.lateDeduction);
  const totalUndertimeDeductions = sum(d => d.undertimeDeduction);

  const grossPay = r2(totalRegularPay + totalOtPay);
  const monthlyCap = r2(dailyRate * 30);
  const capped = grossPay > monthlyCap;
  const excessPay = capped ? r2(grossPay - monthlyCap) : 0;
  const payableGross = capped ? monthlyCap : grossPay;
  const headroomRemaining = Math.max(0, r2(monthlyCap - grossPay));

  // Yearly tracking
  const ytdGrossBefore = sumEntries(priorYtdEntries, dailyRate);
  const ytdGrossAfter = r2(ytdGrossBefore + grossPay);

  const threshold = settings.thresholdMode === "PER_EMPLOYEE"
    ? r2(monthlyCap * 12)
    : settings.thresholdValue;

  const surchargeApplied = ytdGrossAfter > threshold;

  const baseTaxRate = taxExempt ? 0 : settings.baseTaxRate;
  const effectiveTaxRate = r2(baseTaxRate + (surchargeApplied ? settings.surchargeTaxRate : 0));
  const taxAmount = r2(payableGross * (effectiveTaxRate / 100));
  const netPay = r2(payableGross - taxAmount);

  return {
    days,
    totalRegularPay, totalOtPay, grossPay,
    totalLateMinutes, totalUndertimeMinutes, totalOtMinutes,
    totalLateDeductions, totalUndertimeDeductions,
    monthlyCap, capped, excessPay, payableGross, headroomRemaining,
    ytdGrossBefore, ytdGrossAfter, threshold,
    thresholdMode: settings.thresholdMode,
    surchargeApplied,
    taxExempt,
    baseTaxRate, surchargeTaxRate: settings.surchargeTaxRate, effectiveTaxRate,
    taxAmount, netPay,
  };
}