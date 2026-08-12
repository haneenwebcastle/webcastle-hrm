"use server"

import { getPayrollRunHistory, type PayrollRunHistoryEntry } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// Same "Server Action for queries, throws on failure" convention as every
// other feature's actions.ts (see payroll-runs/actions.ts's top-of-file
// comment) — react-query surfaces the throw as `isError`.
export async function listPayrollRunHistoryQuery(params: {
  companyId?: string
  fromYearMonth?: string
  toYearMonth?: string
}): Promise<PayrollRunHistoryEntry[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getPayrollRunHistory(token, params)
}
