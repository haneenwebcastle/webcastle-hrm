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

// Temporary hand-test entry point — see submit-test-approval-dialog.tsx's
// header comment. No real feature module (Leave, Attendance Regularization)
// exists yet to call submitApprovalRequest itself, so this is the only way
// to generate a real row without curl/Postman until one does.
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
