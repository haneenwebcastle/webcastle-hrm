"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createRole,
  deleteRole,
  duplicateRole,
  listCompanyMemberships,
  listRoles,
  updateRole,
  type PaginatedRoles,
  type PaginatedCompanyMemberships,
  type RoleDataScope,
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
  companyId?: string
}): Promise<PaginatedRoles> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listRoles(token, params)
}

// "Who holds this role" is now a CompanyMembership query, not an Employee
// one (see lib/api.ts's CompanyMembershipWithEmployee) — roleId alone isn't
// enough to scope it: a non-Super-Admin is always forced onto their own
// company server-side regardless of what's passed, and a Super Admin must
// pass one explicitly (same "companyId required" rule as every other
// membership-scoped query — see employees/actions.ts). `companyId` here is
// the currently-selected company from the sidebar switcher (undefined for a
// non-superadmin, harmless — the backend ignores it and uses their own).
export async function listRoleEmployeesQuery(
  id: string,
  page = 1,
  companyId?: string
): Promise<PaginatedCompanyMemberships> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listCompanyMemberships(token, { roleId: id, companyId, page, limit: 20 })
}

// --- Mutations ---

// Server Actions return `{ error }` rather than throwing (see
// app/dashboard/companies/actions.ts for why) — `statusCode` is carried
// along so the UI can special-case a 409 (role still has employees assigned)
// and prompt for a reassignment target instead of just showing a toast.
export type RoleActionResult = { success: true } | { error: string; statusCode?: number }

export async function createRoleAction(
  data: {
    name: string
    description?: string
    permissionKeys: string[]
    isDefaultForNewMemberships?: boolean
    dataScope?: RoleDataScope
  },
  companyId?: string
): Promise<RoleActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await createRole(token, data, companyId)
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
  data: {
    name?: string
    description?: string
    permissionKeys?: string[]
    isDefaultForNewMemberships?: boolean
    dataScope?: RoleDataScope
  }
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
