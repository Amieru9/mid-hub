import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { updateEmployee } from "@/app/actions/employees";

export default async function EditEmployeePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission(PERMISSIONS.EMPLOYEE_MANAGE);
  const { id } = await params;
  const [e, shifts] = await Promise.all([
    prisma.employee.findUnique({ where: { id } }),
    prisma.shift.findMany({ orderBy: { name: "asc" } }),
  ]);
  if (!e) notFound();

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-2xl font-bold">Edit employee</h1>
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <ActionForm action={updateEmployee} submitLabel="Save changes">
          <input type="hidden" name="id" value={e.id} />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="ID Number" name="idNumber" required defaultValue={e.idNumber} />
            <Field label="First Name" name="firstName" required defaultValue={e.firstName} />
            <Field label="Middle Name" name="middleName" defaultValue={e.middleName ?? ""} />
            <Field label="Last Name" name="lastName" required defaultValue={e.lastName} />
            <Field label="Birthday" name="birthday" type="date" required defaultValue={e.birthday.toISOString().slice(0, 10)} />
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-600">Shift</span>
              <select name="shiftId" defaultValue={e.shiftId ?? ""}
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
                <option value="">— none —</option>
                {shifts.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <Field label="Daily Rate (₱)" name="dailyRate" type="number" step="any" min="0"
              defaultValue={e.dailyRate !== null && e.dailyRate !== undefined ? e.dailyRate.toFixed(2) : ""} />
            <label className="flex items-center gap-2 pt-5 text-sm text-slate-700">
              <input type="checkbox" name="taxExempt" defaultChecked={e.taxExempt} /> Tax exempt
            </label>
          </div>
        </ActionForm>
      </div>
    </div>
  );
}