"use client";
import { useState } from "react";

type Emp = { id: string; idNumber: string; firstName: string; lastName: string };

export function EmployeePicker({ employees }: { employees: Emp[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const allSelected = employees.length > 0 && selected.size === employees.length;

  const toggleAll = () => {
    if (allSelected) setSelected(new Set());
    else setSelected(new Set(employees.map(e => e.id)));
  };

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setSelected(next);
  };

  if (employees.length === 0) {
    return <p className="text-sm text-slate-500">No active employees.</p>;
  }

  return (
    <div className="rounded border border-slate-200 p-3">
      <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
        <input type="checkbox" checked={allSelected} onChange={toggleAll} />
        Select all ({selected.size} / {employees.length})
      </label>
      <div className="grid max-h-64 grid-cols-1 gap-1 overflow-y-auto md:grid-cols-2">
        {employees.map(e => (
          <label key={e.id} className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              name="employeeIds"
              value={e.id}
              checked={selected.has(e.id)}
              onChange={() => toggle(e.id)}
            />
            <span className="font-mono text-xs text-slate-500">{e.idNumber}</span>
            {e.lastName}, {e.firstName}
          </label>
        ))}
      </div>
    </div>
  );
}