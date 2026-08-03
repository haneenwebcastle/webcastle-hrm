"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  deleteSettingOverride,
  listModuleSettings,
  testMailConnection,
  writeSetting,
  type ModuleSettingView,
  type SettingScope,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// See roles/actions.ts's top-of-file comment for the Server-Action-as-
// queryFn / throw-on-failure rationale.

export async function listModuleSettingsQuery(params: {
  module: string
  companyId?: string
  departmentId?: string
  employeeId?: string
}): Promise<ModuleSettingView[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listModuleSettings(token, params)
}

// --- Mutations ---

// Same `{ error }` return shape as every other mutation action in this app
// (see companies/actions.ts's top-of-file comment) — a thrown Server Action
// error would swallow the API's real message (e.g. a 422 with the setting's
// own validation error, or a 403 naming the missing "<module>.edit"
// permission).
export type WriteSettingResult = { success: true } | { error: string }

export async function writeSettingAction(
  key: string,
  data: {
    scope: SettingScope
    scopeId?: string
    value: unknown
    isLocked?: boolean
    // Super Admin only — see settings-form.tsx. A non-superadmin's own
    // company is resolved server-side regardless of what's passed here.
    companyId?: string
  }
): Promise<WriteSettingResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await writeSetting(token, key, data)
    // Every settings page reads through moduleSettingsQueryOptions, which
    // is keyed by module — revalidating the whole /dashboard/settings
    // subtree is simpler than threading which module this key belongs to
    // back out here, and this mutation is low-frequency enough that the
    // extra invalidation work doesn't matter.
    revalidatePath("/dashboard/settings")
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Failed to save setting" }
  }
}

/** The Mail tab's "Test connection" button — always exercises the *saved* mail.* settings, never unsaved form edits (there's no draft-config test endpoint; save first). Requires "mail_settings.manage", distinct from the "edit" permission that gates the rest of this form. */
export type TestMailConnectionResult = { success: true } | { error: string }

export async function testMailConnectionAction(companyId?: string): Promise<TestMailConnectionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await testMailConnection(token, companyId)
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Couldn't connect to the SMTP server" }
  }
}

/** The "clear this department's override" action — see settings-form.tsx's department-scope picker (task #69). */
export async function deleteSettingOverrideAction(
  key: string,
  scope: "department" | "employee",
  scopeId: string,
  companyId?: string
): Promise<WriteSettingResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteSettingOverride(token, key, scope, scopeId, companyId)
    revalidatePath("/dashboard/settings")
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Failed to clear override" }
  }
}
