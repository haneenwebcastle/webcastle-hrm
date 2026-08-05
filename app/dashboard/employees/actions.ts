"use server"

import { revalidatePath } from "next/cache"
import {
  ApiError,
  addExistingEmployeeToCompany,
  assignMembershipRole,
  createEmployeeWithMembership,
  deleteEmployee,
  deleteEmployeeDocument,
  deleteMembership,
  getCompanyMembership,
  getOrgChart,
  listCompanyMemberships,
  listEmployeeDocuments,
  listEmployees,
  revealEmployeeBankDetails,
  setMembershipDirectPermissions,
  setMembershipLifecycleStatus,
  setMembershipTags,
  updateEmployee,
  updateMembershipProfile,
  uploadEmployeeDocument,
  type CompanyMembershipWithEmployee,
  type DirectPermissionEntry,
  type EmployeeDocument,
  type OrgChartNode,
  type PaginatedCompanyMemberships,
  type PaginatedEmployees,
  type RevealedBankDetails,
  type UpdateEmployeeInput,
  type UpdateMembershipProfileInput,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---
// See app/dashboard/roles/actions.ts's top-of-file comment for the
// Server-Action-as-queryFn / throw-on-failure rationale.

// Identity-only — see lib/queries/employees.ts's header comment for what
// this is (and isn't) still used for.
export async function listEmployeesQuery(params: {
  search?: string
  isSuperAdmin?: boolean
  page?: number
  limit?: number
}): Promise<PaginatedEmployees> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmployees(token, params)
}

// The real employee directory query — see lib/queries/company-memberships.ts.
export async function listCompanyMembershipsQuery(params: {
  search?: string
  companyId?: string
  employeeId?: string
  roleId?: string
  departmentId?: string
  jobPositionId?: string
  jobRoleId?: string
  reportingManagerId?: string
  lifecycleStatus?: "active" | "inactive" | "offboarded"
  page?: number
  limit?: number
}): Promise<PaginatedCompanyMemberships> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listCompanyMemberships(token, params)
}

export async function getCompanyMembershipQuery(
  id: string,
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getCompanyMembership(token, id, companyId)
}

export async function getOrgChartQuery(
  companyId?: string,
  lifecycleStatus?: "active" | "inactive" | "offboarded"
): Promise<OrgChartNode[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getOrgChart(token, companyId, lifecycleStatus)
}

// Documents (task #68) — identity-scoped by employeeId but permission- and
// tenant-checked at the company the caller is currently acting as (see
// employee-document.service.ts's resolveTargetCompanyId), same as every
// other membership-scoped query in this file.
export async function listEmployeeDocumentsQuery(
  employeeId: string,
  companyId?: string
): Promise<EmployeeDocument[]> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listEmployeeDocuments(token, employeeId, companyId)
}

// --- Mutations ---

// Same `{error, statusCode}` shape as app/dashboard/roles/actions.ts — the
// self-demotion / last-Super-Admin protections in
// apis/src/modules/employee/employee.service.ts return 403s whose message is
// already user-facing, so the UI just needs to toast `error` as-is.
export type EmployeeActionResult = { success: true } | { error: string; statusCode?: number }

export type MembershipActionResult =
  | { success: true; membership: CompanyMembershipWithEmployee }
  | { error: string; statusCode?: number }

// Identity-level fields only (name, plus the personal/contact profile
// fields added in task #98) — still correct after the CompanyMembership
// split, see this module's header context, point 5: these describe the
// person, not any one membership. Employment fields (workEmail, shift,
// employmentType, etc.) are membership-scoped instead — see
// updateMembershipProfileAction below.
export async function updateEmployeeAction(
  id: string,
  data: UpdateEmployeeInput
): Promise<EmployeeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await updateEmployee(token, id, data)
    revalidatePath("/dashboard/employees")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update employee",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export type RevealBankDetailsResult =
  | { success: true; details: RevealedBankDetails }
  | { error: string; statusCode?: number }

/**
 * Every call writes a durable audit log entry server-side (see
 * employee.service.ts's revealBankDetails) — deliberately not wrapped as a
 * cached TanStack Query the way listEmployeeDocumentsQuery etc. are, since
 * caching this would mean a second "reveal" click sometimes doesn't
 * actually reveal anything new server-side, which would undercut the whole
 * point of the audit trail (every viewing should be its own logged action).
 */
export async function revealEmployeeBankDetailsAction(
  employeeId: string,
  companyId?: string
): Promise<RevealBankDetailsResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const details = await revealEmployeeBankDetails(token, employeeId, companyId)
    return { success: true, details }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to reveal bank details",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

// Deletes the Employee identity entirely — deliberately NOT wired into
// employees-table.tsx's row actions anymore (removing someone from a
// company is setMembershipLifecycleAction/deleteMembershipAction below).
// Kept here for a future "manage this person's account" screen — see the
// TODO in employees-table.tsx.
export async function deleteEmployeeAction(id: string): Promise<EmployeeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteEmployee(token, id)
    revalidatePath("/dashboard/employees")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete employee",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

/** Invite flow A — add an existing Employee (found by email) to `companyId` as a new membership. */
export async function addExistingEmployeeAction(
  data: { email: string; roleId?: string | null },
  companyId?: string
): Promise<MembershipActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const membership = await addExistingEmployeeToCompany(token, data, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true, membership }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to add employee to this company",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

/** Invite flow B — create a brand-new Employee and its first membership at `companyId` in one call. */
export async function createEmployeeWithMembershipAction(
  data: { email: string; password: string; name: string; roleId?: string | null },
  companyId?: string
): Promise<MembershipActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const membership = await createEmployeeWithMembership(token, data, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true, membership }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to create employee",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function assignMembershipRoleAction(
  id: string,
  roleId: string | null,
  companyId?: string
): Promise<MembershipActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const membership = await assignMembershipRole(token, id, roleId, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true, membership }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to assign role",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function setMembershipDirectPermissionsAction(
  id: string,
  directPermissions: DirectPermissionEntry[],
  companyId?: string
): Promise<MembershipActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const membership = await setMembershipDirectPermissions(token, id, directPermissions, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true, membership }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update direct permissions",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function updateMembershipProfileAction(
  id: string,
  data: UpdateMembershipProfileInput,
  companyId?: string
): Promise<MembershipActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const membership = await updateMembershipProfile(token, id, data, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true, membership }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update profile",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function setMembershipTagsAction(
  id: string,
  tagIds: string[],
  companyId?: string
): Promise<MembershipActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const membership = await setMembershipTags(token, id, tagIds, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true, membership }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update tags",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

/** The offboard/reactivate/suspend action — the everyday way to remove someone from a company without touching their Employee identity or their other companies' memberships. */
export async function setMembershipLifecycleAction(
  id: string,
  lifecycleStatus: "active" | "inactive" | "offboarded",
  companyId?: string
): Promise<MembershipActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const membership = await setMembershipLifecycleStatus(token, id, lifecycleStatus, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true, membership }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to update status",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export type EmployeeDocumentActionResult =
  | { success: true; document: EmployeeDocument }
  | { error: string; statusCode?: number }

/** `form` must already contain `employeeId`/`category`/`file` — built by employee-documents-sheet.tsx. */
export async function uploadEmployeeDocumentAction(
  form: FormData,
  companyId?: string
): Promise<EmployeeDocumentActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    const document = await uploadEmployeeDocument(token, form, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true, document }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to upload document",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export async function deleteEmployeeDocumentAction(
  id: string,
  companyId?: string
): Promise<EmployeeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteEmployeeDocument(token, id, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to delete document",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

/** Hard-delete — the "oops, wrong company" undo. Does not touch the underlying Employee. */
export async function deleteMembershipAction(
  id: string,
  companyId?: string
): Promise<EmployeeActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }

  try {
    await deleteMembership(token, id, companyId)
    revalidatePath("/dashboard/employees")
    return { success: true }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to remove membership",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
