import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { ActionForm } from "@/components/ActionForm";
import { Field } from "@/components/Field";
import { updateProfile, changePassword } from "@/app/actions/account";

export default async function AccountPage() {
  const me = await getSessionUser();
  if (!me) redirect("/login");

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My Account</h1>
        <p className="text-sm text-slate-500">Update your profile or change your password.</p>
      </div>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Profile</h2>
        <ActionForm action={updateProfile} submitLabel="Save profile">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Field label="Full name" name="name" required defaultValue={me.name} />
            <Field label="Email" name="email" type="email" required defaultValue={me.email} />
          </div>
          <div className="rounded border border-slate-200 bg-slate-50 p-2 text-xs text-slate-600">
            Role: <strong>{me.roleName}</strong> — only a SUPERADMIN can change your role.
          </div>
        </ActionForm>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Change password</h2>
        <ActionForm action={changePassword} submitLabel="Update password">
          <Field label="Current password" name="current" type="password" required />
          <Field label="New password" name="next" type="password" required />
          <Field label="Confirm new password" name="confirm" type="password" required />
        </ActionForm>
      </section>
    </div>
  );
}