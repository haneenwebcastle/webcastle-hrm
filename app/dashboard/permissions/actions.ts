"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createPermission,
  deletePermission,
  listModules,
  listPermissionsGrouped,
  updatePermission,
  type GroupedPermissions,
  type ModuleDefinition,
  type PermissionAction,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// See app/dashboard/roles/actions.ts's top-of-file comment for why these are
// Server Actions (not Route Handlers) and why they throw instead of
// returning `{ error }`. `listPermissionsGroupedQuery` in particular is also
// consumed by the Roles feature's permission picker (lib/queries/roles.ts
// doesn't duplicate it) and the Users feature's direct-permissions picker —
// permissions is the one place this data is fetched from.

export async function listPermissionsGroupedQuery(): Promise<GroupedPermissions[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listPermissionsGrouped(token)
}

export async function listModulesQuery(): Promise<ModuleDefinition[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listModules(token)
}

// --- Mutations ---

export type PermissionActionResult = { success: true } | { error: string }

export async function createPermissionAction(data: {
  module: string
  action: PermissionAction
  label: string
  description?: string
}): Promise<PermissionActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await createPermission(token, data)
    revalidatePath("/dashboard/permissions")
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Failed to create permission" }
  }
}

export async function updatePermissionAction(
  id: string,
  data: { label?: string; description?: string }
): Promise<PermissionActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await updatePermission(token, id, data)
    revalidatePath("/dashboard/permissions")
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Failed to update permission" }
  }
}

export async function deletePermissionAction(id: string): Promise<PermissionActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deletePermission(token, id)
    revalidatePath("/dashboard/permissions")
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Failed to delete permission" }
  }
}
