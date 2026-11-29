export const ATTENDANCE_STATUSES = [
  { value: "CARAVAN",          label: "Caravan",          short: "CAR", badge: "bg-blue-100 text-blue-800",     autoDtrHours: 8 },
  { value: "E_PATROL",         label: "E-Patrol",         short: "EP",  badge: "bg-indigo-100 text-indigo-800",  autoDtrHours: 8 },
  { value: "SEMINAR",          label: "Seminar",          short: "SEM", badge: "bg-purple-100 text-purple-800",  autoDtrHours: 8 },
  { value: "WELLNESS_LEAVE",   label: "Wellness Leave",   short: "WL",  badge: "bg-teal-100 text-teal-800",      autoDtrHours: 8 },
  { value: "ABSENT",           label: "Absent",           short: "ABS", badge: "bg-red-100 text-red-800",        autoDtrHours: null },
  { value: "CTO",              label: "CTO",              short: "CTO", badge: "bg-orange-100 text-orange-800",  autoDtrHours: null },
  { value: "ABSENT_PERMITTED", label: "Absent Permitted", short: "AP",  badge: "bg-amber-100 text-amber-800",    autoDtrHours: 8 },
  { value: "LATE",             label: "Late",             short: "L",   badge: "bg-yellow-100 text-yellow-800",  autoDtrHours: null },
  { value: "HOLIDAY",          label: "Holiday",          short: "HOL", badge: "bg-green-100 text-green-800",    autoDtrHours: 8 },
  { value: "HALFDAY",          label: "Halfday",          short: "HD",  badge: "bg-cyan-100 text-cyan-800",      autoDtrHours: 4 },
  { value: "EARLY_OUT",        label: "Early Out",        short: "EO",  badge: "bg-pink-100 text-pink-800",      autoDtrHours: null },
  { value: "SUSPENDED",        label: "Suspended",        short: "SUS", badge: "bg-gray-200 text-gray-800",      autoDtrHours: null },
  // NEW — written by the leave module on approval (paid vs unpaid)
  { value: "LEAVE",            label: "Paid Leave",       short: "LV",  badge: "bg-emerald-100 text-emerald-800", autoDtrHours: 8 },
  { value: "LWOP",             label: "Leave Without Pay", short: "LWP", badge: "bg-slate-200 text-slate-700",    autoDtrHours: null },
] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]["value"];
export const STATUS_VALUES = ATTENDANCE_STATUSES.map(s => s.value);
export const statusMeta = (v: string) => ATTENDANCE_STATUSES.find(s => s.value === v);