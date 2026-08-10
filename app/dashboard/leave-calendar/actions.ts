"use server"

import { getTeamLeaveCalendar, type TeamLeaveCalendarEntry } from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import type { TeamLeaveCalendarParams } from "@/lib/queries/leave-calendar"

// --- Queries ---

export async function getTeamLeaveCalendarQuery(
  params: TeamLeaveCalendarParams
): Promise<TeamLeaveCalendarEntry[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getTeamLeaveCalendar(token, params)
}
