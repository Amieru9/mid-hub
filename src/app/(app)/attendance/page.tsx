import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { parseDateOnly, toDateInput } from "@/lib/date";
import { ATTENDANCE_STATUSES } from "@/lib/attendance-statuses";
import { ActionForm } from "@/components/ActionForm";
import { saveAttendance } from "@/app/actions/attendance";

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const user = await requirePermission(PERMISSIONS.ATTENDANCE_VIEW);
  const sp = await searchParams;
  const dateStr = sp.date ?? toDateInput(new Date());
  const date = parseDateOnly(dateStr);
  const canManage = can(user.permissions, PERMISSIONS.ATTENDANCE_MANAGE);

  const [employees, records] = await Promise.all([
    prisma.employee.findMany({ where: { isActive: true }, orderBy: [{ lastName: "asc" }] }),
    prisma.attendance.findMany({ where: { date } }),
  ]);
  const map = new Map(records.map(r => [r.employeeId, r.status]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-2xl font-bold">Attendance — Daily</h1>
        <form className="flex items-end gap-2">
          <label className="text-xs font-medium text-slate-600">
            Date
            <input type="date" name="date" defaultValue={dateStr}
              className="mt-1 block rounded border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Go</button>
        </form>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {canManage ? (
          <ActionForm action={saveAttendance} submitLabel="Save attendance" className="p-4">
            <input type="hidden" name="date" value={dateStr} />
            <table className="w-full text-sm">
              <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
                <tr><th className="px-3 py-2">ID No.</th><th className="px-3 py-2">Employee</th><th className="px-3 py-2">Status</th></tr>
              </thead>
              <tbody>
                {employees.map(e => (
                  <tr key={e.id} className="border-t border-slate-100">
                    <td className="px-3 py-2 font-mono">{e.idNumber}</td>
                    <td className="px-3 py-2 font-medium">{e.lastName}, {e.firstName}</td>
                    <td className="px-3 py-2">
                      <select name={`status_${e.id}`} defaultValue={map.get(e.id) ?? ""}
                        className="w-full max-w-xs rounded border border-slate-300 px-2 py-1 text-sm">
                        <option value="">— none —</option>
                        {ATTENDANCE_STATUSES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ActionForm>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
              <tr><th className="px-3 py-2">ID No.</th><th className="px-3 py-2">Employee</th><th className="px-3 py-2">Status</th></tr>
            </thead>
            <tbody>
              {employees.map(e => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="px-3 py-2 font-mono">{e.idNumber}</td>
                  <td className="px-3 py-2">{e.lastName}, {e.firstName}</td>
                  <td className="px-3 py-2">{map.get(e.id) ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}