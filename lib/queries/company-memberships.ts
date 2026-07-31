import { queryOptions } from "@tanstack/react-query"

import {
  getCompanyMembershipQuery,
  getOrgChartQuery,
  listCompanyMembershipsQuery,
} from "@/app/dashboard/employees/actions"

// The real "employee directory" query params — one row per
// (employee, company) pair. Mirrors apis/src/modules/company-membership/
// company-membership.schema.ts's listMembershipsQuerySchema.
export interface CompanyMembershipsListParams {
  search?: string
  // Which company's memberships to list. For a non-Super-Admin this is
  // always forced server-side to their own company regardless of what's
  // sent — see company-membership.service.ts's resolveTargetCompanyId.
  companyId?: string
  // Passed with no companyId, only meaningful for a Super Admin — the
  // cross-company "all of this one employee's memberships" lookup used by
  // employee-company-sheet.tsx. Passed alongside companyId it's just an
  // additional filter on that one company's list.
  employeeId?: string
  roleId?: string
  // Employee directory filters (task #67) — combinable with search/roleId/
  // lifecycleStatus above. See employees-table.tsx's filter dropdowns.
  departmentId?: string
  jobPositionId?: string
  jobRoleId?: string
  reportingManagerId?: string
  lifecycleStatus?: "active" | "inactive" | "offboarded"
  page?: number
  limit?: number
}

/**
 * Single source of truth for this feature's query keys — every `useQuery`
 * and every `invalidateQueries({ queryKey })` call goes through this, so a
 * mutation invalidating `membershipKeys.all` reliably catches every
 * list/detail variant currently cached, no matter what params they were
 * fetched with.
 */
export const membershipKeys = {
  all: ["company-memberships"] as const,
  lists: () => [...membershipKeys.all, "list"] as const,
  list: (params: CompanyMembershipsListParams) => [...membershipKeys.lists(), params] as const,
  details: () => [...membershipKeys.all, "detail"] as const,
  detail: (id: string) => [...membershipKeys.details(), id] as const,
  orgChart: (companyId?: string, lifecycleStatus?: string) =>
    [...membershipKeys.all, "org-chart", companyId, lifecycleStatus] as const,
}

export const membershipsListQueryOptions = (params: CompanyMembershipsListParams) =>
  queryOptions({
    queryKey: membershipKeys.list(params),
    queryFn: () => listCompanyMembershipsQuery(params),
  })

export const membershipQueryOptions = (id: string, companyId?: string) =>
  queryOptions({
    queryKey: membershipKeys.detail(id),
    queryFn: () => getCompanyMembershipQuery(id, companyId),
  })

export const orgChartQueryOptions = (
  companyId?: string,
  lifecycleStatus?: "active" | "inactive" | "offboarded"
) =>
  queryOptions({
    queryKey: membershipKeys.orgChart(companyId, lifecycleStatus),
    queryFn: () => getOrgChartQuery(companyId, lifecycleStatus),
  })
