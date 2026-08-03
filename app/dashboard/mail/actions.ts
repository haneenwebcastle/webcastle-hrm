"use server"

import { ApiError, sendAdHocMail, type RecipientScopeInput, type SendAdHocMailResult } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

export type SendAdHocMailActionResult = { success: true; result: SendAdHocMailResult } | { error: string; statusCode?: number }

/** FR-9.8 — see mail.service.ts's sendAdHocMail: returns once queued, not once every recipient's email has actually gone out. */
export async function sendAdHocMailAction(
  data: { scope: RecipientScopeInput; subject: string; bodyHtml: string },
  companyId?: string
): Promise<SendAdHocMailActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const result = await sendAdHocMail(token, data, companyId)
    return { success: true, result }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to send mail",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
