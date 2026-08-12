"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  createSalaryComponent,
  deleteSalaryComponent,
  getSalaryComponentOptions,
  listSalaryComponents,
  updateSalaryComponent,
  type PaginatedSalaryComponents,
  type SalaryComponent,
  type SalaryComponentCalculationType,
  type SalaryComponentOption,
  type SalaryComponentPercentageOf,
  type SalaryComponentType,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// Same "Server Action for queries, throws on failure" convention as every
// other feature's actions.ts (departments/work-types/roles) — useQuery
// expects a throw, the mutation actions below return `{ error }` instead
// because that's what the mutation UI components already destructure
// directly.

export async function listSalaryComponentsQuery(params: {
  search?: string
  companyId?: string
  type?: SalaryComponentType
  page?: number
  limit?: number
}): Promise<PaginatedSalaryComponents> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listSalaryComponents(token, params)
}

export async function getSalaryComponentOptionsQuery(companyId?: string): Promise<SalaryComponentOption[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getSalaryComponentOptions(token, companyId)
}

// --- Mutations ---

export type SalaryComponentActionResult =
  | { success: true; salaryComponent: SalaryComponent }
  | { error: string; statusCode?: number }
export type DeleteSalaryComponentActionResult = { success: true } | { error: string; statusCode?: number }

export async function createSalaryComponentAction(
  data: {
    name: string
    code: string
    type: SalaryComponentType
    calculationType: SalaryComponentCalculationType
    percentageOf?: SalaryComponentPercentageOf
    taxable: boolean
  },
  companyId?: string
): Promise<SalaryComponentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  if (!companyId) return { error: "No company selected" }

  try {
    const salaryComponent = await createSalaryComponent(token, { ...data, companyId })
    revalidatePath("/dashboard/salary-components")
    return { success: true, salaryComponent }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create salary component",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateSalaryComponentAction(
  id: string,
  data: {
    name?: string
    code?: string
    type?: SalaryComponentType
    calculationType?: SalaryComponentCalculationType
    percentageOf?: SalaryComponentPercentageOf
    taxable?: boolean
  },
  companyId?: string
): Promise<SalaryComponentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const salaryComponent = await updateSalaryComponent(token, id, data, companyId)
    revalidatePath("/dashboard/salary-components")
    return { success: true, salaryComponent }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update salary component",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteSalaryComponentAction(
  id: string,
  companyId?: string
): Promise<DeleteSalaryComponentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteSalaryComponent(token, id, companyId)
    revalidatePath("/dashboard/salary-components")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete salary component",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
