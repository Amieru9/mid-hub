import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { updateSettings } from "@/app/actions/settings";

export default async function SettingsPage() {
  const me = await getSessionUser();
  if (!me) redirect("/login");
  if (me.roleName !== "SUPERADMIN") redirect("/dashboard");

  const s = await getSettings();

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold">Tax Settings</h1>
        <p className="text-sm text-slate-500">
          SUPERADMIN only. Changes take effect immediately on the payroll page.
        </p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <ActionForm action={updateSettings} submitLabel="Save settings">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field
              label="Base tax rate (%)"
              name="baseTaxRate"
              type="number"
              step="any"
              min="0"
              required
              defaultValue={s.baseTaxRate.toFixed(2)}
            />
            <Field
              label="Surcharge rate (%)"
              name="surchargeTaxRate"
              type="number"
              step="any"
              min="0"
              required
              defaultValue={s.surchargeTaxRate.toFixed(2)}
            />
          </div>

          <div className="rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            <p><strong>Base tax</strong> = applied to non-exempt employees.</p>
            <p><strong>Surcharge</strong> = added on top when yearly income exceeds the threshold. Applies to both exempt and non-exempt.</p>
          </div>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-600">Threshold mode</span>
            <select
              name="thresholdMode"
              defaultValue={s.thresholdMode}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900"
            >
              <option value="PER_EMPLOYEE">Per-employee (monthly rate × 12)</option>
              <option value="GLOBAL">Global fixed amount</option>
            </select>
          </label>

          <Field
            label="Global threshold (₱) — only used in GLOBAL mode"
            name="thresholdValue"
            type="number"
            step="any"
            min="0"
            defaultValue={s.thresholdValue.toFixed(2)}
          />
        </ActionForm>
      </section>

      <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
        <strong>How tax is computed:</strong>
        <ul className="mt-2 list-disc pl-5 space-y-1">
          <li><strong>Tax-exempt</strong> employee: 0% base. If yearly gross &gt; threshold, add surcharge (default 2%).</li>
          <li><strong>Non-exempt</strong> employee: base rate (default 3%). If yearly gross &gt; threshold, add surcharge on top.</li>
          <li>Threshold = employee's monthly rate × 12 (per-employee mode) OR a fixed global amount.</li>
          <li>All amounts computed to the cent.</li>
        </ul>
      </div>
    </div>
  );
}