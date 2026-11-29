import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { PERMISSIONS } from "@/lib/permissions";
import { logoutAction } from "@/app/actions/auth";
import { SidebarNav } from "@/components/SidebarNav";
import { isRestricted } from "@/lib/scope";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  type Item = { href: string; label: string; perm: string };
  type Group = { title: string; items: Item[] };

  const restricted = isRestricted(user);

  const allGroups: Group[] = restricted
    ? [
        { title: "Overview", items: [
          { href: "/dashboard", label: "Dashboard", perm: PERMISSIONS.DASHBOARD_VIEW },
        ]},
        { title: "My Records", items: [
          { href: "/attendance/monthly", label: "Attendance", perm: PERMISSIONS.ATTENDANCE_VIEW },
          { href: "/dtr/monthly",        label: "DTR",        perm: PERMISSIONS.DTR_VIEW },
          { href: "/payroll",            label: "Payroll",    perm: PERMISSIONS.PAYROLL_VIEW },
        ]},
      ]
    : [
        { title: "Overview", items: [
          { href: "/dashboard", label: "Dashboard", perm: PERMISSIONS.DASHBOARD_VIEW },
        ]},
        { title: "People", items: [
          { href: "/employees",   label: "Employees", perm: PERMISSIONS.EMPLOYEE_VIEW },
          { href: "/admin/users", label: "Users",     perm: PERMISSIONS.USER_VIEW },
        ]},
        { title: "Schedule", items: [
          { href: "/shifts", label: "Shifts", perm: PERMISSIONS.SHIFT_VIEW },
        ]},
        { title: "Attendance", items: [
          { href: "/attendance/monthly", label: "Monthly Grid", perm: PERMISSIONS.ATTENDANCE_VIEW },
          { href: "/attendance/batch",   label: "Batch Fill",   perm: PERMISSIONS.ATTENDANCE_VIEW },
          { href: "/dtr/monthly",        label: "DTR",          perm: PERMISSIONS.DTR_VIEW },
        ]},
        { title: "Payroll", items: [
          { href: "/payroll",       label: "Employee Pay", perm: PERMISSIONS.PAYROLL_VIEW },
          { href: "/payroll/batch", label: "Batch Sheet",  perm: PERMISSIONS.PAYROLL_VIEW },
        ]},
        { title: "Admin", items: [
          { href: "/admin/roles",    label: "Roles",    perm: PERMISSIONS.ROLE_VIEW },
          { href: "/admin/settings", label: "Settings", perm: "*" },
          ...(user.roleName === "SUPERADMIN"
            ? [{ href: "/admin/debug", label: "Debug", perm: "*" }]
            : []),
        ]},
      ];

  const groups = allGroups
    .map(g => ({ ...g, items: g.items.filter(i => can(user.permissions, i.perm)) }))
    .filter(g => g.items.length > 0);

  const initials = user.name.split(" ").map(s => s[0]).slice(0, 2).join("").toUpperCase();

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="flex w-60 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="border-b border-slate-100 px-4 py-4">
          <p className="text-lg font-bold text-slate-900">MID Hub</p>
          <p className="text-xs text-slate-500">MID Service Desk</p>
        </div>

        <nav className="flex-1 overflow-y-auto p-2">
          <SidebarNav groups={groups.map(g => ({
            title: g.title,
            items: g.items.map(i => ({ href: i.href, label: i.label })),
          }))} />
        </nav>

        <div className="border-t border-slate-200 p-3">
          <Link href="/account" className="mb-2 flex items-center gap-2 rounded-md p-2 hover:bg-slate-100">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              {initials}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.roleName}</p>
            </div>
          </Link>
          <div className="flex items-center justify-between gap-2 px-2">
            <Link href="/account" className="text-xs text-slate-600 hover:underline">Account</Link>
            <form action={logoutAction}>
              <button className="text-xs font-medium text-red-600 hover:underline">Sign out</button>
            </form>
          </div>
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        <main className="p-6">{children}</main>
      </div>
    </div>
  );
}