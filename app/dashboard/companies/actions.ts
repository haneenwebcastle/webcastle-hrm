"use server"

import { revalidatePath } from "next/cache"
import { ApiError, createCompany, deleteCompany, updateCompany } from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// Server Actions return `{ error }` rather than throwing — a thrown error
// from a Server Action surfaces to the client as a generic Next.js error,
// which would swallow the API's actual message (e.g. the 409 duplicate
// prefix text the form needs to show in a toast).
export type CompanyActionResult = { success: true } | { error: string }

export async function createCompanyAction(
  formData: FormData
): Promise<CompanyActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await createCompany(token, formData)
    revalidatePath("/dashboard/companies")
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Failed to create company" }
  }
}

export async function updateCompanyAction(
  id: string,
  formData: FormData
): Promise<CompanyActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await updateCompany(token, id, formData)
    revalidatePath("/dashboard/companies")
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Failed to update company" }
  }
}

export async function deactivateCompanyAction(
  id: string
): Promise<CompanyActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteCompany(token, id)
    revalidatePath("/dashboard/companies")
    return { success: true }
  } catch (error) {
    return { error: error instanceof ApiError ? error.message : "Failed to deactivate company" }
  }
}
