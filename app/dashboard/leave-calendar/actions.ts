"use server"

import { getTeamLeaveCalendar, type TeamLeaveCalendarResult } from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import type { TeamLeaveCalendarParams } from "@/lib/queries/leave-calendar"

// --- Queries ---

export async function getTeamLeaveCalendarQuery(
  params: TeamLeaveCalendarParams
): Promise<TeamLeaveCalendarResult> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getTeamLeaveCalendar(token, params)
}
