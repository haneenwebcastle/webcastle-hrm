"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  cancelLeaveApplication,
  decideLeaveApplication,
  getLeaveBalances,
  listLeaveApplications,
  submitLeaveApplication,
  type LeaveApplication,
  type LeaveBalance,
  type LeaveDayPortion,
  type PaginatedLeaveApplications,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import type { LeaveApplicationsListParams } from "@/lib/queries/leave-applications"
import type { LeaveBalancesParams } from "@/lib/queries/leave-ledger"

// --- Queries ---

export async function listLeaveApplicationsQuery(
  params: LeaveApplicationsListParams
): Promise<PaginatedLeaveApplications> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listLeaveApplications(token, params)
}

export async function getLeaveBalancesQuery(params: LeaveBalancesParams): Promise<LeaveBalance[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getLeaveBalances(token, params)
}

// --- Mutations ---

export type LeaveApplicationActionResult =
  | { success: true; leaveApplication: LeaveApplication }
  | { error: string; statusCode?: number }

export async function submitLeaveApplicationAction(
  data: {
    leaveTypeId: string
    startDate: string
    endDate: string
    dayPortion?: LeaveDayPortion
    reason: string
    approverEmployeeId?: string
  },
  companyId?: string
): Promise<LeaveApplicationActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const leaveApplication = await submitLeaveApplication(token, data, companyId)
    revalidatePath("/dashboard/leave-applications")
    return { success: true, leaveApplication }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to submit leave application",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

// Also used by the Approvals inbox's "LeaveApplication" branch — see
// approvals-inbox.tsx's DecideApprovalDialog, same precedent as
// decideRegularizationRequestAction in dashboard/attendance/actions.ts.
export async function decideLeaveApplicationAction(
  id: string,
  data: { decision: "approved" | "rejected"; note?: string; overrideMonthlyCap?: boolean }
): Promise<LeaveApplicationActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const leaveApplication = await decideLeaveApplication(token, id, data)
    revalidatePath("/dashboard/leave-applications")
    revalidatePath("/dashboard/approvals")
    return { success: true, leaveApplication }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to decide leave application",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function cancelLeaveApplicationAction(id: string): Promise<LeaveApplicationActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const leaveApplication = await cancelLeaveApplication(token, id)
    revalidatePath("/dashboard/leave-applications")
    return { success: true, leaveApplication }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to cancel leave application",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
