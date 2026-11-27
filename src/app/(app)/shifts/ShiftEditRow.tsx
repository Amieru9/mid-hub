"use client";
import { useActionState } from "react";
import { updateShift } from "@/app/actions/shifts";

export function ShiftEditRow({ shift }: {
  shift: { id: string; name: string; startTime: string; endTime: string };
}) {
  const [state, formAction, pending] = useActionState(updateShift, { error: "" });
  return (
    <form action={formAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={shift.id} />
      <label className="text-xs text-slate-600">Name
        <input name="name" defaultValue={shift.name}
          className="mt-1 block w-40 rounded border border-slate-300 px-2 py-1 text-sm" />
      </label>
      <label className="text-xs text-slate-600">Start
        <input name="startTime" type="time" defaultValue={shift.startTime}
          className="mt-1 block rounded border border-slate-300 px-2 py-1 text-sm" />
      </label>
      <label className="text-xs text-slate-600">End
        <input name="endTime" type="time" defaultValue={shift.endTime}
          className="mt-1 block rounded border border-slate-300 px-2 py-1 text-sm" />
      </label>
      <button disabled={pending}
        className="rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50">
        {pending ? "Saving…" : "Save"}
      </button>
      {state.error && <span className="text-xs text-red-600">{state.error}</span>}
    </form>
  );
}