import { queryOptions } from "@tanstack/react-query"

import {
  getEmployeeScheduleQuery,
  listShiftAssignmentsQuery,
  listWorkTypeAssignmentsQuery,
} from "@/app/dashboard/employees/actions"

/**
 * Phase 4 (task #166/#167) — shift/work-type assignment history + the
 * derived schedule for one CompanyMembership. All membership-scoped, same as
 * lib/queries/company-memberships.ts's membershipKeys, so they live under
 * their own top-level key rather than nested inside it (a schedule refetch
 * shouldn't invalidate the whole employee list, and vice versa).
 */
export const shiftScheduleKeys = {
  all: ["shift-schedule"] as const,
  assignments: (membershipId: string) => [...shiftScheduleKeys.all, "assignments", membershipId] as const,
  workTypeAssignments: (membershipId: string) =>
    [...shiftScheduleKeys.all, "work-type-assignments", membershipId] as const,
  schedule: (membershipId: string, from: string, to: string) =>
    [...shiftScheduleKeys.all, "schedule", membershipId, from, to] as const,
}

export const shiftAssignmentsQueryOptions = (membershipId: string, companyId?: string) =>
  queryOptions({
    queryKey: shiftScheduleKeys.assignments(membershipId),
    queryFn: () => listShiftAssignmentsQuery(membershipId, companyId),
  })

export const workTypeAssignmentsQueryOptions = (membershipId: string, companyId?: string) =>
  queryOptions({
    queryKey: shiftScheduleKeys.workTypeAssignments(membershipId),
    queryFn: () => listWorkTypeAssignmentsQuery(membershipId, companyId),
  })

export const employeeScheduleQueryOptions = (membershipId: string, from: string, to: string, companyId?: string) =>
  queryOptions({
    queryKey: shiftScheduleKeys.schedule(membershipId, from, to),
    queryFn: () => getEmployeeScheduleQuery(membershipId, from, to, companyId),
  })
