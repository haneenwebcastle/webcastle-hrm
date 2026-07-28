"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createRole,
  deleteRole,
  duplicateRole,
  getRoleUsers,
  listRoles,
  updateRole,
  type PaginatedRoles,
  type PaginatedUsers,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// These back `useQuery` (see lib/queries/roles.ts) — a Server Action, not a
// Route Handler, is what lets the client call it directly while the JWT
// stays server-only (getSessionToken() reads the httpOnly cookie here, never
// crosses to the browser). Unlike the mutation actions below, queries throw
// on failure — that's what useQuery expects (it surfaces it as `query.error`),
// whereas the mutation actions' `{ error }` return shape is what the mutation
// UI components already destructure directly.
export async function listRolesQuery(params: {
  search?: string
  page?: number
  limit?: number
}): Promise<PaginatedRoles> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listRoles(token, params)
}

export async function listRoleUsersQuery(id: string, page = 1): Promise<PaginatedUsers> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getRoleUsers(token, id, { page, limit: 20 })
}

// --- Mutations ---

// Server Actions return `{ error }` rather than throwing (see
// app/dashboard/companies/actions.ts for why) — `statusCode` is carried
// along so the UI can special-case a 409 (role still has users assigned) and
// prompt for a reassignment target instead of just showing a toast.
export type RoleActionResult = { success: true } | { error: string; statusCode?: number }

export async function createRoleAction(data: {
  name: string
  description?: string
  permissionKeys: string[]
}): Promise<RoleActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await createRole(token, data)
    revalidatePath("/dashboard/roles")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateRoleAction(
  id: string,
  data: { name?: string; description?: string; permissionKeys?: string[] }
): Promise<RoleActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await updateRole(token, id, data)
    revalidatePath("/dashboard/roles")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function duplicateRoleAction(id: string): Promise<RoleActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await duplicateRole(token, id)
    revalidatePath("/dashboard/roles")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to duplicate role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteRoleAction(
  id: string,
  reassignToRoleId?: string
): Promise<RoleActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteRole(token, id, reassignToRoleId)
    revalidatePath("/dashboard/roles")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
