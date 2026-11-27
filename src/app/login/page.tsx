"use client";
import { useActionState } from "react";
import { loginAction } from "@/app/actions/auth";

export const instant = false;

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(loginAction, { error: "" });
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100">
      <div className="w-full max-w-sm rounded-xl bg-white p-8 shadow">
        <h1 className="text-xl font-bold">MID Hub</h1>
        <p className="mb-6 text-sm text-slate-500">MID Service Desk — Attendance &amp; Payroll</p>
        <form action={formAction} className="space-y-4">
          <input name="email" type="email" required placeholder="Email"
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm" />
          <input name="password" type="password" required placeholder="Password"
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm" />
          {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
          <button disabled={pending}
            className="w-full rounded bg-slate-900 py-2 text-sm font-medium text-white disabled:opacity-50">
            {pending ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}
