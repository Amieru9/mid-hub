import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { prisma } from "@/lib/prisma";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { updateSettings } from "@/app/actions/settings";
import { updateStatusConfig } from "@/app/actions/status-config";

export default async function SettingsPage() {
  const me = await getSessionUser();
  if (!me) redirect("/login");
  if (me.roleName !== "SUPERADMIN") redirect("/dashboard");

  const [s, statusConfigs] = await Promise.all([
    getSettings(),
    prisma.attendanceStatusConfig.findMany({ orderBy: { value: "asc" } }),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">System Settings</h1>
        <p className="text-sm text-slate-500">SUPERADMIN only. Changes apply immediately.</p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Tax</h2>
        <ActionForm action={updateSettings} submitLabel="Save tax settings">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Base tax rate (%)" name="baseTaxRate" type="number" step="any" min="0" required
              defaultValue={s.baseTaxRate.toFixed(2)} />
            <Field label="Surcharge rate (%)" name="surchargeTaxRate" type="number" step="any" min="0" required
              defaultValue={s.surchargeTaxRate.toFixed(2)} />
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Base tax applies to non-exempt employees. Surcharge is added on top when YTD exceeds the threshold.
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Threshold mode</span>
            <select name="thresholdMode" defaultValue={s.thresholdMode}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900">
              <option value="PER_EMPLOYEE">Per-employee (monthly rate × 12)</option>
              <option value="GLOBAL">Global fixed amount</option>
            </select>
          </label>
          <Field label="Global threshold (₱) — only in GLOBAL mode" name="thresholdValue"
            type="number" step="any" min="0" defaultValue={s.thresholdValue.toFixed(2)} />
        </ActionForm>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-1 text-sm font-semibold text-slate-700">Attendance statuses</h2>
        <p className="mb-3 text-xs text-slate-500">
          <strong>Auto-DTR hours</strong>: when this status is set on a day and there&apos;s no DTR entry,
          payroll treats that day as having this many worked hours (at the shift&apos;s per-minute rate).
          Leave blank to require manual DTR.
        </p>
        <div className="space-y-2">
          {statusConfigs.map(c => (
            <div key={c.id} className="rounded border border-slate-200 p-2">
              <ActionForm action={updateStatusConfig} submitLabel="Save"
                className="grid grid-cols-1 gap-2 md:grid-cols-4 md:items-end">
                <input type="hidden" name="value" value={c.value} />
                <div className="md:col-span-2">
                  <span className="mb-1 block text-xs font-medium text-slate-600">
                    <span className={`rounded px-2 py-0.5 ${c.badge}`}>{c.short}</span>{" "}
                    <span className="font-mono text-[10px] text-slate-400">{c.value}</span>
                  </span>
                  <Field label="Display label" name="label" required defaultValue={c.label} />
                </div>
                <Field label="Auto-DTR hours" name="autoDtrHours" type="number" step="any" min="0"
                  defaultValue={c.autoDtrHours !== null ? c.autoDtrHours.toFixed(2) : ""}
                  placeholder="(manual)" />
              </ActionForm>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}