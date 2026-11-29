import { visibleEmployeeIds } from "@/lib/scope";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { createEmployee, deleteEmployee } from "@/app/actions/employees";

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePermission(PERMISSIONS.EMPLOYEE_VIEW);
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const where = q
    ? {
        OR: [
          { idNumber:   { contains: q.toUpperCase() } },
          { firstName:  { contains: q.toUpperCase() } },
          { lastName:   { contains: q.toUpperCase() } },
          { middleName: { contains: q.toUpperCase() } },
        ],
      }
    : undefined;
  const visible = visibleEmployeeIds(user);
  const [allEmployees, shifts] = await Promise.all([
    prisma.employee.findMany({ where, orderBy: [{ lastName: "asc" }, { firstName: "asc" }] }),
    prisma.shift.findMany({ orderBy: { name: "asc" } }),
  ]);
  const employees = visible === null
    ? allEmployees
    : allEmployees.filter(e => visible.includes(e.id));
  const canManage = can(user.permissions, PERMISSIONS.EMPLOYEE_MANAGE);

  return (
    <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
            <h1 className="text-2xl font-bold">Employees</h1>
            <form className="flex items-end gap-2">
                <input name="q" defaultValue={q} placeholder="Search ID, name…"
                className="rounded border border-slate-300 px-3 py-2 text-sm text-slate-900 w-64" />
                <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white">Search</button>
                {q && <Link href="/employees" className="text-sm text-slate-500 hover:underline">Clear</Link>}
            </form>
        </div>

      {canManage && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Add employee</h2>
          <ActionForm action={createEmployee} submitLabel="Create employee">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
              <Field label="ID Number" name="idNumber" required placeholder="LTO1234" />
              <Field label="First Name" name="firstName" required placeholder="Juan" />
              <Field label="Middle Name" name="middleName" placeholder="Santos" />
              <Field label="Last Name" name="lastName" required placeholder="Dela Cruz" />
              <Field label="Birthday" name="birthday" type="date" required />
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Shift</span>
                <select name="shiftId" defaultValue=""
                  className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
                  <option value="">— none —</option>
                  {shifts.map(s => (
                    <option key={s.id} value={s.id}>{s.name} ({s.startTime}–{s.endTime})</option>
                  ))}
                </select>
              </label>
              <Field label="Daily Rate (₱)" name="dailyRate" type="number" step="any" min="0" placeholder="974.91" />
              <label className="flex items-center gap-2 pt-5 text-sm text-slate-700">
                <input type="checkbox" name="taxExempt" /> Tax exempt
              </label>
            </div>
          </ActionForm>
        </section>
      )}

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-2">ID No.</th>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Birthday</th>
              <th className="px-4 py-2">Daily Rate</th>
              <th className="px-4 py-2">Tax</th>
              {canManage && <th className="px-4 py-2 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {employees.map(e => (
              <tr key={e.id} className="border-t border-slate-100">
                <td className="px-4 py-2 font-mono text-slate-700">{e.idNumber}</td>
                <td className="px-4 py-2 font-medium">
                  {e.lastName}, {e.firstName} {e.middleName ?? ""}
                </td>
                <td className="px-4 py-2 text-slate-600">{e.birthday.toISOString().slice(0, 10)}</td>
                <td className="px-4 py-2 text-slate-600">
                  {e.dailyRate !== null && e.dailyRate !== undefined ? `₱${e.dailyRate.toFixed(2)}` : "—"}
                </td>
                <td className="px-4 py-2 text-slate-600">{e.taxExempt ? "Exempt" : "Standard"}</td>
                {canManage && (
                  <td className="px-4 py-2 text-right">
                    <Link href={`/employees/${e.id}`} className="mr-3 text-blue-600 hover:underline">Edit</Link>
                    <form action={deleteEmployee} className="inline">
                      <input type="hidden" name="id" value={e.id} />
                      <button className="text-red-600 hover:underline">Delete</button>
                    </form>
                  </td>
                )}
              </tr>
            ))}
            {employees.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-slate-400">No employees yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}