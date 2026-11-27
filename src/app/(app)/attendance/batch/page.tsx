import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { ATTENDANCE_STATUSES } from "@/lib/attendance-statuses";
import { toDateInput } from "@/lib/date";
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
  const today = toDateInput(new Date());

  return (
    <div className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Batch Attendance</h1>
          <p className="text-sm text-slate-500">
            Apply a status to many employees over any date range.
          </p>
        </div>
        <Link href="/attendance/monthly" className="text-sm text-blue-600 hover:underline">
          ← Monthly grid
        </Link>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <ActionForm action={saveBatchAttendance} submitLabel="Apply">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Start date</span>
              <input name="startDate" type="date" required defaultValue={today}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">End date</span>
              <input name="endDate" type="date" required defaultValue={today}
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
              <select name="scope" defaultValue="all"
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
                <option value="all">All days</option>
                <option value="weekdays">Weekdays only</option>
                <option value="weekends">Weekends only</option>
              </select>
            </label>
          </div>

          <label className="mt-2 flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" name="skipExisting" /> Skip days that already have a status
          </label>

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

      <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
        <strong>Examples:</strong>
        <ul className="mt-1 list-disc pl-5 space-y-0.5">
          <li><strong>Caravan, Nov 28–29</strong> → start=2026-11-28, end=2026-11-29, status=Caravan, select only those employees</li>
          <li><strong>Holiday for everyone, Nov 2</strong> → start=end=2026-11-02, status=Holiday, Select all</li>
          <li><strong>Absent every weekend</strong> → start/end = month, scope=Weekends</li>
        </ul>
      </div>
    </div>
  );
}