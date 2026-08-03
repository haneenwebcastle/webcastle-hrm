"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  listEmployeeOfMonth,
  publishEmployeeOfMonth,
  type EmployeeOfMonthEntry,
  type PaginatedEmployeeOfMonth,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

export async function listEmployeeOfMonthQuery(params: {
  companyId?: string
  page?: number
  limit?: number
}): Promise<PaginatedEmployeeOfMonth> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmployeeOfMonth(token, params)
}

export type PublishEmployeeOfMonthResult =
  | { success: true; entry: EmployeeOfMonthEntry }
  | { error: string; statusCode?: number }

export async function publishEmployeeOfMonthAction(
  data: { employeeId: string; month: number; year: number; citation: string },
  companyId?: string
): Promise<PublishEmployeeOfMonthResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const entry = await publishEmployeeOfMonth(token, data, companyId)
    revalidatePath("/dashboard/employee-of-month")
    return { success: true, entry }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to publish Employee of the Month",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
