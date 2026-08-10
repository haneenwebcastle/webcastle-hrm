"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createDepartment,
  deleteDepartment,
  getDepartmentOptions,
  getDepartmentTree,
  listDepartments,
  updateDepartment,
  type Department,
  type DepartmentOption,
  type DepartmentTreeNode,
  type PaginatedDepartments,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// Same "Server Action for queries, throws on failure" convention as every
// other feature's actions.ts (roles/employees/companies) — see roles/
// actions.ts's header comment for why: useQuery expects a throw, the
// mutation actions below return `{ error }` instead because that's what the
// mutation UI components already destructure directly.

export async function listDepartmentsQuery(params: {
  search?: string
  isActive?: boolean
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedDepartments> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listDepartments(token, params)
}

export async function getDepartmentTreeQuery(companyId?: string): Promise<DepartmentTreeNode[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getDepartmentTree(token, companyId)
}

export async function getDepartmentOptionsQuery(companyId?: string): Promise<DepartmentOption[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getDepartmentOptions(token, companyId)
}

// --- Mutations ---

export type DepartmentActionResult = { success: true; department: Department } | { error: string; statusCode?: number }
export type DeleteDepartmentActionResult = { success: true } | { error: string; statusCode?: number }

export async function createDepartmentAction(
  data: {
    name: string
    code?: string
    description?: string
    parentId?: string | null
    headEmployeeId?: string | null
    holidayCalendarId?: string | null
  },
  companyId?: string
): Promise<DepartmentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const department = await createDepartment(token, data, companyId)
    revalidatePath("/dashboard/departments")
    return { success: true, department }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create department",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateDepartmentAction(
  id: string,
  data: {
    name?: string
    code?: string
    description?: string
    parentId?: string | null
    headEmployeeId?: string | null
    holidayCalendarId?: string | null
    isActive?: boolean
  }
): Promise<DepartmentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const department = await updateDepartment(token, id, data)
    revalidatePath("/dashboard/departments")
    return { success: true, department }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update department",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteDepartmentAction(
  id: string,
  reassignEmployeesTo?: string
): Promise<DeleteDepartmentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteDepartment(token, id, reassignEmployeesTo)
    revalidatePath("/dashboard/departments")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete department",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
