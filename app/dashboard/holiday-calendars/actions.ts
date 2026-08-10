"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createHoliday,
  createHolidayCalendar,
  deleteHoliday,
  deleteHolidayCalendar,
  getHolidayCalendar,
  getHolidayCalendarOptions,
  listHolidayCalendars,
  listHolidays,
  updateHoliday,
  updateHolidayCalendar,
  type Holiday,
  type HolidayCalendar,
  type PaginatedHolidayCalendars,
  type PaginatedHolidays,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import type { HolidayCalendarsListParams } from "@/lib/queries/holiday-calendars"
import type { HolidaysListParams } from "@/lib/queries/holidays"

// --- Holiday Calendar queries ---

export async function listHolidayCalendarsQuery(
  params: HolidayCalendarsListParams
): Promise<PaginatedHolidayCalendars> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listHolidayCalendars(token, params)
}

export async function getHolidayCalendarOptionsQuery(
  companyId?: string
): Promise<{ id: string; name: string; isDefault: boolean }[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getHolidayCalendarOptions(token, companyId)
}

export async function getHolidayCalendarQuery(id: string): Promise<HolidayCalendar> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getHolidayCalendar(token, id)
}

// --- Holiday Calendar mutations ---

export type HolidayCalendarActionResult =
  | { success: true; holidayCalendar: HolidayCalendar }
  | { error: string; statusCode?: number }

export async function createHolidayCalendarAction(
  data: { name: string; description?: string; isDefault?: boolean },
  companyId?: string
): Promise<HolidayCalendarActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const holidayCalendar = await createHolidayCalendar(token, data, companyId)
    revalidatePath("/dashboard/holiday-calendars")
    return { success: true, holidayCalendar }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create holiday calendar",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateHolidayCalendarAction(
  id: string,
  data: { name?: string; description?: string | null; isDefault?: boolean; isActive?: boolean }
): Promise<HolidayCalendarActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const holidayCalendar = await updateHolidayCalendar(token, id, data)
    revalidatePath("/dashboard/holiday-calendars")
    return { success: true, holidayCalendar }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update holiday calendar",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteHolidayCalendarAction(
  id: string
): Promise<{ success: true } | { error: string; statusCode?: number }> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    await deleteHolidayCalendar(token, id)
    revalidatePath("/dashboard/holiday-calendars")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete holiday calendar",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

// --- Holiday (dated entry) queries ---

export async function listHolidaysQuery(params: HolidaysListParams): Promise<PaginatedHolidays> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listHolidays(token, params)
}

// --- Holiday (dated entry) mutations ---

export type HolidayActionResult = { success: true; holiday: Holiday } | { error: string; statusCode?: number }

export async function createHolidayAction(
  data: { holidayCalendarId: string; name: string; date: string; isOptional?: boolean },
  companyId?: string
): Promise<HolidayActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const holiday = await createHoliday(token, data, companyId)
    revalidatePath(`/dashboard/holiday-calendars/${data.holidayCalendarId}/holidays`)
    return { success: true, holiday }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create holiday",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateHolidayAction(
  id: string,
  holidayCalendarId: string,
  data: { name?: string; date?: string; isOptional?: boolean; isActive?: boolean }
): Promise<HolidayActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const holiday = await updateHoliday(token, id, data)
    revalidatePath(`/dashboard/holiday-calendars/${holidayCalendarId}/holidays`)
    return { success: true, holiday }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update holiday",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteHolidayAction(
  id: string,
  holidayCalendarId: string
): Promise<{ success: true } | { error: string; statusCode?: number }> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    await deleteHoliday(token, id)
    revalidatePath(`/dashboard/holiday-calendars/${holidayCalendarId}/holidays`)
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete holiday",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
