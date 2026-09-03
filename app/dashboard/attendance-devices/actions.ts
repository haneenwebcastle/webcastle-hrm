"use server"

import {
  ApiError,
  createAttendanceDevice,
  createDeviceEnrollment,
  deactivateAttendanceDevice,
  endDeviceEnrollment,
  importEnrollmentMappings,
  importPunchFile,
  listAttendanceDevices,
  listDeviceSyncRuns,
  listEnrollmentsForMembership,
  listDeviceEnrollments,
  listUnmappedEnrollments,
  replayDeviceAttendance,
  rotateAttendanceDeviceToken,
  updateAttendanceDevice,
  type AttendanceDevice,
  type DeviceEnrollment,
  type DeviceInOutStrategy,
  type DeviceProviderKey,
  type DeviceSyncRun,
  type EnrollmentImportResult,
  type PunchImportResult,
  type DeviceEnrollmentListItem,
  type UnmappedEnrollment,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listAttendanceDevicesQuery(params: {
  companyId?: string
  activeOnly?: boolean
}): Promise<AttendanceDevice[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listAttendanceDevices(token, params)
}

export async function listUnmappedEnrollmentsQuery(companyId?: string): Promise<UnmappedEnrollment[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listUnmappedEnrollments(token, companyId)
}

export async function listDeviceEnrollmentsQuery(params: {
  companyId?: string
  search?: string
  activeOnly?: boolean
  page?: number
  limit?: number
}): Promise<{
  items: DeviceEnrollmentListItem[]
  total: number
  page: number
  limit: number
}> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listDeviceEnrollments(token, params)
}

export async function listDeviceSyncRunsQuery(params: {
  companyId?: string
  deviceId?: string
  status?: "running" | "completed" | "failed"
  page?: number
  limit?: number
}): Promise<{ items: DeviceSyncRun[]; total: number; page: number; limit: number }> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listDeviceSyncRuns(token, params)
}

export async function listEnrollmentsForMembershipQuery(
  membershipId: string,
  companyId?: string
): Promise<DeviceEnrollment[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEnrollmentsForMembership(token, membershipId, companyId)
}

// --- Mutations ---

/**
 * The create result carries the plaintext device token. It is returned here and
 * nowhere else — no read endpoint can reproduce it — so the UI must show it once
 * and tell the user to copy it. See apis/.../device-token.ts.
 */
export type CreateDeviceActionResult =
  | { success: true; device: AttendanceDevice; token: string }
  | { error: string; statusCode?: number }
export type DeviceActionResult =
  | { success: true; device: AttendanceDevice }
  | { error: string; statusCode?: number }
export type EnrollmentActionResult =
  | { success: true; enrollment: DeviceEnrollment; requeuedPunches: number }
  | { error: string; statusCode?: number }
export type ImportActionResult =
  | { success: true; result: PunchImportResult }
  | { error: string; statusCode?: number }
export type ReplayActionResult =
  | { success: true; datesProcessed: number; datesSkipped: number }
  | { error: string; statusCode?: number }

const toError = (error: unknown): { error: string; statusCode?: number } => {
  if (error instanceof ApiError) return { error: error.message, statusCode: error.statusCode }
  return { error: error instanceof Error ? error.message : "Something went wrong" }
}

export async function createAttendanceDeviceAction(data: {
  companyId?: string
  name: string
  providerKey: DeviceProviderKey
  serialNumber?: string
  timezone: string
  inOutStrategy?: DeviceInOutStrategy
  debounceSeconds?: number
}): Promise<CreateDeviceActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const result = await createAttendanceDevice(token, data)
    return { success: true, device: result.device, token: result.token }
  } catch (error) {
    return toError(error)
  }
}

export async function updateAttendanceDeviceAction(
  id: string,
  data: {
    companyId?: string
    name?: string
    serialNumber?: string | null
    timezone?: string
    inOutStrategy?: DeviceInOutStrategy
    debounceSeconds?: number
    isActive?: boolean
  }
): Promise<DeviceActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const device = await updateAttendanceDevice(token, id, data)
    return { success: true, device }
  } catch (error) {
    return toError(error)
  }
}

export async function rotateAttendanceDeviceTokenAction(
  id: string,
  companyId?: string
): Promise<CreateDeviceActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const result = await rotateAttendanceDeviceToken(token, id, companyId)
    return { success: true, device: result.device, token: result.token }
  } catch (error) {
    return toError(error)
  }
}

export async function deactivateAttendanceDeviceAction(
  id: string,
  companyId?: string
): Promise<DeviceActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const device = await deactivateAttendanceDevice(token, id, companyId)
    return { success: true, device }
  } catch (error) {
    return toError(error)
  }
}

export async function createDeviceEnrollmentAction(data: {
  companyId?: string
  deviceId?: string | null
  enrollmentId: string
  membershipId: string
  effectiveFrom?: string
  note?: string | null
}): Promise<EnrollmentActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const result = await createDeviceEnrollment(token, data)
    return { success: true, enrollment: result.enrollment, requeuedPunches: result.requeuedPunches }
  } catch (error) {
    return toError(error)
  }
}

export async function endDeviceEnrollmentAction(
  id: string,
  effectiveTo: string,
  companyId?: string
): Promise<EnrollmentActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const enrollment = await endDeviceEnrollment(token, id, effectiveTo, companyId)
    return { success: true, enrollment, requeuedPunches: 0 }
  } catch (error) {
    return toError(error)
  }
}

/**
 * Takes FormData rather than a File so the browser can stream the upload
 * straight through a Server Action — a File can't be passed as a plain
 * serialisable argument, and re-encoding a 25MB punch log as base64 to get it
 * across would be both slower and memory-hostile.
 */
export async function importPunchFileAction(formData: FormData): Promise<ImportActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const file = formData.get("file")
    const deviceId = formData.get("deviceId")
    if (!(file instanceof File)) return { error: "Please choose a punch log file" }
    if (typeof deviceId !== "string" || !deviceId) return { error: "Please choose a device" }
    const companyId = formData.get("companyId")
    const dayFirstDates = formData.get("dayFirstDates") !== "false"
    const companyFilter = formData.get("companyFilter")
    const result = await importPunchFile(
      token,
      {
        deviceId,
        companyId: typeof companyId === "string" && companyId ? companyId : undefined,
        dayFirstDates,
        companyFilter:
          typeof companyFilter === "string" && companyFilter ? companyFilter : undefined,
      },
      file
    )
    return { success: true, result }
  } catch (error) {
    return toError(error)
  }
}

export type EnrollmentImportActionResult =
  | { success: true; result: EnrollmentImportResult }
  | { error: string; statusCode?: number }

/**
 * FormData rather than a File argument, same reason as the punch import: a File
 * isn't a serialisable Server Action parameter.
 *
 * `dryRun` is read from the form and defaults to a PREVIEW when absent — the safe
 * outcome has to be the default for an operation that decides whose payslip a
 * punch lands on.
 */
export async function importEnrollmentMappingsAction(
  formData: FormData
): Promise<EnrollmentImportActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const file = formData.get("file")
    if (!(file instanceof File)) return { error: "Please choose a mapping file" }
    const companyId = formData.get("companyId")
    const deviceId = formData.get("deviceId")
    const result = await importEnrollmentMappings(
      token,
      {
        companyId: typeof companyId === "string" && companyId ? companyId : undefined,
        deviceId: typeof deviceId === "string" && deviceId ? deviceId : null,
        dryRun: formData.get("dryRun") !== "false",
      },
      file
    )
    return { success: true, result }
  } catch (error) {
    return toError(error)
  }
}

export async function replayDeviceAttendanceAction(data: {
  companyId?: string
  membershipId: string
  from: string
  to: string
}): Promise<ReplayActionResult> {
  try {
    const token = await getSessionToken()
    if (!token) return { error: "Not signed in" }
    const result = await replayDeviceAttendance(token, data)
    return { success: true, ...result }
  } catch (error) {
    return toError(error)
  }
}
