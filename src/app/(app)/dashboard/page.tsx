import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { getRange } from "@/lib/date";
import { ATTENDANCE_STATUSES, statusMeta } from "@/lib/attendance-statuses";

const PERIODS = ["week", "month", "quarter", "year"] as const;

export default async function DashboardPage({
  searchParams,
}: { searchParams: Promise<{ period?: string; status?: string }> }) {
  await requirePermission(PERMISSIONS.DASHBOARD_VIEW);
  const sp = await searchParams;
  const period = (PERIODS as readonly string[]).includes(sp.period ?? "") ? sp.period! : "month";
  const status = sp.status && ATTENDANCE_STATUSES.some(s => s.value === sp.status) ? sp.status : "";
  const { start, end } = getRange(period);

  const records = await prisma.attendance.findMany({
    where: { date: { gte: start, lte: end }, ...(status ? { status } : {}) },
    include: { employee: true },
  });

  const byEmp = new Map<string, { name: string; idNumber: string; counts: Record<string, number>; total: number }>();
  for (const r of records) {
    let row = byEmp.get(r.employeeId);
    if (!row) {
      row = { name: `${r.employee.lastName}, ${r.employee.firstName}`, idNumber: r.employee.idNumber, counts: {}, total: 0 };
      byEmp.set(r.employeeId, row);
    }
    row.counts[r.status] = (row.counts[r.status] ?? 0) + 1;
    row.total += 1;
  }
  const ranked = [...byEmp.values()].sort((a, b) => b.total - a.total);
  const totalsByStatus = ATTENDANCE_STATUSES.map(s => ({
    ...s, total: records.filter(r => r.status === s.value).length,
  })).filter(s => s.total > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-slate-500">
          {start.toISOString().slice(0, 10)} to {end.toISOString().slice(0, 10)}
        </p>
      </div>

      <form className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-4">
        <label className="text-xs font-medium text-slate-600">
          Period
          <select name="period" defaultValue={period}
            className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm">
            {PERIODS.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Status
          <select name="status" defaultValue={status}
            className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm">
            <option value="">All</option>
            {ATTENDANCE_STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Apply</button>
        <Link href="/dashboard" className="text-sm text-slate-500 hover:underline">Reset</Link>
      </form>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Total records</p>
          <p className="text-2xl font-bold">{records.length}</p>
        </div>
        {totalsByStatus.map(s => (
          <Link key={s.value} href={`/dashboard?period=${period}&status=${s.value}`}
            className="rounded-lg border border-slate-200 bg-white p-4 hover:bg-slate-50">
            <p className="text-xs text-slate-500">{s.label}</p>
            <p className="text-2xl font-bold">{s.total}</p>
          </Link>
        ))}
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-2">#</th>
              <th className="px-4 py-2">Employee</th>
              <th className="px-4 py-2">ID No.</th>
              <th className="px-4 py-2">Total</th>
              <th className="px-4 py-2">Breakdown</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((row, i) => (
              <tr key={row.idNumber} className="border-t border-slate-100">
                <td className="px-4 py-2 font-semibold text-slate-500">{i + 1}</td>
                <td className="px-4 py-2 font-medium">{row.name}</td>
                <td className="px-4 py-2 text-slate-600">{row.idNumber}</td>
                <td className="px-4 py-2 font-bold">{row.total}</td>
                <td className="px-4 py-2">
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(row.counts).map(([st, n]) => {
                      const meta = statusMeta(st);
                      return <span key={st} className={`rounded px-2 py-0.5 text-xs ${meta?.badge ?? "bg-slate-100"}`}>
                        {meta?.label ?? st}: {n}
                      </span>;
                    })}
                  </div>
                </td>
              </tr>
            ))}
            {ranked.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                No attendance records for this period.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
