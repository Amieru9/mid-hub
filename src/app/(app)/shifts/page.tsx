import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { createShift, deleteShift } from "@/app/actions/shifts";
import { ShiftEditRow } from "./ShiftEditRow";

export default async function ShiftsPage() {
  const user = await requirePermission(PERMISSIONS.SHIFT_VIEW);
  const canManage = can(user.permissions, PERMISSIONS.SHIFT_MANAGE);
  const shifts = await prisma.shift.findMany({
    include: { _count: { select: { employees: true } } }, orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Shifts</h1>

      {canManage && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Create shift</h2>
          <ActionForm action={createShift} submitLabel="Create shift" className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Field label="Name" name="name" required placeholder="3rd Shift" />
            <Field label="Start time" name="startTime" type="time" required defaultValue="08:00" />
            <Field label="End time" name="endTime" type="time" required defaultValue="17:00" />
          </ActionForm>
        </section>
      )}

      <div className="space-y-2">
        {shifts.map(s => (
          <section key={s.id} className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm font-medium text-slate-700">
                {s.name} · {s.startTime}–{s.endTime} · {s._count.employees} employee(s)
              </p>
              {canManage && s._count.employees === 0 && (
                <form action={deleteShift}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="text-sm text-red-600 hover:underline">Delete</button>
                </form>
              )}
            </div>
            {canManage && (
              <ShiftEditRow shift={{ id: s.id, name: s.name, startTime: s.startTime, endTime: s.endTime }} />
            )}
          </section>
        ))}
        {shifts.length === 0 && (
          <p className="rounded-lg border border-slate-200 bg-white p-6 text-center text-slate-400">No shifts yet.</p>
        )}
      </div>
    </div>
  );
}