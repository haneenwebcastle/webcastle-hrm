"use server"

import {
  getLeaveBalanceSummaryReport,
  getLeaveUsageSummaryReport,
  type LeaveBalanceSummaryRow,
  type LeaveUsageSummaryRow,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import type { LeaveBalanceSummaryParams, LeaveUsageSummaryParams } from "@/lib/queries/leave-reports"

// --- Queries ---

export async function getLeaveBalanceSummaryQuery(
  params: LeaveBalanceSummaryParams
): Promise<LeaveBalanceSummaryRow[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getLeaveBalanceSummaryReport(token, params)
}

export async function getLeaveUsageSummaryQuery(
  params: LeaveUsageSummaryParams
): Promise<LeaveUsageSummaryRow[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getLeaveUsageSummaryReport(token, params)
}
