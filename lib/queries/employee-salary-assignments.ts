import { queryOptions } from "@tanstack/react-query"

import { listEmployeeSalaryAssignmentsQuery } from "@/app/dashboard/employees/actions"

export const employeeSalaryAssignmentKeys = {
  all: ["employee-salary-assignments"] as const,
  lists: () => [...employeeSalaryAssignmentKeys.all, "list"] as const,
  list: (membershipId: string, companyId?: string) =>
    [...employeeSalaryAssignmentKeys.lists(), membershipId, companyId] as const,
}

export const employeeSalaryAssignmentsListQueryOptions = (membershipId: string, companyId?: string) =>
  queryOptions({
    queryKey: employeeSalaryAssignmentKeys.list(membershipId, companyId),
    queryFn: () => listEmployeeSalaryAssignmentsQuery(membershipId, companyId),
  })
