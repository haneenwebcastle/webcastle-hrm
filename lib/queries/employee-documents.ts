import { queryOptions } from "@tanstack/react-query"

import { listEmployeeDocumentsQuery } from "@/app/dashboard/employees/actions"

export const employeeDocumentKeys = {
  all: ["employee-documents"] as const,
  lists: () => [...employeeDocumentKeys.all, "list"] as const,
  list: (employeeId: string, companyId?: string) =>
    [...employeeDocumentKeys.lists(), employeeId, companyId] as const,
}

export const employeeDocumentsListQueryOptions = (employeeId: string, companyId?: string) =>
  queryOptions({
    queryKey: employeeDocumentKeys.list(employeeId, companyId),
    queryFn: () => listEmployeeDocumentsQuery(employeeId, companyId),
  })
