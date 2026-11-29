import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { deleteShift } from "@/app/actions/shifts";
import { ShiftForm } from "./ShiftForm";

export default async function ShiftsPage() {
  const user = await requirePermission(PERMISSIONS.SHIFT_VIEW);
  const canManage = can(user.permissions, PERMISSIONS.SHIFT_MANAGE);
  const shifts = await prisma.shift.findMany({
    include: { _count: { select: { employees: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Shifts</h1>

      {canManage && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Create shift</h2>
          <ShiftForm />
        </section>
      )}

      <div className="space-y-3">
        {shifts.map(s => (
          <section key={s.id} className="rounded-lg border border-slate-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-800">
                  {s.name}
                  {s.isFlexible && (
                    <span className="ml-2 rounded bg-blue-100 px-2 py-0.5 text-xs text-blue-700">flexible</span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {s.startTime}–{s.endTime}
                  {s.isFlexible && s.flexInStart && s.flexInEnd && ` (arrive ${s.flexInStart}–${s.flexInEnd})`}
                  {" · "}{s._count.employees} employee(s)
                </p>
              </div>
              {canManage && s._count.employees === 0 && (
                <form action={deleteShift}>
                  <input type="hidden" name="id" value={s.id} />
                  <button className="text-sm text-red-600 hover:underline">Delete</button>
                </form>
              )}
            </div>
            {canManage && (
              <ShiftForm
                shift={{
                  id: s.id, name: s.name, startTime: s.startTime, endTime: s.endTime,
                  isFlexible: s.isFlexible,
                  flexInStart: s.flexInStart ?? null,
                  flexInEnd: s.flexInEnd ?? null,
                }}
              />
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