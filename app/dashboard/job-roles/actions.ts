"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createJobRole,
  deleteJobRole,
  getJobRoleOptions,
  listJobRoles,
  updateJobRole,
  type JobRole,
  type PaginatedJobRoles,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listJobRolesQuery(params: {
  search?: string
  isActive?: boolean
  jobPositionId?: string
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedJobRoles> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listJobRoles(token, params)
}

export async function getJobRoleOptionsQuery(companyId?: string, jobPositionId?: string): Promise<JobRole[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getJobRoleOptions(token, companyId, jobPositionId)
}

// --- Mutations ---

export type JobRoleActionResult = { success: true; jobRole: JobRole } | { error: string; statusCode?: number }
export type DeleteJobRoleActionResult = { success: true } | { error: string; statusCode?: number }

export async function createJobRoleAction(
  data: { name: string; jobPositionId: string; description?: string },
  companyId?: string
): Promise<JobRoleActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const jobRole = await createJobRole(token, data, companyId)
    revalidatePath("/dashboard/job-roles")
    return { success: true, jobRole }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create job role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateJobRoleAction(
  id: string,
  data: { name?: string; jobPositionId?: string; description?: string; isActive?: boolean }
): Promise<JobRoleActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const jobRole = await updateJobRole(token, id, data)
    revalidatePath("/dashboard/job-roles")
    return { success: true, jobRole }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update job role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteJobRoleAction(
  id: string,
  reassignEmployeesTo?: string
): Promise<DeleteJobRoleActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteJobRole(token, id, reassignEmployeesTo)
    revalidatePath("/dashboard/job-roles")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete job role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
