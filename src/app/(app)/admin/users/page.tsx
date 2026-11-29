import { prisma } from "@/lib/prisma";
import { requirePermission, can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { canCreateUserWithRole, canManageUser } from "@/lib/role-hierarchy";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { createUser, toggleUserActive, updateUserRole, deleteUser } from "@/app/actions/users";

export default async function UsersPage() {
  const me = await requirePermission(PERMISSIONS.USER_VIEW);
  const [users, roles] = await Promise.all([
    prisma.user.findMany({ include: { role: true, employee: true }, orderBy: { createdAt: "asc" } }),
    prisma.role.findMany({ orderBy: { name: "asc" } }),
  ]);
  const canManage = can(me.permissions, PERMISSIONS.USER_MANAGE);
  const isSuper = me.roleName === "SUPERADMIN";
  const assignableRoles = roles.filter(r => canCreateUserWithRole(me.roleName, r.name));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Accounts</h1>

      {canManage && assignableRoles.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Create account</h2>
          <p className="mb-3 text-xs text-slate-500">
            Assignable roles for <strong>{me.roleName}</strong>:{" "}
            <strong>{assignableRoles.map(r => r.name).join(", ")}</strong>.
            If <strong>ID number</strong> + <strong>full name</strong> match an existing employee,
            they&apos;ll be linked automatically.
          </p>
          <ActionForm action={createUser} submitLabel="Create account">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
              <Field label="Full name" name="name" required placeholder="Juan Dela Cruz" />
              <Field label="ID number" name="idNumber" placeholder="LTO1234" />
              <Field label="Email" name="email" type="email" required />
              <Field label="Password" name="password" type="password" required />
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-slate-600">Role *</span>
                <select name="roleId" required
                  className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
                  <option value="">Select…</option>
                  {assignableRoles.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                </select>
              </label>
            </div>
          </ActionForm>
        </section>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-sm">
          <thead className="bg-slate-100 text-left text-xs uppercase text-slate-600">
            <tr>
              <th className="px-4 py-2">Name</th>
              <th className="px-4 py-2">Email</th>
              <th className="px-4 py-2">Role</th>
              <th className="px-4 py-2">Employee link</th>
              <th className="px-4 py-2">Status</th>
              {canManage && <th className="px-4 py-2 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody>
            {users.map(u => {
              const canEdit = canManage && canManageUser(me.roleName, u.role.name) && u.id !== me.id;
              const roleChoices = roles.filter(r => canCreateUserWithRole(me.roleName, r.name));
              return (
                <tr key={u.id} className="border-t border-slate-100">
                  <td className="px-4 py-2 font-medium">{u.name}</td>
                  <td className="px-4 py-2 text-slate-600">{u.email}</td>
                  <td className="px-4 py-2">
                    {isSuper && u.id !== me.id ? (
                      <form action={updateUserRole} className="flex items-center gap-2">
                        <input type="hidden" name="id" value={u.id} />
                        <select name="roleId" defaultValue={u.roleId}
                          className="rounded border border-slate-300 px-2 py-1 text-xs text-slate-900">
                          {roleChoices.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}
                        </select>
                        <button className="text-xs text-blue-600 hover:underline">Set</button>
                      </form>
                    ) : (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs">{u.role.name}</span>
                    )}
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {u.employee
                      ? <span className="rounded bg-green-100 px-2 py-0.5 text-green-800">{u.employee.idNumber}</span>
                      : <span className="text-slate-400">— none —</span>}
                  </td>
                  <td className="px-4 py-2">
                    <span className={u.isActive ? "text-green-600" : "text-red-600"}>
                      {u.isActive ? "Active" : "Disabled"}
                    </span>
                  </td>
                  {canManage && (
                    <td className="px-4 py-2 text-right">
                      {canEdit && (
                        <>
                          <form action={toggleUserActive} className="inline mr-3">
                            <input type="hidden" name="id" value={u.id} />
                            <button className="text-xs text-blue-600 hover:underline">
                              {u.isActive ? "Disable" : "Enable"}
                            </button>
                          </form>
                          {isSuper && u.role.name !== "SUPERADMIN" && (
                            <form action={deleteUser} className="inline">
                              <input type="hidden" name="id" value={u.id} />
                              <button className="text-xs text-red-600 hover:underline">Delete</button>
                            </form>
                          )}
                        </>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}