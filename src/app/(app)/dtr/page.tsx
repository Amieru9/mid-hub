import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { parseDateOnly, toDateInput } from "@/lib/date";
import { ActionForm } from "@/components/ActionForm";
import { saveDtr } from "@/app/actions/dtr";

export default async function DtrPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requirePermission(PERMISSIONS.DTR_VIEW);
  const sp = await searchParams;
  const dateStr = sp.date ?? toDateInput(new Date());
  const date = parseDateOnly(dateStr);
  const canManage = can(user.permissions, PERMISSIONS.DTR_MANAGE);

  const [employees, entries] = await Promise.all([
    prisma.employee.findMany({ where: { isActive: true }, include: { shift: true }, orderBy: [{ lastName: "asc" }] }),
    prisma.dtrEntry.findMany({ where: { date } }),
  ]);
  const byEmp = new Map(entries.map(e => [e.employeeId, e]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold">DTR — Daily</h1>
        <form className="flex items-end gap-2">
          <label className="text-xs font-medium text-slate-600">Date
            <input type="date" name="date" defaultValue={dateStr}
              className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Go</button>
          <Link href={`/payroll?month=${dateStr.slice(0, 7)}`} className="text-sm text-blue-600 hover:underline">Payroll →</Link>
        </form>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {canManage ? (
          <ActionForm action={saveDtr} submitLabel="Save DTR" className="p-4">
            <input type="hidden" name="date" value={dateStr} />
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-3 py-2">ID</th><th className="px-3 py-2">Employee</th>
                  <th className="px-3 py-2">Shift</th><th className="px-3 py-2">Time In</th><th className="px-3 py-2">Time Out</th>
                </tr>
              </thead>
              <tbody>
                {employees.map(e => {
                  const d = byEmp.get(e.id);
                  return (
                    <tr key={e.id} className="border-t border-slate-100">
                      <td className="px-3 py-2 font-mono">{e.idNumber}</td>
                      <td className="px-3 py-2 font-medium">{e.lastName}, {e.firstName}</td>
                      <td className="px-3 py-2 text-xs text-slate-600">
                        {e.shift ? `${e.shift.startTime}–${e.shift.endTime}` : <span className="text-red-600">no shift</span>}
                      </td>
                      <td className="px-3 py-2">
                        <input type="time" name={`in_${e.id}`} defaultValue={d?.timeIn ?? ""}
                          className="rounded border border-slate-300 px-2 py-1 text-sm" />
                      </td>
                      <td className="px-3 py-2">
                        <input type="time" name={`out_${e.id}`} defaultValue={d?.timeOut ?? ""}
                          className="rounded border border-slate-300 px-2 py-1 text-sm" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </ActionForm>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
              <tr><th className="px-3 py-2">Employee</th><th className="px-3 py-2">Shift</th><th className="px-3 py-2">In</th><th className="px-3 py-2">Out</th></tr>
            </thead>
            <tbody>
              {employees.map(e => {
                const d = byEmp.get(e.id);
                return (
                  <tr key={e.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">{e.lastName}, {e.firstName}</td>
                    <td className="px-3 py-2 text-xs">{e.shift?.startTime}–{e.shift?.endTime}</td>
                    <td className="px-3 py-2">{d?.timeIn ?? "—"}</td>
                    <td className="px-3 py-2">{d?.timeOut ?? "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}