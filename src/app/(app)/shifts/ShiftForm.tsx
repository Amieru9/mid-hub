"use client";
import { useState, useActionState } from "react";
import { createShift, updateShift } from "@/app/actions/shifts";

type ShiftData = {
  id: string; name: string; startTime: string; endTime: string;
  isFlexible: boolean; flexInStart: string | null; flexInEnd: string | null;
};

export function ShiftForm({ shift }: { shift?: ShiftData }) {
  const action = shift ? updateShift : createShift;
  const [state, formAction, pending] = useActionState(action, { error: "" });
  const [isFlex, setIsFlex] = useState(shift?.isFlexible ?? false);

  return (
    <form action={formAction} className="space-y-3">
      {shift && <input type="hidden" name="id" value={shift.id} />}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Name</span>
          <input name="name" required defaultValue={shift?.name ?? ""} placeholder="1st Shift"
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">Start</span>
          <input name="startTime" type="time" required defaultValue={shift?.startTime ?? "07:00"}
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-600">End</span>
          <input name="endTime" type="time" required defaultValue={shift?.endTime ?? "16:00"}
            className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
        </label>
      </div>

      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input type="checkbox" name="isFlexible" checked={isFlex} onChange={e => setIsFlex(e.target.checked)} />
        Flexible time shift (arrive/depart within a window)
      </label>

      {isFlex && (
        <div className="grid grid-cols-1 gap-3 rounded border border-blue-200 bg-blue-50 p-3 md:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-blue-800">Earliest arrival</span>
            <input name="flexInStart" type="time" defaultValue={shift?.flexInStart ?? "07:00"}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-blue-800">
              Latest arrival (past this = late, OT void)
            </span>
            <input name="flexInEnd" type="time" defaultValue={shift?.flexInEnd ?? "09:00"}
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900" />
          </label>
          <p className="col-span-full text-xs text-blue-800">
            Regular hours = shift duration ({shift?.startTime ?? "07:00"}–{shift?.endTime ?? "16:00"}).
            OT = worked beyond that, min 2h / max 3h. Past latest arrival = late, OT void.
          </p>
        </div>
      )}

      {state.error && <p className="text-sm text-red-600">{state.error}</p>}

      <button disabled={pending}
        className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50">
        {pending ? "Saving…" : shift ? "Save changes" : "Create shift"}
      </button>
    </form>
  );
}