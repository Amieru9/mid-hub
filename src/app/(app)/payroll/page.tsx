import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { computePayroll, synthesizeDtrEntries } from "@/lib/payroll";
import { getSettings } from "@/lib/settings";
import { visibleEmployeeIds } from "@/lib/scope";
import { peso, formatHours } from "@/lib/time-utils";

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default async function PayrollPage({
  searchParams,
}: { searchParams: Promise<{ employeeId?: string; month?: string }> }) {
  const me = await requirePermission(PERMISSIONS.PAYROLL_VIEW);
  const sp = await searchParams;
  const month = sp.month ?? new Date().toISOString().slice(0, 7);

  const visible = visibleEmployeeIds(me);
  const allEmployees = await prisma.employee.findMany({
    orderBy: [{ lastName: "asc" }],
    include: { shift: true },
  });
  const employees = visible === null
    ? allEmployees
    : allEmployees.filter(e => visible.includes(e.id));

  let selected = employees.find(e => e.id === sp.employeeId) ?? employees[0] ?? null;
  if (visible !== null && employees.length === 0) selected = null;

  const settings = await getSettings();

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Payroll</h1>

      {visible !== null && employees.length === 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Your account isn&apos;t linked to an employee record yet. Ask a SUPERADMIN to link your account.
        </div>
      )}

      {employees.length > 0 && (
        <form className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
          {employees.length > 1 && (
            <label className="text-xs font-medium text-slate-600">Employee
              <select name="employeeId" defaultValue={selected?.id ?? ""}
                className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
                {employees.map(e => <option key={e.id} value={e.id}>{e.lastName}, {e.firstName} ({e.idNumber})</option>)}
              </select>
            </label>
          )}
          <label className="text-xs font-medium text-slate-600">Month
            <input type="month" name="month" defaultValue={month}
              className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Compute</button>
        </form>
      )}

      {selected && <PayrollBreakdown employee={selected} month={month} settings={settings} />}
    </div>
  );
}

async function PayrollBreakdown({
  employee, month, settings,
}: {
  employee: {
    id: string; firstName: string; lastName: string; idNumber: string;
    dailyRate: number | null; taxExempt: boolean;
    shift: { startTime: string; endTime: string } | null;
  };
  month: string;
  settings: Awaited<ReturnType<typeof getSettings>>;
}) {
  if (!employee.dailyRate)
    return <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">Set a daily rate first.</p>;

  const [y, m] = month.split("-").map(Number);
  const monthStart = new Date(Date.UTC(y, m - 1, 1));
  const monthEnd = new Date(Date.UTC(y, m, 0));
  const yearStart = new Date(Date.UTC(y, 0, 1));
  const priorEnd = new Date(Date.UTC(y, m - 1, 0));

  const [monthEntries, priorDtrRaw] = await Promise.all([
    synthesizeDtrEntries(employee.id, monthStart, monthEnd,
      employee.shift?.startTime ?? "07:00", employee.shift?.endTime ?? "16:00"),
    prisma.dtrEntry.findMany({
      where: { employeeId: employee.id, date: { gte: yearStart, lte: priorEnd } },
      orderBy: { date: "asc" },
    }),
  ]);

  const p = computePayroll(
    monthEntries,
    priorDtrRaw.map(e => ({
      date: e.date, timeIn: e.timeIn, timeOut: e.timeOut,
      shiftStart: e.shiftStart, shiftEnd: e.shiftEnd,
      isFlexible: e.isFlexible, flexInEnd: e.flexInEnd,
    })),
    employee.dailyRate, employee.taxExempt, settings,
  );

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">
          {employee.lastName}, {employee.firstName} · {month}
        </h2>
        <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
          <Item label="Daily rate" value={peso(employee.dailyRate)} />
          <Item label="Shift" value={employee.shift ? `${employee.shift.startTime}–${employee.shift.endTime}` : "—"} />
          <Item label="Monthly cap (×30)" value={peso(p.monthlyCap)} />
          <Item label="Tax status" value={employee.taxExempt ? "Exempt" : "Non-exempt"} />
          <Item label="Regular pay" value={peso(p.totalRegularPay)} />
          <Item label="OT pay" value={peso(p.totalOtPay)} />
          <Item label="Gross (this month)" value={peso(p.grossPay)} highlight />
          <Item label="Late deductions" value={peso(p.totalLateDeductions)} muted />
          <Item label="Late minutes" value={formatHours(p.totalLateMinutes)} />
          <Item label="Undertime min" value={formatHours(p.totalUndertimeMinutes)} />
          <Item label="OT minutes" value={formatHours(p.totalOtMinutes)} />
          <Item label="Headroom left" value={peso(p.headroomRemaining)} />
          <Item label="YTD before month" value={peso(p.ytdGrossBefore)} />
          <Item label="YTD after month" value={peso(p.ytdGrossAfter)} />
          <Item label="Yearly threshold" value={peso(p.threshold)} />
          <Item label="Threshold mode" value={p.thresholdMode === "PER_EMPLOYEE" ? "Per-employee (×12)" : "Global fixed"} />
          <Item label="Base tax rate" value={`${p.baseTaxRate.toFixed(2)}%`} />
          <Item label="Surcharge applied" value={p.surchargeApplied ? `+${p.surchargeTaxRate.toFixed(2)}%` : "No"} />
          <Item label="Effective tax rate" value={`${p.effectiveTaxRate.toFixed(2)}%`} highlight />
          <Item label="Tax amount" value={peso(p.taxAmount)} muted />
          <Item label="Payable gross" value={peso(p.payableGross)} highlight />
          <Item label="Net pay" value={peso(p.netPay)} highlight />
        </dl>

        {p.capped && (
          <div className="mt-3 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">
            <strong>Cap reached.</strong> Gross ({peso(p.grossPay)}) exceeds monthly rate ({peso(p.monthlyCap)}).{" "}
            <strong>{peso(p.excessPay)}</strong> will <em>not</em> be paid.
          </div>
        )}
        {p.surchargeApplied && (
          <div className="mt-3 rounded border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800">
            <strong>Surcharge applied.</strong> Extra {p.surchargeTaxRate.toFixed(2)}% added.
          </div>
        )}
      </section>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-100 text-left uppercase text-slate-600">
            <tr>
              <th className="px-3 py-2">Date</th><th className="px-3 py-2">Day</th>
              <th className="px-3 py-2">In</th><th className="px-3 py-2">Out</th>
              <th className="px-3 py-2 text-right">Reg</th><th className="px-3 py-2 text-right">OT</th>
              <th className="px-3 py-2 text-right">Late</th><th className="px-3 py-2 text-right">UT</th>
              <th className="px-3 py-2 text-right">Reg₱</th><th className="px-3 py-2 text-right">OT₱</th>
              <th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2">Notes</th>
            </tr>
          </thead>
          <tbody>
            {p.days.map((d, i) => (
              <tr key={i} className={`border-t border-slate-100 ${d.isWeekend ? "bg-amber-50" : ""}`}>
                <td className="px-3 py-1.5">{d.date.toISOString().slice(0, 10)}</td>
                <td className="px-3 py-1.5">{DOW[d.dayOfWeek]}</td>
                <td className="px-3 py-1.5">{d.timeIn}</td>
                <td className="px-3 py-1.5">{d.timeOut}</td>
                <td className="px-3 py-1.5 text-right">{formatHours(d.regularMinutes)}</td>
                <td className="px-3 py-1.5 text-right">{formatHours(d.otMinutes)}</td>
                <td className="px-3 py-1.5 text-right">{d.lateMinutes}m</td>
                <td className="px-3 py-1.5 text-right">{d.undertimeMinutes}m</td>
                <td className="px-3 py-1.5 text-right">{peso(d.regularPay)}</td>
                <td className="px-3 py-1.5 text-right">{peso(d.otPay)}</td>
                <td className="px-3 py-1.5 text-right font-medium">{peso(d.totalPay)}</td>
                <td className="px-3 py-1.5 text-slate-500">{d.notes.join(" · ")}</td>
              </tr>
            ))}
            {p.days.length === 0 && (
              <tr><td colSpan={12} className="px-3 py-8 text-center text-slate-400">No DTR entries for this month.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Item({ label, value, highlight, muted }: {
  label: string; value: string; highlight?: boolean; muted?: boolean;
}) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`text-sm font-medium ${highlight ? "text-slate-900" : muted ? "text-red-600" : "text-slate-700"}`}>
        {value}
      </dd>
    </div>
  );
}