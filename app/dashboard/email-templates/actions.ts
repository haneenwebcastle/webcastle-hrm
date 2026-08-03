"use server"

import {
  listEmailTemplates,
  previewEmailTemplate,
  testSendEmailTemplate,
  updateEmailTemplate,
  type EmailTemplate,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

export async function listEmailTemplatesQuery(companyId?: string): Promise<EmailTemplate[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmailTemplates(token, companyId)
}

export type UpdateEmailTemplateResult =
  | { template: EmailTemplate & { unknownPlaceholders: string[] } }
  | { error: string }

export async function updateEmailTemplateAction(
  type: string,
  data: { subject: string; bodyHtml: string },
  companyId?: string
): Promise<UpdateEmailTemplateResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const template = await updateEmailTemplate(token, type, data, companyId)
    return { template }
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to save template" }
  }
}

export async function previewEmailTemplateAction(
  type: string,
  companyId?: string
): Promise<{ subject: string; bodyHtml: string } | { error: string }> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    return await previewEmailTemplate(token, type, companyId)
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to render preview" }
  }
}

export async function testSendEmailTemplateAction(
  type: string,
  to: string,
  companyId?: string,
  // Optional currently-typed subject/body — when given, the test sends
  // *this* instead of the saved override, so testing no longer requires a
  // Save first. See apis/src/modules/email-template/email-template.service.ts's
  // testSendEmailTemplate.
  draft?: { subject: string; bodyHtml: string }
): Promise<{ status: "sent" | "failed"; error: string | null } | { error: string }> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    return await testSendEmailTemplate(token, type, to, companyId, draft)
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Failed to send test email" }
  }
}
