import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLog } from "@/lib/debug-log";
import { ActionForm } from "@/components/ActionForm";
import {
  wipeDtr, wipeAttendance, wipeEmployees, forceReseed,
  impersonate, clearDebugLog,
} from "@/app/actions/debug";

export default async function DebugPage() {
  const me = await getSessionUser();
  if (!me) redirect("/login");
  if (me.roleName !== "SUPERADMIN") redirect("/dashboard");

  const [users, employees, attendance, dtr, roles, shifts] = await Promise.all([
    prisma.user.count(),
    prisma.employee.count(),
    prisma.attendance.count(),
    prisma.dtrEntry.count(),
    prisma.role.count(),
    prisma.shift.count(),
  ]);
  const allUsers = await prisma.user.findMany({ include: { role: true }, orderBy: { email: "asc" } });
  const log = getLog().slice(0, 50);

  const stats = [
    { label: "Users", value: users },
    { label: "Employees", value: employees },
    { label: "Attendance", value: attendance },
    { label: "DTR entries", value: dtr },
    { label: "Roles", value: roles },
    { label: "Shifts", value: shifts },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-red-700">🐞 Debug Tools</h1>
        <p className="text-sm text-slate-500">SUPERADMIN only. Destructive actions cannot be undone.</p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Database counts</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {stats.map(s => (
            <div key={s.label} className="rounded border border-slate-200 p-3">
              <p className="text-xs text-slate-500">{s.label}</p>
              <p className="text-lg font-bold">{s.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">System</h2>
        <dl className="grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
          <Info label="Node" value={process.version} />
          <Info label="Platform" value={process.platform} />
          <Info label="Env" value={process.env.NODE_ENV ?? "—"} />
          <Info label="Uptime (s)" value={Math.floor(process.uptime()).toString()} />
        </dl>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Impersonate user</h2>
        <p className="mb-3 text-xs text-slate-500">
          Log in as another user for testing. You will be redirected to their dashboard.
        </p>
        <ActionForm action={impersonate} submitLabel="Impersonate">
          <select name="userId" required
            className="w-full max-w-md rounded border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select user…</option>
            {allUsers.filter(u => u.id !== me.id).map(u => (
              <option key={u.id} value={u.id}>{u.email} — {u.role.name}</option>
            ))}
          </select>
        </ActionForm>
      </section>

      <section className="rounded-lg border border-red-200 bg-red-50 p-4">
        <h2 className="mb-3 text-sm font-semibold text-red-800">⚠ Danger zone</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <WipeCard title="Wipe DTR entries" confirmWord="WIPE"
            description="Deletes every DTR entry. Employees and users stay." action={wipeDtr} />
          <WipeCard title="Wipe attendance" confirmWord="WIPE"
            description="Deletes every attendance record. Employees and users stay." action={wipeAttendance} />
          <WipeCard title="Wipe employees" confirmWord="WIPE EMPLOYEES"
            description="Deletes every employee AND their attendance & DTR rows." action={wipeEmployees} />
          <WipeCard title="Re-seed roles & shifts" confirmWord="RESEED"
            description="Resets ADMIN / USER permissions to defaults and re-creates default shifts."
            action={forceReseed} />
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700">Debug log (last 50)</h2>
          <form action={clearDebugLog}>
            <button className="text-xs text-red-600 hover:underline">Clear log</button>
          </form>
        </div>
        {log.length === 0 ? (
          <p className="text-xs text-slate-400">No events logged.</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {log.map((e, i) => (
              <li key={i} className="rounded bg-slate-50 px-2 py-1 font-mono">
                <span className="text-slate-500">{e.at}</span>{" "}
                <span className="font-semibold text-slate-700">{e.event}</span>{" "}
                {e.meta && <span className="text-slate-500">{JSON.stringify(e.meta)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-mono text-slate-800">{value}</dd>
    </div>
  );
}

function WipeCard({ title, description, confirmWord, action }: {
  title: string; description: string; confirmWord: string;
  action: (prev: { error: string; ok?: string }, fd: FormData) => Promise<{ error: string; ok?: string }>;
}) {
  return (
    <div className="rounded border border-red-200 bg-white p-3">
      <p className="text-sm font-semibold text-red-800">{title}</p>
      <p className="mb-2 text-xs text-slate-600">{description}</p>
      <ActionForm action={action} submitLabel={title}>
        <input name="confirm" placeholder={`Type ${confirmWord}`} required
          className="w-full rounded border border-slate-300 px-3 py-2 text-xs" />
      </ActionForm>
    </div>
  );
}import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLog } from "@/lib/debug-log";
import { ActionForm } from "@/components/ActionForm";
import {
  wipeDtr, wipeAttendance, wipeEmployees, forceReseed,
  impersonate, clearDebugLog,
} from "@/app/actions/debug";

export default async function DebugPage() {
  const me = await getSessionUser();
  if (!me) redirect("/login");
  if (me.roleName !== "SUPERADMIN") redirect("/dashboard");

  const [users, employees, attendance, dtr, roles, shifts] = await Promise.all([
    prisma.user.count(),
    prisma.employee.count(),
    prisma.attendance.count(),
    prisma.dtrEntry.count(),
    prisma.role.count(),
    prisma.shift.count(),
  ]);
  const allUsers = await prisma.user.findMany({ include: { role: true }, orderBy: { email: "asc" } });
  const log = getLog().slice(0, 50);

  const stats = [
    { label: "Users", value: users },
    { label: "Employees", value: employees },
    { label: "Attendance", value: attendance },
    { label: "DTR entries", value: dtr },
    { label: "Roles", value: roles },
    { label: "Shifts", value: shifts },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-red-700">🐞 Debug Tools</h1>
        <p className="text-sm text-slate-500">SUPERADMIN only. Destructive actions cannot be undone.</p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Database counts</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {stats.map(s => (
            <div key={s.label} className="rounded border border-slate-200 p-3">
              <p className="text-xs text-slate-500">{s.label}</p>
              <p className="text-lg font-bold">{s.value}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">System</h2>
        <dl className="grid grid-cols-2 gap-2 text-xs md:grid-cols-4">
          <Info label="Node" value={process.version} />
          <Info label="Platform" value={process.platform} />
          <Info label="Env" value={process.env.NODE_ENV ?? "—"} />
          <Info label="Uptime (s)" value={Math.floor(process.uptime()).toString()} />
        </dl>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Impersonate user</h2>
        <p className="mb-3 text-xs text-slate-500">
          Log in as another user for testing. You will be redirected to their dashboard.
        </p>
        <ActionForm action={impersonate} submitLabel="Impersonate">
          <select name="userId" required
            className="w-full max-w-md rounded border border-slate-300 px-3 py-2 text-sm">
            <option value="">Select user…</option>
            {allUsers.filter(u => u.id !== me.id).map(u => (
              <option key={u.id} value={u.id}>{u.email} — {u.role.name}</option>
            ))}
          </select>
        </ActionForm>
      </section>

      <section className="rounded-lg border border-red-200 bg-red-50 p-4">
        <h2 className="mb-3 text-sm font-semibold text-red-800">⚠ Danger zone</h2>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <WipeCard title="Wipe DTR entries" confirmWord="WIPE"
            description="Deletes every DTR entry. Employees and users stay." action={wipeDtr} />
          <WipeCard title="Wipe attendance" confirmWord="WIPE"
            description="Deletes every attendance record. Employees and users stay." action={wipeAttendance} />
          <WipeCard title="Wipe employees" confirmWord="WIPE EMPLOYEES"
            description="Deletes every employee AND their attendance & DTR rows." action={wipeEmployees} />
          <WipeCard title="Re-seed roles & shifts" confirmWord="RESEED"
            description="Resets ADMIN / USER permissions to defaults and re-creates default shifts."
            action={forceReseed} />
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-700">Debug log (last 50)</h2>
          <form action={clearDebugLog}>
            <button className="text-xs text-red-600 hover:underline">Clear log</button>
          </form>
        </div>
        {log.length === 0 ? (
          <p className="text-xs text-slate-400">No events logged.</p>
        ) : (
          <ul className="space-y-1 text-xs">
            {log.map((e, i) => (
              <li key={i} className="rounded bg-slate-50 px-2 py-1 font-mono">
                <span className="text-slate-500">{e.at}</span>{" "}
                <span className="font-semibold text-slate-700">{e.event}</span>{" "}
                {e.meta && <span className="text-slate-500">{JSON.stringify(e.meta)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-mono text-slate-800">{value}</dd>
    </div>
  );
}

function WipeCard({ title, description, confirmWord, action }: {
  title: string; description: string; confirmWord: string;
  action: (prev: { error: string; ok?: string }, fd: FormData) => Promise<{ error: string; ok?: string }>;
}) {
  return (
    <div className="rounded border border-red-200 bg-white p-3">
      <p className="text-sm font-semibold text-red-800">{title}</p>
      <p className="mb-2 text-xs text-slate-600">{description}</p>
      <ActionForm action={action} submitLabel={title}>
        <input name="confirm" placeholder={`Type ${confirmWord}`} required
          className="w-full rounded border border-slate-300 px-3 py-2 text-xs" />
      </ActionForm>
    </div>
  );
}