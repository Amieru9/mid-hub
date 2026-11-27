import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { logoutAction } from "@/app/actions/auth";

export const instant = false;

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const nav = [
  { href: "/dashboard",          label: "Dashboard",       perm: PERMISSIONS.DASHBOARD_VIEW },
  { href: "/employees",          label: "Employees",       perm: PERMISSIONS.EMPLOYEE_VIEW },
  { href: "/attendance",         label: "Attendance",      perm: PERMISSIONS.ATTENDANCE_VIEW },
  { href: "/attendance/monthly", label: "Attendance Month",perm: PERMISSIONS.ATTENDANCE_VIEW },
  { href: "/attendance/batch",   label: "Batch Fill",      perm: PERMISSIONS.ATTENDANCE_VIEW },
  { href: "/shifts",             label: "Shifts",          perm: PERMISSIONS.SHIFT_VIEW },
  { href: "/dtr",                label: "DTR",             perm: PERMISSIONS.DTR_VIEW },
  { href: "/dtr/monthly",        label: "DTR Month",       perm: PERMISSIONS.DTR_VIEW },
  { href: "/payroll",            label: "Payroll",         perm: PERMISSIONS.PAYROLL_VIEW },
  { href: "/payroll/batch",      label: "Payroll Sheet",   perm: PERMISSIONS.PAYROLL_VIEW },
  { href: "/admin/users",        label: "Users",           perm: PERMISSIONS.USER_VIEW },
  { href: "/admin/roles",        label: "Roles",           perm: PERMISSIONS.ROLE_VIEW },
  { href: "/admin/settings",     label: "Settings",        perm: "*" },
  ...(user.roleName === "SUPERADMIN"
    ? [{ href: "/admin/debug", label: "Debug", perm: "*" }]
    : []),
].filter(n => can(user.permissions, n.perm));

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="w-56 shrink-0 border-r border-slate-200 bg-white p-4">
        <div className="mb-6">
          <p className="text-lg font-bold">MID Hub</p>
          <p className="text-xs text-slate-500">MID Service Desk</p>
        </div>
        <nav className="space-y-1">
          {nav.map(n => (
            <Link key={n.href} href={n.href}
              className="block rounded px-3 py-2 text-sm text-slate-700 hover:bg-slate-100">
              {n.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex-1">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
          <div className="text-sm text-slate-600">
            {user.name} · <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium">{user.roleName}</span>
          </div>
          <form action={logoutAction}>
            <button className="text-sm text-red-600 hover:underline">Sign out</button>
          </form>
        </header>
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}