"use client";
import { useState } from "react";
import { ActionForm } from "@/components/ActionForm";
import { saveDtrMonth } from "@/app/actions/dtr";
import { DragScroll } from "./DragScroll";

const DOW = ["S", "M", "T", "W", "T", "F", "S"];

type Day = { d: number; dow: number; isWeekend: boolean };
type Row = {
  id: string; idNumber: string; firstName: string; lastName: string;
  shift: string | null; shiftIn: string | null; shiftOut: string | null;
};

export function DtrMonthlyGrid({
  employees, days, month, initialValues,
}: {
  employees: Row[];
  days: Day[];
  month: string;
  initialValues: Record<string, string>;
}) {
  const [cells, setCells] = useState<Record<string, string>>(initialValues);

  const key = (empId: string, d: number) => `${empId}_${d}`;

  const setCell = (empId: string, d: number, v: string) => {
    setCells(prev => ({ ...prev, [key(empId, d)]: v }));
  };

  const fillWeekdays = (empId: string) => {
    const emp = employees.find(e => e.id === empId);
    if (!emp?.shiftIn || !emp?.shiftOut) {
      alert("This employee has no shift assigned. Assign one in Employees first.");
      return;
    }
    const next = { ...cells };
    for (const day of days) {
      if (day.isWeekend) continue;
      next[key(empId, day.d)] = `${emp.shiftIn}-${emp.shiftOut}`;
    }
    setCells(next);
  };

  const clearRow = (empId: string) => {
    const next = { ...cells };
    for (const day of days) next[key(empId, day.d)] = "";
    setCells(next);
  };

  return (
    <ActionForm action={saveDtrMonth} submitLabel="Save cutoff">
      <input type="hidden" name="month" value={month} />

      <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 p-2 text-xs text-blue-800">
        <strong>Fill</strong> auto-fills each employee&apos;s assigned shift times.
        Format: <code className="rounded bg-white px-1 font-mono">HH:MM-HH:MM</code> (e.g. <code className="rounded bg-white px-1 font-mono">07:00-16:00</code>).
      </div>

      <DragScroll>
        <div className="rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-100 text-slate-600">
                <th className="sticky left-0 z-20 bg-slate-100 px-3 py-2 text-left">Employee</th>
                <th className="bg-slate-100 px-1 py-2 text-center text-xs">Fill</th>
                {days.map(day => (
                  <th key={day.d}
                    className={`px-1 py-2 text-center ${day.isWeekend ? "bg-amber-100 text-amber-800" : ""}`}>
                    <div>{day.d}</div>
                    <div className="text-[10px] opacity-70">{DOW[day.dow]}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {employees.map(e => (
                <tr key={e.id} className="border-t border-slate-100">
                  <td className="sticky left-0 z-10 whitespace-nowrap bg-white px-3 py-1 font-medium">
                    {e.lastName}, {e.firstName}
                    <div className="text-[10px] font-normal text-slate-400">{e.shift ?? "no shift"}</div>
                  </td>
                  <td className="bg-white px-1 py-1 text-center">
                    <div className="flex flex-col gap-0.5">
                      <button type="button" onClick={() => fillWeekdays(e.id)}
                        className="rounded bg-blue-600 px-2 py-0.5 text-[10px] font-medium text-white hover:bg-blue-700">
                        Fill
                      </button>
                      <button type="button" onClick={() => clearRow(e.id)}
                        className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-medium text-slate-700 hover:bg-slate-300">
                        Clr
                      </button>
                    </div>
                  </td>
                  {days.map(day => {
                    const k = key(e.id, day.d);
                    return (
                      <td key={day.d} className={`px-0.5 py-0.5 ${day.isWeekend ? "bg-amber-50" : ""}`}>
                        <input
                          type="text"
                          name={`cell_${e.id}_${day.d}`}
                          value={cells[k] ?? ""}
                          onChange={ev => setCell(e.id, day.d, ev.target.value)}
                          placeholder="07:00-16:00"
                          className={`w-[100px] rounded border border-slate-200 px-1 py-1 text-[11px] ${day.isWeekend ? "bg-amber-50" : "bg-white"} text-slate-900`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DragScroll>
    </ActionForm>
  );
}