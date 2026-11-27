export const ATTENDANCE_STATUSES = [
  { value: "CARAVAN",          label: "Caravan",          short: "CAR", badge: "bg-blue-100 text-blue-800" },
  { value: "E_PATROL",         label: "E-Patrol",         short: "EP",  badge: "bg-indigo-100 text-indigo-800" },
  { value: "SEMINAR",          label: "Seminar",          short: "SEM", badge: "bg-purple-100 text-purple-800" },
  { value: "WELLNESS_LEAVE",   label: "Wellness Leave",   short: "WL",  badge: "bg-teal-100 text-teal-800" },
  { value: "ABSENT",           label: "Absent",           short: "ABS", badge: "bg-red-100 text-red-800" },
  { value: "CTO",              label: "CTO",              short: "CTO", badge: "bg-orange-100 text-orange-800" },
  { value: "ABSENT_PERMITTED", label: "Absent Permitted", short: "AP",  badge: "bg-amber-100 text-amber-800" },
  { value: "LATE",             label: "Late",             short: "L",   badge: "bg-yellow-100 text-yellow-800" },
  { value: "HOLIDAY",          label: "Holiday",          short: "HOL", badge: "bg-green-100 text-green-800" },
  { value: "HALFDAY",          label: "Halfday",          short: "HD",  badge: "bg-cyan-100 text-cyan-800" },
  { value: "EARLY_OUT",        label: "Early Out",        short: "EO",  badge: "bg-pink-100 text-pink-800" },
  { value: "SUSPENDED",        label: "Suspended",        short: "SUS", badge: "bg-gray-200 text-gray-800" },
] as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]["value"];
export const STATUS_VALUES = ATTENDANCE_STATUSES.map(s => s.value);
export const statusMeta = (v: string) => ATTENDANCE_STATUSES.find(s => s.value === v);
