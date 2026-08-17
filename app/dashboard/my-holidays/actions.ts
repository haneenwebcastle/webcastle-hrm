"use server"

import { getMyHolidays, type Holiday } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// Self-scoped only — deliberately NOT a thin wrapper over the
// holiday-calendars module's actions.ts (which needs a companyId/calendarId
// picker for admins managing OTHER people's calendars). This page always
// resolves the caller's own calendar server-side; see holiday.service.ts's
// getMyHolidays and lib/api.ts's getMyHolidays for the same reasoning.
export async function getMyHolidaysQuery(year?: number, companyId?: string): Promise<Holiday[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getMyHolidays(token, year, companyId)
}
