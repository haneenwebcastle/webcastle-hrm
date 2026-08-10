"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  listLeaveTransactions,
  postLeaveAdjustment,
  type LeaveAdjustmentResult,
  type LeaveAdjustmentTransactionType,
  type PaginatedLeaveTransactions,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"
import type { LeaveTransactionsListParams } from "@/lib/queries/leave-ledger"

// --- Queries ---

export async function listLeaveTransactionsQuery(
  params: LeaveTransactionsListParams
): Promise<PaginatedLeaveTransactions> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listLeaveTransactions(token, params)
}

// --- Mutations ---

export type LeaveAdjustmentActionResult =
  | { success: true; adjustment: LeaveAdjustmentResult }
  | { error: string; statusCode?: number }

// Manual ledger post — gated server-side on "leave.adjust" (see
// leave-ledger.routes.ts), deliberately its own permission rather than
// piggybacking on "leave.create"/"leave.approve" since this bypasses the
// normal apply/approve flow entirely (opening balances, corrections).
export async function postLeaveAdjustmentAction(
  data: {
    membershipId: string
    leaveTypeId: string
    transactionType: LeaveAdjustmentTransactionType
    amount: number
    leaveYear?: number
    note?: string
  },
  companyId?: string
): Promise<LeaveAdjustmentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const adjustment = await postLeaveAdjustment(token, data, companyId)
    // Balances shown on the self-service Leave Applications page (and its
    // Approvals-inbox-adjacent balance cards) read from the same ledger, so
    // a manual post here needs to invalidate that route too or an admin
    // crediting someone's balance wouldn't show up until an unrelated
    // navigation happened to revalidate it.
    revalidatePath("/dashboard/leave-ledger")
    revalidatePath("/dashboard/leave-applications")
    return { success: true, adjustment }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to post leave adjustment",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
