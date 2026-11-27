import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { ActionForm } from "@/components/ActionForm";
import { saveDtrMonth } from "@/app/actions/dtr";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

type Day = { d: number; dow: number; isWeekend: boolean };

function buildDays(y: number, m: number, daysInMonth: number): Day[] {
  return Array.from({ length: daysInMonth }, (_, i) => {
    const d = i + 1;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    return { d, dow, isWeekend: dow === 0 || dow === 6 };
  });
}

export default async function DtrMonthlyPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const user = await requirePermission(PERMISSIONS.DTR_VIEW);
  const sp = await searchParams;
  const month = sp.month ?? new Date().toISOString().slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y, m - 1, daysInMonth));
  const canManage = can(user.permissions, PERMISSIONS.DTR_MANAGE);

  const [employees, entries] = await Promise.all([
    prisma.employee.findMany({ where: { isActive: true }, include: { shift: true }, orderBy: [{ lastName: "asc" }] }),
    prisma.dtrEntry.findMany({ where: { date: { gte: start, lte: end } } }),
  ]);
  const map = new Map(entries.map(r => [`${r.employeeId}|${r.date.getUTCDate()}`, r]));
  const days = buildDays(y, m, daysInMonth);
  const firstHalf = days.filter(d => d.d <= 15);
  const secondHalf = days.filter(d => d.d > 15);

  const DayHeader = ({ day }: { day: Day }) => (
    <th key={day.d} className={`px-1 py-1 text-center ${day.isWeekend ? "bg-amber-100 text-amber-800" : ""}`}>
      <div>{day.d}</div>
      <div className="text-[10px] opacity-70">{DOW[day.dow]}</div>
    </th>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">DTR — Monthly Grid</h1>
          <p className="text-sm text-slate-500">Type time-in / time-out. Late is auto-marked on save.</p>
        </div>
        <form className="flex items-end gap-2">
          <label className="text-xs font-medium text-slate-600">
            Month
            <input type="month" name="month" defaultValue={month}
              className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Go</button>
          <Link href="/dtr" className="text-sm text-blue-600 hover:underline">Daily →</Link>
        </form>
      </div>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800">
        Empty cells are ignored. Enter <em>both</em> in &amp; out to save. Clearing both deletes the entry.
      </div>

      {canManage ? (
        <ActionForm action={saveDtrMonth} submitLabel="Save month">
          <input type="hidden" name="month" value={month} />

          <div className="space-y-4 p-2">
            {[{ label: "Days 1–15", list: firstHalf }, { label: `Days 16–${daysInMonth}`, list: secondHalf }].map(({ label, list }) => (
              <div key={label}>
                <h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">{label}</h3>
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                  <table className="min-w-max text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-600">
                        <th className="sticky left-0 z-20 bg-slate-100 px-2 py-2 text-left">Employee</th>
                        {list.map(day => <DayHeader key={day.d} day={day} />)}
                      </tr>
                    </thead>
                    <tbody>
                      {employees.map(e => (
                        <tr key={e.id} className="border-t border-slate-100">
                          <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-2 py-1 font-medium">
                            {e.lastName}, {e.firstName}
                            <div className="text-[10px] font-normal text-slate-400">
                              {e.shift ? `${e.shift.startTime}–${e.shift.endTime}` : "no shift"}
                            </div>
                          </td>
                          {list.map(day => {
                            const row = map.get(`${e.id}|${day.d}`);
                            return (
                              <td key={day.d} className={`px-0.5 py-0.5 ${day.isWeekend ? "bg-amber-50" : ""}`}>
                                <div className="flex flex-col gap-0.5">
                                  <input
                                    type="time"
                                    name={`in_${e.id}_${day.d}`}
                                    defaultValue={row?.timeIn ?? ""}
                                    className={`w-[60px] rounded border border-slate-200 px-0.5 py-0.5 text-[10px] ${day.isWeekend ? "bg-amber-50" : "bg-white"} text-slate-900`}
                                  />
                                  <input
                                    type="time"
                                    name={`out_${e.id}_${day.d}`}
                                    defaultValue={row?.timeOut ?? ""}
                                    className={`w-[60px] rounded border border-slate-200 px-0.5 py-0.5 text-[10px] ${day.isWeekend ? "bg-amber-50" : "bg-white"} text-slate-900`}
                                  />
                                </div>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </ActionForm>
      ) : (
        <div className="space-y-4">
          {[{ label: "Days 1–15", list: firstHalf }, { label: `Days 16–${daysInMonth}`, list: secondHalf }].map(({ label, list }) => (
            <div key={label}>
              <h3 className="mb-1 text-xs font-semibold uppercase text-slate-500">{label}</h3>
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="min-w-max text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-600">
                      <th className="sticky left-0 z-20 bg-slate-100 px-2 py-2 text-left">Employee</th>
                      {list.map(day => <DayHeader key={day.d} day={day} />)}
                    </tr>
                  </thead>
                  <tbody>
                    {employees.map(e => (
                      <tr key={e.id} className="border-t border-slate-100">
                        <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-2 py-1 font-medium">
                          {e.lastName}, {e.firstName}
                        </td>
                        {list.map(day => {
                          const row = map.get(`${e.id}|${day.d}`);
                          return (
                            <td key={day.d} className={`px-1 py-1 text-center text-[10px] ${day.isWeekend ? "bg-amber-50" : ""}`}>
                              {row ? <>{row.timeIn}<br />{row.timeOut}</> : ""}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}