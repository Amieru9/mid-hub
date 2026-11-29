import { employeeScopeWhere } from "@/lib/scope";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { getRange } from "@/lib/date";
import { ATTENDANCE_STATUSES, statusMeta } from "@/lib/attendance-statuses";

const PERIODS = ["week", "month", "quarter", "year"] as const;

export default async function DashboardPage({
  searchParams,
}: { searchParams: Promise<{ period?: string; status?: string; month?: string; rankBy?: string }> }) {
  const me = await requirePermission(PERMISSIONS.DASHBOARD_VIEW);
  const sp = await searchParams;
  const period = (PERIODS as readonly string[]).includes(sp.period ?? "") ? sp.period! : "month";
  const status = sp.status && ATTENDANCE_STATUSES.some(s => s.value === sp.status) ? sp.status : "";
  const month = sp.month && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month : "";
  const rankBy = sp.rankBy && ATTENDANCE_STATUSES.some(s => s.value === sp.rankBy) ? sp.rankBy : "";

  let start: Date, end: Date;
  if (month) {
    const [y, m] = month.split("-").map(Number);
    start = new Date(Date.UTC(y, m - 1, 1));
    end = new Date(Date.UTC(y, m, 0));
  } else {
    ({ start, end } = getRange(period));
  }

  const records = await prisma.attendance.findMany({
    where: {
      date: { gte: start, lte: end },
      ...(status ? { status } : {}),
      ...employeeScopeWhere(me),
    },
    include: { employee: true },
    orderBy: { date: "asc" },
  });

  type Row = { name: string; idNumber: string; byStatus: Record<string, string[]>; total: number; };
  const byEmp = new Map<string, Row>();
  for (const r of records) {
    let row = byEmp.get(r.employeeId);
    if (!row) {
      row = {
        name: `${r.employee.lastName}, ${r.employee.firstName}`,
        idNumber: r.employee.idNumber,
        byStatus: {}, total: 0,
      };
      byEmp.set(r.employeeId, row);
    }
    const key = r.status;
    if (!row.byStatus[key]) row.byStatus[key] = [];
    row.byStatus[key].push(r.date.toISOString().slice(5, 10));
    row.total += 1;
  }
  const ranked = [...byEmp.values()].sort((a, b) => {
    if (rankBy) {
      const ac = a.byStatus[rankBy]?.length ?? 0;
      const bc = b.byStatus[rankBy]?.length ?? 0;
      if (bc !== ac) return bc - ac;
    }
    return b.total - a.total;
  });
  const totalsByStatus = ATTENDANCE_STATUSES.map(s => ({
    ...s, total: records.filter(r => r.status === s.value).length,
  })).filter(s => s.total > 0);

  const maxTotal = Math.max(1, ...totalsByStatus.map(s => s.total));
  const topFive = [...byEmp.values()]
    .sort((a, b) => {
      if (rankBy) {
        const ac = a.byStatus[rankBy]?.length ?? 0;
        const bc = b.byStatus[rankBy]?.length ?? 0;
        if (bc !== ac) return bc - ac;
      }
      return b.total - a.total;
    })
    .slice(0, 5);
  const maxEmp = Math.max(1, ...topFive.map(r => rankBy ? (r.byStatus[rankBy]?.length ?? 0) : r.total));

  const rankByLabel = rankBy ? (ATTENDANCE_STATUSES.find(s => s.value === rankBy)?.label ?? rankBy) : "Total records";

  return (
    <div className="w-full space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-sm text-slate-500">
          {start.toISOString().slice(0, 10)} to {end.toISOString().slice(0, 10)}
          {month && <> · filtered to <strong>{month}</strong></>}
          {" · "}ranking by <strong>{rankByLabel}</strong>
        </p>
      </div>

      <form className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 md:grid-cols-5">
        <label className="text-xs font-medium text-slate-600">
          Month
          <input type="month" name="month" defaultValue={month}
            className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Or period
          <select name="period" defaultValue={period}
            className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
            {PERIODS.map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Status filter
          <select name="status" defaultValue={status}
            className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
            <option value="">All</option>
            {ATTENDANCE_STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Rank by
          <select name="rankBy" defaultValue={rankBy}
            className="mt-1 block w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
            <option value="">Total records</option>
            {ATTENDANCE_STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>
        <div className="flex items-end gap-2">
          <button className="flex-1 rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Apply</button>
          <Link href="/dashboard" className="text-xs text-slate-500 hover:underline">Reset</Link>
        </div>
      </form>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Total records" value={records.length.toString()} />
        <KpiCard label="Employees with records" value={ranked.length.toString()} />
        <KpiCard label="Statuses used" value={totalsByStatus.length.toString()} />
        <KpiCard label="Distinct days" value={new Set(records.map(r => r.date.toISOString().slice(0, 10))).size.toString()} />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Status distribution</h2>
          {totalsByStatus.length === 0 ? (
            <p className="text-xs text-slate-400">No records.</p>
          ) : (
            <div className="space-y-2">
              {totalsByStatus.map(s => (
                <div key={s.value} className="flex items-center gap-2">
                  <span className="w-32 truncate text-xs text-slate-600">{s.label}</span>
                  <div className="relative h-6 flex-1 overflow-hidden rounded bg-slate-100">
                    <div className={`h-full ${s.badge.split(" ")[0]}`} style={{ width: `${(s.total / maxTotal) * 100}%` }} />
                    <span className="absolute inset-0 flex items-center px-2 text-xs font-medium text-slate-900">{s.total}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">
            Top 5 — {rankByLabel}
          </h2>
          {topFive.length === 0 ? (
            <p className="text-xs text-slate-400">No data.</p>
          ) : (
            <div className="space-y-2">
              {topFive.map((row, i) => {
                const val = rankBy ? (row.byStatus[rankBy]?.length ?? 0) : row.total;
                return (
                  <div key={row.idNumber} className="flex items-center gap-2">
                    <span className="w-6 text-xs font-bold text-slate-400">#{i + 1}</span>
                    <span className="w-32 truncate text-xs text-slate-700">{row.name}</span>
                    <div className="relative h-6 flex-1 overflow-hidden rounded bg-slate-100">
                      <div className="h-full bg-slate-900" style={{ width: `${(val / maxEmp) * 100}%` }} />
                      <span className="absolute inset-0 flex items-center px-2 text-xs font-medium text-slate-900">{val}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-2">#</th>
              <th className="px-4 py-2">Employee</th>
              <th className="px-4 py-2">ID</th>
              <th className="px-4 py-2">{rankBy ? `${rankByLabel} count` : "Total"}</th>
              <th className="px-4 py-2">All statuses</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((row, i) => {
              const rankVal = rankBy ? (row.byStatus[rankBy]?.length ?? 0) : row.total;
              return (
                <tr key={row.idNumber} className="border-t border-slate-100 align-top">
                  <td className="px-4 py-2 font-semibold text-slate-500">{i + 1}</td>
                  <td className="px-4 py-2 font-medium">{row.name}</td>
                  <td className="px-4 py-2 text-slate-600">{row.idNumber}</td>
                  <td className="px-4 py-2 font-bold">
                    {rankVal}
                    {rankBy && rankVal > 0 && (
                      <details className="mt-1">
                        <summary className="cursor-pointer text-[10px] font-normal text-blue-600">dates</summary>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {(row.byStatus[rankBy] ?? []).map(d => (
                            <span key={d} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px]">{d}</span>
                          ))}
                        </div>
                      </details>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(row.byStatus).map(([st, dates]) => {
                        const meta = statusMeta(st);
                        return (
                          <details key={st} className={`rounded ${meta?.badge ?? "bg-slate-100"}`}>
                            <summary className="cursor-pointer rounded px-2 py-0.5 text-xs">
                              {meta?.label ?? st}: {dates.length}
                            </summary>
                            <div className="mt-1 flex flex-wrap gap-1 rounded bg-white p-1 text-xs text-slate-700">
                              {dates.map(d => (
                                <span key={d} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono">{d}</span>
                              ))}
                            </div>
                          </details>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              );
            })}
            {ranked.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No records.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-2xl font-bold text-slate-900">{value}</p>
    </div>
  );
}