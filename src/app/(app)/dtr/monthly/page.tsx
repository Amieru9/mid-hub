import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { DtrMonthlyGrid } from "./DtrMonthlyGrid";

export default async function DtrMonthlyPage({
  searchParams,
}: { searchParams: Promise<{ month?: string; half?: string }> }) {
  const user = await requirePermission(PERMISSIONS.DTR_VIEW);
  const sp = await searchParams;
  const month = sp.month ?? new Date().toISOString().slice(0, 7);
  const half = sp.half === "2" ? 2 : 1;
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m - 1, daysInMonth));
  const canManage = can(user.permissions, PERMISSIONS.DTR_MANAGE);

  const [employees, entries] = await Promise.all([
    prisma.employee.findMany({ where: { isActive: true }, include: { shift: true }, orderBy: [{ lastName: "asc" }] }),
    prisma.dtrEntry.findMany({ where: { date: { gte: start, lte: end } } }),
  ]);

  const allDays = Array.from({ length: daysInMonth }, (_, i) => {
    const d = i + 1;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return { d, dow, isWeekend: dow === 0 || dow === 6 };
  });
  const days = allDays.filter(d => (half === 1 ? d.d <= 15 : d.d > 15));

  const initialValues: Record<string, string> = {};
  for (const r of entries) {
    const d = r.date.getUTCDate();
    if ((half === 1 && d <= 15) || (half === 2 && d > 15)) {
      initialValues[`${r.employeeId}_${d}`] = `${r.timeIn}-${r.timeOut}`;
    }
  }

  const toggle = (h: 1 | 2, label: string) => (
    <Link
      href={`/dtr/monthly?month=${month}&half=${h}`}
      className={`rounded px-3 py-1.5 text-sm font-medium ${
        half === h ? "bg-slate-900 text-white" : "bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
      }`}
    >
      {label}
    </Link>
  );

  return (
    <div className="w-full space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">DTR — Monthly</h1>
          <p className="text-sm text-slate-500">
            Type <code className="rounded bg-slate-100 px-1 font-mono">HH:MM-HH:MM</code> per cell
            (e.g. <code className="rounded bg-slate-100 px-1 font-mono">07:00-16:00</code>). Use <strong>Fill</strong> to auto-apply to all weekdays.
          </p>
        </div>
        <form className="flex items-end gap-2">
          <label className="text-xs font-medium text-slate-600">
            Month
            <input type="month" name="month" defaultValue={month}
              className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <input type="hidden" name="half" value={half} />
          <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Go</button>
          <Link href="/dtr" className="text-sm text-blue-600 hover:underline">Daily →</Link>
        </form>
      </div>

      <div className="flex items-center gap-2">
        {toggle(1, "Days 1–15")}
        {toggle(2, `Days 16–${daysInMonth}`)}
      </div>

      {canManage ? (
        <DtrMonthlyGrid
          month={month}
          days={days}
          employees={employees.map(e => ({
            id: e.id,
            idNumber: e.idNumber,
            firstName: e.firstName,
            lastName: e.lastName,
            shift: e.shift ? `${e.shift.startTime}–${e.shift.endTime}` : null,
            shiftIn: e.shift?.startTime ?? null,
            shiftOut: e.shift?.endTime ?? null,
        }))}
          initialValues={initialValues}
        />
      ) : (
        <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-500">
          View-only access. Ask an admin to record DTR.
        </div>
      )}
    </div>
  );
}