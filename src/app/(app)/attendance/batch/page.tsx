import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { ATTENDANCE_STATUSES } from "@/lib/attendance-statuses";
import { ActionForm } from "@/components/ActionForm";
import { saveBatchAttendance } from "@/app/actions/attendance";
import { EmployeePicker } from "./EmployeePicker";
import Link from "next/link";

export default async function BatchPage() {
  await requirePermission(PERMISSIONS.ATTENDANCE_MANAGE);
  const employees = await prisma.employee.findMany({
    where: { isActive: true },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });
  const defaultMonth = new Date().toISOString().slice(0, 7);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Batch Attendance — Monthly</h1>
          <p className="text-sm text-slate-500">
            Apply a status to many employees across a full month in one click.
          </p>
        </div>
        <Link href="/attendance" className="text-sm text-blue-600 hover:underline">
          ← Daily attendance
        </Link>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <ActionForm action={saveBatchAttendance} submitLabel="Apply to month">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Month</span>
              <input name="month" type="month" required defaultValue={defaultMonth}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Status</span>
              <select name="status" required
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
                <option value="">Select…</option>
                {ATTENDANCE_STATUSES.map(s => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
                <option value="__CLEAR__">— Clear (delete) —</option>
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Apply to</span>
              <select name="scope" defaultValue="weekdays"
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
                <option value="all">All days</option>
                <option value="weekdays">Weekdays only (Mon–Fri)</option>
                <option value="weekends">Weekends only (Sat–Sun)</option>
              </select>
            </label>
          </div>

          <div className="mt-4">
            <span className="mb-2 block text-xs font-medium text-slate-600">Employees</span>
            <EmployeePicker
              employees={employees.map(e => ({
                id: e.id,
                idNumber: e.idNumber,
                firstName: e.firstName,
                lastName: e.lastName,
              }))}
            />
          </div>
        </ActionForm>
      </section>

      <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
        <strong>Heads-up:</strong> Batch apply <em>overwrites</em> any existing status for each
        day in the selected range. Use the <strong>Clear</strong> option to remove all records for
        the chosen month instead.
      </div>
    </div>
  );
}