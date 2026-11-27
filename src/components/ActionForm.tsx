"use client";
import { useActionState, type ReactNode } from "react";

type State = { error?: string; ok?: string };

export function ActionForm({
  action, children, submitLabel = "Save", className = "",
}: {
  action: (prev: State, fd: FormData) => Promise<State>;
  children: ReactNode; submitLabel?: string; className?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className={`space-y-3 ${className}`}>
      {children}
      {state?.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state?.ok && <p className="text-sm text-green-600">{state.ok}</p>}
      <button disabled={pending}
        className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        {pending ? "Saving..." : submitLabel}
      </button>
    </form>
  );
}
