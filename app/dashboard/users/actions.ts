"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  assignUserCompany,
  assignUserRole,
  createUser,
  deleteUser,
  getUserEffectivePermissions,
  listUsers,
  setUserDirectPermissions,
  updateUser,
  type DirectPermissionEntry,
  type EffectivePermissions,
  type PaginatedUsers,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// See app/dashboard/roles/actions.ts's top-of-file comment for the
// Server-Action-as-queryFn / throw-on-failure rationale.

export async function listUsersQuery(params: {
  search?: string
  roleId?: string
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedUsers> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listUsers(token, params)
}

export async function getUserEffectivePermissionsQuery(id: string): Promise<EffectivePermissions> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getUserEffectivePermissions(token, id)
}

// --- Mutations ---

// Same `{error, statusCode}` shape as app/dashboard/roles/actions.ts — the
// self-demotion / last-Super-Admin protections in
// apis/src/modules/user/user.service.ts return 403s whose message is
// already user-facing, so the UI just needs to toast `error` as-is.
export type UserActionResult = { success: true } | { error: string; statusCode?: number }

export async function createUserAction(data: {
  email: string
  password: string
  name: string
  roleId?: string | null
  companyId?: string | null
}): Promise<UserActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await createUser(token, data)
    revalidatePath("/dashboard/users")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create user",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateUserAction(
  id: string,
  data: { name?: string }
): Promise<UserActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await updateUser(token, id, data)
    revalidatePath("/dashboard/users")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update user",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function assignUserRoleAction(
  id: string,
  roleId: string | null
): Promise<UserActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await assignUserRole(token, id, roleId)
    revalidatePath("/dashboard/users")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to assign role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function assignUserCompanyAction(
  id: string,
  companyId: string | null
): Promise<UserActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await assignUserCompany(token, id, companyId)
    revalidatePath("/dashboard/users")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to assign company",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function setUserDirectPermissionsAction(
  id: string,
  directPermissions: DirectPermissionEntry[]
): Promise<UserActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await setUserDirectPermissions(token, id, directPermissions)
    revalidatePath("/dashboard/users")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update direct permissions",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteUserAction(id: string): Promise<UserActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteUser(token, id)
    revalidatePath("/dashboard/users")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete user",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
