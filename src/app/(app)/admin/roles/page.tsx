import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS, PERMISSION_GROUPS } from "@/lib/permissions";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { createRole, updateRolePermissions, deleteRole } from "@/app/actions/roles";

function PermissionGrid({ selected }: { selected: string[] }) {
  return (
    <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
      {PERMISSION_GROUPS.map(g => (
        <div key={g.group} className="rounded border border-slate-200 p-2">
          <p className="mb-1 text-xs font-semibold uppercase text-slate-500">{g.group}</p>
          {g.items.map(i => (
            <label key={i.key} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" name="permissions" value={i.key}
                defaultChecked={selected.includes(i.key) || selected.includes("*")} />
              {i.label}
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

export default async function RolesPage() {
  const me = await requirePermission(PERMISSIONS.ROLE_VIEW);
  const roles = await prisma.role.findMany({
    include: { _count: { select: { users: true } } },
    orderBy: [{ isSystem: "desc" }, { name: "asc" }],
  });
  const canManage = can(me.permissions, PERMISSIONS.ROLE_MANAGE);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Roles &amp; Permissions</h1>
        <p className="text-sm text-slate-500">
          System roles (SUPERADMIN / ADMIN / USER) can't be deleted. Custom roles can be created, edited, deleted.
        </p>
      </div>

      {canManage && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Create custom role</h2>
          <ActionForm action={createRole} submitLabel="Create role">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Field label="Role name" name="name" required placeholder="SUPERVISOR" />
              <Field label="Description" name="description" placeholder="Optional" />
            </div>
            <PermissionGrid selected={[]} />
          </ActionForm>
        </section>
      )}

      <div className="space-y-3">
        {roles.map(r => {
          const perms = JSON.parse(r.permissions) as string[];
          const isLocked = r.name === "SUPERADMIN";
          const canDelete = canManage && !r.isSystem && r._count.users === 0;

          return (
            <section key={r.id} className="rounded-lg border border-slate-200 bg-white p-4">
              <div className="mb-2 flex items-center justify-between">
                <div>
                  <p className="font-semibold text-slate-900">
                    {r.name}
                    {r.isSystem && (
                      <span className="ml-2 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">system</span>
                    )}
                    {isLocked && (
                      <span className="ml-2 rounded bg-red-100 px-2 py-0.5 text-xs text-red-700">locked</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {r.description ?? "—"} · {r._count.users} user(s)
                  </p>
                </div>
                {canDelete && (
                  <form action={deleteRole}>
                    <input type="hidden" name="id" value={r.id} />
                    <button className="text-sm text-red-600 hover:underline">Delete</button>
                  </form>
                )}
              </div>

              {canManage && !isLocked ? (
                <ActionForm action={updateRolePermissions} submitLabel="Update permissions">
                  <input type="hidden" name="id" value={r.id} />
                  <div className="mb-2">
                    <input
                      name="description"
                      defaultValue={r.description ?? ""}
                      placeholder="Description"
                      className="w-full rounded border border-slate-300 px-2 py-1 text-sm text-slate-900"
                    />
                  </div>
                  <PermissionGrid selected={perms} />
                </ActionForm>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {perms.includes("*")
                    ? <span className="rounded bg-red-100 px-2 py-0.5 text-xs text-red-700">* (all permissions)</span>
                    : perms.map(p => (
                      <span key={p} className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-700">{p}</span>
                    ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}