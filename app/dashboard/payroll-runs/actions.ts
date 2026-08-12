"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  approvePayrollRun,
  calculatePayrollRun,
  createPayrollRun,
  createPayrollAdjustment,
  deletePayrollAdjustment,
  deletePayrollRun,
  getPayrollRun,
  listPayrollAdjustments,
  listPayrollRuns,
  listPayslips,
  releasePayrollRun,
  revertPayrollRun,
  updatePayrollAdjustment,
  type PaginatedPayrollAdjustments,
  type PaginatedPayrollRuns,
  type PayrollAdjustment,
  type PayrollAdjustmentType,
  type PayrollRun,
  type PayrollRunStatus,
  type PayslipListEntry,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// Same "Server Action for queries, throws on failure" convention as every
// other feature's actions.ts (see salary-structures/actions.ts).

export async function listPayrollRunsQuery(params: {
  companyId?: string
  status?: PayrollRunStatus
  yearMonth?: string
  page?: number
  limit?: number
}): Promise<PaginatedPayrollRuns> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listPayrollRuns(token, params)
}

export async function getPayrollRunQuery(id: string, companyId?: string): Promise<PayrollRun> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getPayrollRun(token, id, companyId)
}

/** 409 if the run isn't "released" — only call this once the caller knows that's true. */
export async function listPayslipsQuery(runId: string, companyId?: string): Promise<PayslipListEntry[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listPayslips(token, runId, companyId)
}

export async function listPayrollAdjustmentsQuery(params: {
  companyId?: string
  membershipId?: string
  yearMonth?: string
  page?: number
  limit?: number
}): Promise<PaginatedPayrollAdjustments> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listPayrollAdjustments(token, params)
}

// --- Mutations ---
// Server Actions return `{ error }` rather than throwing (see
// companies/actions.ts's top-of-file comment) so the UI can show the API's
// actual message (e.g. the 409 duplicate-period or frozen-period text) in a
// toast instead of a generic Next.js error boundary.

export type PayrollRunActionResult = { success: true; payrollRun: PayrollRun } | { error: string; statusCode?: number }
export type DeletePayrollRunActionResult = { success: true } | { error: string; statusCode?: number }

function fromApiError(error: unknown, fallback: string): { error: string; statusCode?: number } {
  return {
    error: error instanceof ApiError ? error.message : fallback,
    statusCode: error instanceof ApiError ? error.statusCode : undefined,
  }
}

/** 409 if a run for that period already exists in any status. */
export async function createPayrollRunAction(
  data: { yearMonth: string },
  companyId?: string
): Promise<PayrollRunActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  if (!companyId) return { error: "No company selected" }

  try {
    const payrollRun = await createPayrollRun(token, { companyId, yearMonth: data.yearMonth })
    revalidatePath("/dashboard/payroll-runs")
    return { success: true, payrollRun }
  } catch (error) {
    return fromApiError(error, "Failed to create payroll run")
  }
}

export async function calculatePayrollRunAction(
  id: string,
  companyId?: string
): Promise<PayrollRunActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const payrollRun = await calculatePayrollRun(token, id, companyId)
    revalidatePath(`/dashboard/payroll-runs/${id}`)
    return { success: true, payrollRun }
  } catch (error) {
    return fromApiError(error, "Failed to calculate payroll run")
  }
}

export async function approvePayrollRunAction(
  id: string,
  companyId?: string
): Promise<PayrollRunActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const payrollRun = await approvePayrollRun(token, id, companyId)
    revalidatePath(`/dashboard/payroll-runs/${id}`)
    return { success: true, payrollRun }
  } catch (error) {
    return fromApiError(error, "Failed to approve payroll run")
  }
}

export async function revertPayrollRunAction(
  id: string,
  companyId?: string
): Promise<PayrollRunActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const payrollRun = await revertPayrollRun(token, id, companyId)
    revalidatePath(`/dashboard/payroll-runs/${id}`)
    return { success: true, payrollRun }
  } catch (error) {
    return fromApiError(error, "Failed to revert payroll run")
  }
}

export async function releasePayrollRunAction(
  id: string,
  companyId?: string
): Promise<PayrollRunActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const payrollRun = await releasePayrollRun(token, id, companyId)
    revalidatePath(`/dashboard/payroll-runs/${id}`)
    return { success: true, payrollRun }
  } catch (error) {
    return fromApiError(error, "Failed to release payroll run")
  }
}

export async function deletePayrollRunAction(
  id: string,
  companyId?: string
): Promise<DeletePayrollRunActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deletePayrollRun(token, id, companyId)
    revalidatePath("/dashboard/payroll-runs")
    return { success: true }
  } catch (error) {
    return fromApiError(error, "Failed to delete payroll run")
  }
}

// --- Payroll Adjustments ---

export type PayrollAdjustmentActionResult =
  | { success: true; payrollAdjustment: PayrollAdjustment }
  | { error: string; statusCode?: number }
export type DeletePayrollAdjustmentActionResult = { success: true } | { error: string; statusCode?: number }

/** 409 if that period's run is already approved/released. */
export async function createPayrollAdjustmentAction(
  data: {
    membershipId: string
    yearMonth: string
    type: PayrollAdjustmentType
    label: string
    amountMinorUnits: number
    taxable: boolean
  },
  companyId?: string
): Promise<PayrollAdjustmentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  if (!companyId) return { error: "No company selected" }

  try {
    const payrollAdjustment = await createPayrollAdjustment(token, { ...data, companyId })
    revalidatePath("/dashboard/payroll-runs")
    return { success: true, payrollAdjustment }
  } catch (error) {
    return fromApiError(error, "Failed to create adjustment")
  }
}

/** 409 if that period's run is already approved/released. */
export async function updatePayrollAdjustmentAction(
  id: string,
  data: {
    type?: PayrollAdjustmentType
    label?: string
    amountMinorUnits?: number
    taxable?: boolean
  },
  companyId?: string
): Promise<PayrollAdjustmentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const payrollAdjustment = await updatePayrollAdjustment(token, id, data, companyId)
    revalidatePath("/dashboard/payroll-runs")
    return { success: true, payrollAdjustment }
  } catch (error) {
    return fromApiError(error, "Failed to update adjustment")
  }
}

/** 409 if that period's run is already approved/released. */
export async function deletePayrollAdjustmentAction(
  id: string,
  companyId?: string
): Promise<DeletePayrollAdjustmentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deletePayrollAdjustment(token, id, companyId)
    revalidatePath("/dashboard/payroll-runs")
    return { success: true }
  } catch (error) {
    return fromApiError(error, "Failed to delete adjustment")
  }
}
