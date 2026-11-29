import { visibleEmployeeIds } from "@/lib/scope";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { ATTENDANCE_STATUSES } from "@/lib/attendance-statuses";
import { ActionForm } from "@/components/ActionForm";
import { saveAttendanceMonth, applyAutoRules } from "@/app/actions/attendance";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

export default async function MonthlyPage({
  searchParams,
}: { searchParams: Promise<{ month?: string; half?: string }> }) {
  const user = await requirePermission(PERMISSIONS.ATTENDANCE_VIEW);
  const sp = await searchParams;
  const month = sp.month ?? new Date().toISOString().slice(0, 7);
  const half = sp.half === "2" ? 2 : 1;
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m - 1, daysInMonth));
  const canManage = can(user.permissions, PERMISSIONS.ATTENDANCE_MANAGE);

  const visible = visibleEmployeeIds(user);
  const [allEmployees, records] = await Promise.all([
    prisma.employee.findMany({ where: { isActive: true }, orderBy: [{ lastName: "asc" }] }),
    prisma.attendance.findMany({ where: { date: { gte: start, lte: end } } }),
  ]);
  const employees = visible === null
    ? allEmployees
    : allEmployees.filter(e => visible.includes(e.id));
  const map = new Map(records.map(r => [`${r.employeeId}|${r.date.getUTCDate()}`, r.status]));

  const allDays = Array.from({ length: daysInMonth }, (_, i) => {
    const d = i + 1;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return { d, dow, isWeekend: dow === 0 || dow === 6 };
  });
  const days = allDays.filter(d => (half === 1 ? d.d <= 15 : d.d > 15));

  const toggle = (h: 1 | 2, label: string) => (
    <Link
      href={`/attendance/monthly?month=${month}&half=${h}`}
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
          <h1 className="text-2xl font-bold">Attendance — Monthly</h1>
          <p className="text-sm text-slate-500">Choose cutoff half. Weekends highlighted.</p>
        </div>
        <form className="flex items-end gap-2">
          <label className="text-xs font-medium text-slate-600">
            Month
            <input type="month" name="month" defaultValue={month}
              className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <input type="hidden" name="half" value={half} />
          <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Go</button>
          <Link href="/attendance" className="text-sm text-blue-600 hover:underline">Daily →</Link>
        </form>
      </div>

      <div className="flex items-center gap-2">
        {toggle(1, "Days 1–15")}
        {toggle(2, `Days 16–${daysInMonth}`)}
      </div>

      {canManage && (
        <div className="flex flex-wrap items-center gap-2">
          <ActionForm action={applyAutoRules} submitLabel="Apply auto-rules">
            <input type="hidden" name="month" value={month} />
          </ActionForm>
          <span className="text-xs text-slate-500">
            Auto-fills <strong>Absent</strong> for past weekdays with no DTR + <strong>Late</strong> from late DTR.
          </span>
        </div>
      )}

      {canManage ? (
        <ActionForm action={saveAttendanceMonth} submitLabel="Save cutoff">
          <input type="hidden" name="month" value={month} />
          <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-600">
                  <th className="sticky left-0 z-20 bg-slate-100 px-3 py-2 text-left">Employee</th>
                  {days.map(day => (
                    <th key={day.d} className={`px-1 py-2 text-center ${day.isWeekend ? "bg-amber-100 text-amber-800" : ""}`}>
                      <div className="text-sm">{day.d}</div>
                      <div className="text-[10px] opacity-70">{DOW[day.dow]}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {employees.map(e => (
                  <tr key={e.id} className="border-t border-slate-100">
                    <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-3 py-1 font-medium">
                      {e.lastName}, {e.firstName}
                    </td>
                    {days.map(day => (
                      <td key={day.d} className={`px-0.5 py-0.5 ${day.isWeekend ? "bg-amber-50" : ""}`}>
                        <select
                          name={`status_${e.id}_${day.d}`}
                          defaultValue={map.get(`${e.id}|${day.d}`) ?? ""}
                          className={`w-[72px] rounded border border-slate-200 px-1 py-1 text-xs ${day.isWeekend ? "bg-amber-50" : "bg-white"} text-slate-900`}
                        >
                          <option value="">—</option>
                          {ATTENDANCE_STATUSES.map(s => (
                            <option key={s.value} value={s.value}>{s.short}</option>
                          ))}
                        </select>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ActionForm>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-100 text-slate-600">
                <th className="sticky left-0 z-20 bg-slate-100 px-3 py-2 text-left">Employee</th>
                {days.map(day => (
                  <th key={day.d} className={`px-1 py-2 text-center ${day.isWeekend ? "bg-amber-100 text-amber-800" : ""}`}>
                    <div className="text-sm">{day.d}</div>
                    <div className="text-[10px] opacity-70">{DOW[day.dow]}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {employees.map(e => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-3 py-1 font-medium">
                    {e.lastName}, {e.firstName}
                  </td>
                  {days.map(day => {
                    const st = map.get(`${e.id}|${day.d}`);
                    const meta = ATTENDANCE_STATUSES.find(s => s.value === st);
                    return (
                      <td key={day.d} className={`px-1 py-1 text-center ${day.isWeekend ? "bg-amber-50" : ""} ${meta ? meta.badge : ""}`}>
                        {meta?.short ?? ""}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap gap-2 text-xs">
        {ATTENDANCE_STATUSES.map(s => (
          <span key={s.value} className={`rounded px-2 py-0.5 ${s.badge}`}>{s.short} = {s.label}</span>
        ))}
      </div>
    </div>
  );
}