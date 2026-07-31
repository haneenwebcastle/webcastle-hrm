import { queryOptions } from "@tanstack/react-query"

import { listEmployeesQuery } from "@/app/dashboard/employees/actions"

// Identity-only employee list (email/name/avatar/provider/isSuperAdmin,
// no company/role filtering — see apis/src/modules/employee/employee.
// service.ts's header comment). Kept narrowly for identity-level lookups
// (e.g. "does this email already exist" checks) — this is NOT the employee
// directory anymore. The directory is lib/queries/company-memberships.ts's
// membershipsListQueryOptions, which is what powers
// app/dashboard/employees/page.tsx now.
export interface EmployeesListParams {
  search?: string
  // Platform-wide "who has unrestricted access" — see
  // employee.service.ts's listEmployees; Super-Admin-actor-only
  // server-side, silently ignored for anyone else. Used by
  // role-employees-sheet.tsx when viewing the Super Admin role.
  isSuperAdmin?: boolean
  page?: number
  limit?: number
}

export const employeeKeys = {
  all: ["employees"] as const,
  lists: () => [...employeeKeys.all, "list"] as const,
  list: (params: EmployeesListParams) => [...employeeKeys.lists(), params] as const,
}

export const employeesListQueryOptions = (params: EmployeesListParams) =>
  queryOptions({
    queryKey: employeeKeys.list(params),
    queryFn: () => listEmployeesQuery(params),
  })
