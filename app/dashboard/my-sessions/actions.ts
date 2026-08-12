"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  listMySessions,
  revokeAllOtherSessions,
  revokeSession,
  type SessionSummary,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listMySessionsQuery(): Promise<SessionSummary[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listMySessions(token)
}

// --- Mutations ---

export type RevokeSessionActionResult = { success: true } | { error: string; statusCode?: number }

export async function revokeSessionAction(id: string): Promise<RevokeSessionActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await revokeSession(token, id)
    revalidatePath("/dashboard/my-sessions")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to log out that session",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export type RevokeAllOtherSessionsActionResult =
  | { success: true; revokedCount: number }
  | { error: string; statusCode?: number }

export async function revokeAllOtherSessionsAction(): Promise<RevokeAllOtherSessionsActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const result = await revokeAllOtherSessions(token)
    revalidatePath("/dashboard/my-sessions")
    return { success: true, revokedCount: result.revokedCount }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to log out other devices",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
