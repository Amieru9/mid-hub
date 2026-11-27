export function Field({ label, name, type = "text", required, defaultValue, placeholder, step, min, inputMode }: {
  label: string; name: string; type?: string;
  required?: boolean; defaultValue?: string | number; placeholder?: string;
  step?: string | number; min?: string | number;
  inputMode?: "text" | "decimal" | "numeric" | "email" | "tel" | "url" | "search" | "none";
}) {
  const isNumber = type === "number";
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">
        {label}{required && <span className="text-red-500"> *</span>}
      </span>
      <input
        name={name}
        type={isNumber ? "text" : type}
        inputMode={isNumber ? "decimal" : inputMode}
        pattern={isNumber ? "[0-9]+([.,][0-9]+)?" : undefined}
        required={required}
        defaultValue={defaultValue}
        placeholder={placeholder}
        data-step={step}
        data-min={min}
        className="w-full rounded border border-slate-300 px-3 py-2 text-sm text-slate-900"
      />
    </label>
  );
}