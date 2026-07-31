"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createJobPosition,
  deleteJobPosition,
  getJobPositionOptions,
  listJobPositions,
  updateJobPosition,
  type JobPosition,
  type PaginatedJobPositions,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listJobPositionsQuery(params: {
  search?: string
  isActive?: boolean
  departmentId?: string
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedJobPositions> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listJobPositions(token, params)
}

export async function getJobPositionOptionsQuery(
  companyId?: string,
  departmentId?: string
): Promise<JobPosition[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getJobPositionOptions(token, companyId, departmentId)
}

// --- Mutations ---

export type JobPositionActionResult =
  | { success: true; jobPosition: JobPosition }
  | { error: string; statusCode?: number }
export type DeleteJobPositionActionResult = { success: true } | { error: string; statusCode?: number }

export async function createJobPositionAction(
  data: { name: string; departmentId: string; description?: string },
  companyId?: string
): Promise<JobPositionActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const jobPosition = await createJobPosition(token, data, companyId)
    revalidatePath("/dashboard/job-positions")
    return { success: true, jobPosition }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create job position",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateJobPositionAction(
  id: string,
  data: { name?: string; departmentId?: string; description?: string; isActive?: boolean }
): Promise<JobPositionActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const jobPosition = await updateJobPosition(token, id, data)
    revalidatePath("/dashboard/job-positions")
    return { success: true, jobPosition }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update job position",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteJobPositionAction(
  id: string,
  reassignEmployeesTo?: string
): Promise<DeleteJobPositionActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteJobPosition(token, id, reassignEmployeesTo)
    revalidatePath("/dashboard/job-positions")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete job position",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
