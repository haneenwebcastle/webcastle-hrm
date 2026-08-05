"use server"

import {
  ApiError,
  cancelApprovalRequest,
  decideApprovalRequest,
  listMyApprovalRequests,
  listPendingApprovalsForMe,
  submitApprovalRequest,
  type ApprovalRequestEntry,
  type ApprovalStatus,
  type PaginatedApprovalRequests,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listPendingApprovalsForMeQuery(
  params: { status?: ApprovalStatus; page?: number; limit?: number },
  companyId?: string
): Promise<PaginatedApprovalRequests> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listPendingApprovalsForMe(token, params, companyId)
}

export async function listMyApprovalRequestsQuery(
  params: { status?: ApprovalStatus; page?: number; limit?: number },
  companyId?: string
): Promise<PaginatedApprovalRequests> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listMyApprovalRequests(token, params, companyId)
}

// --- Mutations ---

export type ApprovalActionResult =
  | { success: true; request: ApprovalRequestEntry }
  | { error: string; statusCode?: number }

export async function decideApprovalRequestAction(
  id: string,
  data: { decision: "approved" | "rejected"; note?: string }
): Promise<ApprovalActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const request = await decideApprovalRequest(token, id, data)
    return { success: true, request }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to decide approval request",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

// No admin UI currently calls this directly (the hand-test dialog that once
// exercised it was removed once Phase 3 was verified) — kept as the generic
// "submit for approval" server action for whichever future feature module
// (Leave, Attendance Regularization) is first to build its own compose UI
// on top of the approval primitive, rather than each one reinventing this.
export async function submitApprovalRequestAction(
  data: { entityType: string; entityId: string; approverEmployeeId: string; reason: string },
  companyId?: string
): Promise<ApprovalActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const request = await submitApprovalRequest(token, data, companyId)
    return { success: true, request }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to submit approval request",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function cancelApprovalRequestAction(id: string): Promise<ApprovalActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const request = await cancelApprovalRequest(token, id)
    return { success: true, request }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to cancel approval request",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
