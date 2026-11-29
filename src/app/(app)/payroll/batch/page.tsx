import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { visibleEmployeeIds } from "@/lib/scope";
import { redirect } from "next/navigation";
import { PERMISSIONS } from "@/lib/permissions";
import { computePayroll, synthesizeDtrEntries } from "@/lib/payroll";
import { getSettings } from "@/lib/settings";
import { peso } from "@/lib/time-utils";

export default async function BatchPayrollPage({
  searchParams,
}: { searchParams: Promise<{ month?: string }> }) {
  const me = await requirePermission(PERMISSIONS.PAYROLL_VIEW);
  const sp = await searchParams;
  if (visibleEmployeeIds(me) !== null) redirect("/payroll");
  const month = sp.month ?? new Date().toISOString().slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const monthStart = new Date(Date.UTC(y, m - 1, 1));
  const monthEnd = new Date(Date.UTC(y, m, 0));
  const yearStart = new Date(Date.UTC(y, 0, 1));
  const priorEnd = new Date(Date.UTC(y, m - 1, 0));

  const [employees, settings] = await Promise.all([
    prisma.employee.findMany({ orderBy: [{ lastName: "asc" }], include: { shift: true } }),
    getSettings(),
  ]);

  const rows = await Promise.all(employees.map(async emp => {
    if (!emp.dailyRate) {
      return { emp, skip: true as const };
    }
    const [mEntries, pEntries] = await Promise.all([
      synthesizeDtrEntries(
        emp.id, monthStart, monthEnd,
        emp.shift?.startTime ?? "07:00",
        emp.shift?.endTime ?? "16:00",
      ),
      prisma.dtrEntry.findMany({
        where: { employeeId: emp.id, date: { gte: yearStart, lte: priorEnd } },
      }),
    ]);
    const p = computePayroll(
      mEntries,
      pEntries.map(e => ({
        date: e.date, timeIn: e.timeIn, timeOut: e.timeOut,
        shiftStart: e.shiftStart, shiftEnd: e.shiftEnd,
        isFlexible: e.isFlexible, flexInEnd: e.flexInEnd,
      })),
      emp.dailyRate, emp.taxExempt, settings,
    );
    return { emp, skip: false as const, p };
  }));

  const totals = rows.reduce(
    (acc, r) => {
      if (r.skip) return acc;
      acc.regPay += r.p.totalRegularPay;
      acc.otPay += r.p.totalOtPay;
      acc.gross += r.p.grossPay;
      acc.payable += r.p.payableGross;
      acc.tax += r.p.taxAmount;
      acc.net += r.p.netPay;
      return acc;
    },
    { regPay: 0, otPay: 0, gross: 0, payable: 0, tax: 0, net: 0 },
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Payroll — Batch Sheet</h1>
          <p className="text-sm text-slate-500">All employees for one month in one table.</p>
        </div>
        <form className="flex items-end gap-2">
          <label className="text-xs font-medium text-slate-600">
            Month
            <input type="month" name="month" defaultValue={month}
              className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Compute</button>
          <Link href="/payroll" className="text-sm text-blue-600 hover:underline">Single view →</Link>
        </form>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-100 text-left uppercase text-slate-600">
            <tr>
              <th className="px-2 py-2">Employee</th>
              <th className="px-2 py-2">ID</th>
              <th className="px-2 py-2">Tax</th>
              <th className="px-2 py-2 text-right">Regular</th>
              <th className="px-2 py-2 text-right">OT</th>
              <th className="px-2 py-2 text-right">Gross</th>
              <th className="px-2 py-2 text-right">Cap</th>
              <th className="px-2 py-2 text-right">Payable</th>
              <th className="px-2 py-2 text-right">YTD After</th>
              <th className="px-2 py-2 text-right">Rate</th>
              <th className="px-2 py-2 text-right">Tax ₱</th>
              <th className="px-2 py-2 text-right">Net</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => {
              if (r.skip) {
                return (
                  <tr key={r.emp.id} className="border-t border-slate-100 bg-amber-50">
                    <td className="px-2 py-1.5">{r.emp.lastName}, {r.emp.firstName}</td>
                    <td className="px-2 py-1.5 font-mono">{r.emp.idNumber}</td>
                    <td colSpan={10} className="px-2 py-1.5 text-amber-800">No daily rate set</td>
                  </tr>
                );
              }
              const p = r.p;
              return (
                <tr key={r.emp.id} className={`border-t border-slate-100 ${p.capped ? "bg-red-50" : ""}`}>
                  <td className="px-2 py-1.5">{r.emp.lastName}, {r.emp.firstName}</td>
                  <td className="px-2 py-1.5 font-mono">{r.emp.idNumber}</td>
                  <td className="px-2 py-1.5">
                    {r.emp.taxExempt ? "Exempt" : "Std"}
                    {p.surchargeApplied && (
                      <span className="ml-1 rounded bg-orange-200 px-1 text-[10px]">+surcharge</span>
                    )}
                  </td>
                  <td className="px-2 py-1.5 text-right">{peso(p.totalRegularPay)}</td>
                  <td className="px-2 py-1.5 text-right">{peso(p.totalOtPay)}</td>
                  <td className="px-2 py-1.5 text-right font-medium">{peso(p.grossPay)}</td>
                  <td className="px-2 py-1.5 text-right text-slate-500">{peso(p.monthlyCap)}</td>
                  <td className="px-2 py-1.5 text-right font-medium">
                    {peso(p.payableGross)}
                    {p.capped && <div className="text-[10px] text-red-600">−{peso(p.excessPay)} capped</div>}
                  </td>
                  <td className="px-2 py-1.5 text-right text-slate-600">{peso(p.ytdGrossAfter)}</td>
                  <td className="px-2 py-1.5 text-right">{p.effectiveTaxRate.toFixed(2)}%</td>
                  <td className="px-2 py-1.5 text-right text-red-600">{peso(p.taxAmount)}</td>
                  <td className="px-2 py-1.5 text-right font-bold">{peso(p.netPay)}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot className="bg-slate-100 font-bold">
            <tr className="border-t-2 border-slate-300">
              <td colSpan={3} className="px-2 py-2">TOTAL</td>
              <td className="px-2 py-2 text-right">{peso(totals.regPay)}</td>
              <td className="px-2 py-2 text-right">{peso(totals.otPay)}</td>
              <td className="px-2 py-2 text-right">{peso(totals.gross)}</td>
              <td className="px-2 py-2 text-right">—</td>
              <td className="px-2 py-2 text-right">{peso(totals.payable)}</td>
              <td className="px-2 py-2 text-right">—</td>
              <td className="px-2 py-2 text-right">—</td>
              <td className="px-2 py-2 text-right text-red-600">{peso(totals.tax)}</td>
              <td className="px-2 py-2 text-right">{peso(totals.net)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}