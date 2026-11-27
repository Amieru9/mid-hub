export const PERMISSIONS = {
  DASHBOARD_VIEW:    "dashboard.view",
  EMPLOYEE_VIEW:     "employee.view",
  EMPLOYEE_MANAGE:   "employee.manage",
  ATTENDANCE_VIEW:   "attendance.view",
  ATTENDANCE_MANAGE: "attendance.manage",
  SHIFT_VIEW:        "shift.view",
  SHIFT_MANAGE:      "shift.manage",
  DTR_VIEW:          "dtr.view",
  DTR_MANAGE:        "dtr.manage",
  PAYROLL_VIEW:      "payroll.view",
  USER_VIEW:         "user.view",
  USER_MANAGE:       "user.manage",
  ROLE_VIEW:         "role.view",
  ROLE_MANAGE:       "role.manage",
} as const;

export const PERMISSION_GROUPS: { group: string; items: { key: string; label: string }[] }[] = [
  { group: "Dashboard", items: [{ key: "dashboard.view", label: "View dashboard" }] },
  { group: "Employees", items: [
    { key: "employee.view", label: "View employees" },
    { key: "employee.manage", label: "Manage employees" },
  ]},
  { group: "Attendance", items: [
    { key: "attendance.view", label: "View attendance" },
    { key: "attendance.manage", label: "Record attendance" },
  ]},
  { group: "Shifts", items: [
    { key: "shift.view", label: "View shifts" },
    { key: "shift.manage", label: "Manage shifts" },
  ]},
  { group: "DTR", items: [
    { key: "dtr.view", label: "View DTR" },
    { key: "dtr.manage", label: "Record DTR" },
  ]},
  { group: "Payroll", items: [
    { key: "payroll.view", label: "View payroll" },
  ]},
  { group: "Accounts", items: [
    { key: "user.view", label: "View users" },
    { key: "user.manage", label: "Manage users" },
  ]},
  { group: "Roles", items: [
    { key: "role.view", label: "View roles" },
    { key: "role.manage", label: "Manage roles" },
  ]},
];