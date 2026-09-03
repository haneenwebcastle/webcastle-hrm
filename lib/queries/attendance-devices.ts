import { queryOptions } from "@tanstack/react-query"

import {
  listAttendanceDevicesQuery,
  listDeviceEnrollmentsQuery,
  listDeviceSyncRunsQuery,
  listEnrollmentsForMembershipQuery,
  listUnmappedEnrollmentsQuery,
} from "@/app/dashboard/attendance-devices/actions"

export interface DeviceEnrollmentsParams {
  companyId?: string
  search?: string
  activeOnly?: boolean
  page?: number
  limit?: number
}

export interface DeviceSyncRunsParams {
  companyId?: string
  deviceId?: string
  status?: "running" | "completed" | "failed"
  page?: number
  limit?: number
}

export const attendanceDeviceKeys = {
  all: ["attendance-devices"] as const,
  lists: () => [...attendanceDeviceKeys.all, "list"] as const,
  list: (companyId?: string, activeOnly?: boolean) =>
    [...attendanceDeviceKeys.lists(), companyId, activeOnly] as const,
  unmapped: (companyId?: string) => [...attendanceDeviceKeys.all, "unmapped", companyId] as const,
  syncRuns: (params: DeviceSyncRunsParams) => [...attendanceDeviceKeys.all, "sync-runs", params] as const,
  enrollmentList: (params: DeviceEnrollmentsParams) =>
    [...attendanceDeviceKeys.all, "enrollment-list", params] as const,
  enrollments: (membershipId: string, companyId?: string) =>
    [...attendanceDeviceKeys.all, "enrollments", membershipId, companyId] as const,
}

export const attendanceDevicesQueryOptions = (companyId?: string, activeOnly?: boolean) =>
  queryOptions({
    queryKey: attendanceDeviceKeys.list(companyId, activeOnly),
    queryFn: () => listAttendanceDevicesQuery({ companyId, activeOnly }),
  })

/**
 * The unmapped review queue. Given a short staleTime because it's the one list
 * on this page that changes without the user doing anything — a device can
 * deliver an unknown enrollment id at any moment, and a stale "0 to review"
 * badge is exactly the thing that lets a punch sit unmatched past a payroll
 * cutoff.
 */
export const unmappedEnrollmentsQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: attendanceDeviceKeys.unmapped(companyId),
    queryFn: () => listUnmappedEnrollmentsQuery(companyId),
    staleTime: 30 * 1000,
  })

export const deviceSyncRunsQueryOptions = (params: DeviceSyncRunsParams) =>
  queryOptions({
    queryKey: attendanceDeviceKeys.syncRuns(params),
    queryFn: () => listDeviceSyncRunsQuery(params),
  })

export const membershipEnrollmentsQueryOptions = (membershipId: string, companyId?: string) =>
  queryOptions({
    queryKey: attendanceDeviceKeys.enrollments(membershipId, companyId),
    queryFn: () => listEnrollmentsForMembershipQuery(membershipId, companyId),
  })

/**
 * The company-wide mapping list.
 *
 * No short staleTime, unlike the unmapped queue: mappings only change when
 * someone in this UI changes them, so there's nothing arriving in the
 * background to go stale against. Mutations invalidate the key directly.
 */
export const deviceEnrollmentsQueryOptions = (params: DeviceEnrollmentsParams) =>
  queryOptions({
    queryKey: attendanceDeviceKeys.enrollmentList(params),
    queryFn: () => listDeviceEnrollmentsQuery(params),
  })
