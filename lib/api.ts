// Server-only fetch wrapper around the Express API (apis/sahayi-api).
// Import this from Route Handlers / Server Components only — never from a
// "use client" file, since API_BASE_URL points at a backend that isn't
// reachable (and shouldn't be called directly) from the browser.
const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:4000/api/v1";

// Mirrors @shifas7/response-handler's envelope on the API side
// (apis/sahayi-api/src/utils/response.ts) — keep in sync if that shape changes.
interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data?: T;
}

export class ApiError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    // This wrapper is used for auth/session data — never cache it.
    cache: "no-store",
  });

  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!res.ok || !body?.success) {
    throw new ApiError(
      body?.message ?? "Request to the API failed",
      res.status
    );
  }

  return body.data as T;
}

/**
 * Same as `apiFetch`, but for a `FormData` body (file uploads) — deliberately
 * does not set `Content-Type: application/json` like `apiFetch` does, since
 * that would break the multipart boundary `fetch` sets automatically for a
 * `FormData` body.
 */
export async function apiFetchForm<T>(
  path: string,
  init: RequestInit & { body: FormData }
): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    cache: "no-store",
  });

  const body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (!res.ok || !body?.success) {
    throw new ApiError(
      body?.message ?? "Request to the API failed",
      res.status
    );
  }

  return body.data as T;
}

export interface Company {
  id: string;
  name: string;
  address: string;
  prefix: string;
  logoUrl: string | null;
  // Optional. When set, a first-time Google sign-in from this domain
  // auto-joins this company — see apis/src/modules/auth/auth.service.ts's
  // loginWithGoogle. Manual assignment on the Employees page is unaffected
  // either way.
  emailDomain: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedCompanies {
  items: Company[];
  total: number;
  page: number;
  limit: number;
}

export async function listCompanies(
  token: string,
  params: { search?: string; isActive?: boolean; page?: number; limit?: number } = {}
): Promise<PaginatedCompanies> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedCompanies>(`/companies${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createCompany(
  token: string,
  form: FormData
): Promise<Company> {
  return apiFetchForm<Company>("/companies", {
    method: "POST",
    body: form,
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function updateCompany(
  token: string,
  id: string,
  form: FormData
): Promise<Company> {
  return apiFetchForm<Company>(`/companies/${id}`, {
    method: "PATCH",
    body: form,
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteCompany(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/companies/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Roles ---

export interface Role {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  permissionKeys: string[];
  companyId: string | null;
  isSystem: boolean;
  isSuperAdmin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedRoles {
  items: Role[];
  total: number;
  page: number;
  limit: number;
}

export async function listRoles(
  token: string,
  params: { search?: string; page?: number; limit?: number; companyId?: string } = {}
): Promise<PaginatedRoles> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedRoles>(`/roles${qs ? `?${qs}` : ""}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      // Scopes a Super Admin's view to whichever company they've selected
      // in the sidebar switcher — see role.service.ts's listRoles for why
      // this now matters (each company has its own private role set).
      // Harmless/ignored for a non-superadmin, who's always forced onto
      // their own company server-side regardless of this header.
      ...(params.companyId ? { "X-Company-Id": params.companyId } : {}),
    },
  });
}

export async function getRole(token: string, id: string): Promise<Role> {
  return apiFetch<Role>(`/roles/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

// getRoleEmployees (GET /roles/:id/employees) was removed on the backend —
// "who holds this role" is a per-company CompanyMembership query now (see
// listCompanyMemberships below, called with { roleId, companyId }).

export async function createRole(
  token: string,
  data: { name: string; description?: string; permissionKeys: string[] },
  companyId?: string
): Promise<Role> {
  return apiFetch<Role>("/roles", {
    method: "POST",
    body: JSON.stringify(data),
    headers: {
      Authorization: `Bearer ${token}`,
      // Which company this role belongs to — required for a Super Admin
      // (see role.service.ts's createRole), a non-superadmin is always
      // forced onto their own company regardless of this header.
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function updateRole(
  token: string,
  id: string,
  data: { name?: string; description?: string; permissionKeys?: string[] }
): Promise<Role> {
  return apiFetch<Role>(`/roles/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function duplicateRole(token: string, id: string): Promise<Role> {
  return apiFetch<Role>(`/roles/${id}/duplicate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteRole(
  token: string,
  id: string,
  reassignToRoleId?: string
): Promise<null> {
  const qs = reassignToRoleId ? `?reassignToRoleId=${reassignToRoleId}` : "";
  return apiFetch<null>(`/roles/${id}${qs}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Departments ---

export interface Department {
  id: string;
  companyId: string;
  name: string;
  code: string | null;
  description: string | null;
  parentId: string | null;
  ancestorIds: string[];
  depth: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DepartmentTreeNode extends Department {
  children: DepartmentTreeNode[];
}

export interface DepartmentOption {
  id: string;
  name: string;
  path: string;
  isActive: boolean;
}

export interface PaginatedDepartments {
  items: Department[];
  total: number;
  page: number;
  limit: number;
}

const companyHeader = (companyId?: string) =>
  companyId ? { "X-Company-Id": companyId } : {};

export async function listDepartments(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedDepartments> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedDepartments>(`/departments${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getDepartmentTree(
  token: string,
  companyId?: string
): Promise<DepartmentTreeNode[]> {
  return apiFetch<DepartmentTreeNode[]>("/departments/tree", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function getDepartmentOptions(
  token: string,
  companyId?: string
): Promise<DepartmentOption[]> {
  return apiFetch<DepartmentOption[]>("/departments/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createDepartment(
  token: string,
  data: { name: string; code?: string; description?: string; parentId?: string | null },
  companyId?: string
): Promise<Department> {
  return apiFetch<Department>("/departments", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateDepartment(
  token: string,
  id: string,
  data: { name?: string; code?: string; description?: string; parentId?: string | null; isActive?: boolean }
): Promise<Department> {
  return apiFetch<Department>(`/departments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteDepartment(
  token: string,
  id: string,
  reassignEmployeesTo?: string
): Promise<null> {
  const qs = reassignEmployeesTo ? `?reassignEmployeesTo=${reassignEmployeesTo}` : "";
  return apiFetch<null>(`/departments/${id}${qs}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Job Positions ("designations" permission key — see apis's module-registry.ts comment) ---

export interface JobPosition {
  id: string;
  companyId: string;
  departmentId: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedJobPositions {
  items: JobPosition[];
  total: number;
  page: number;
  limit: number;
}

export async function listJobPositions(
  token: string,
  params: {
    search?: string;
    isActive?: boolean;
    departmentId?: string;
    companyId?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedJobPositions> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.departmentId) query.set("departmentId", params.departmentId);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedJobPositions>(`/job-positions${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getJobPositionOptions(
  token: string,
  companyId?: string,
  departmentId?: string
): Promise<JobPosition[]> {
  const query = new URLSearchParams();
  if (departmentId) query.set("departmentId", departmentId);
  const qs = query.toString();
  return apiFetch<JobPosition[]>(`/job-positions/options${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createJobPosition(
  token: string,
  data: { name: string; departmentId: string; description?: string },
  companyId?: string
): Promise<JobPosition> {
  return apiFetch<JobPosition>("/job-positions", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateJobPosition(
  token: string,
  id: string,
  data: { name?: string; departmentId?: string; description?: string; isActive?: boolean }
): Promise<JobPosition> {
  return apiFetch<JobPosition>(`/job-positions/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteJobPosition(
  token: string,
  id: string,
  reassignEmployeesTo?: string
): Promise<null> {
  const qs = reassignEmployeesTo ? `?reassignEmployeesTo=${reassignEmployeesTo}` : "";
  return apiFetch<null>(`/job-positions/${id}${qs}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Job Roles ---

export interface JobRole {
  id: string;
  companyId: string;
  jobPositionId: string;
  name: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedJobRoles {
  items: JobRole[];
  total: number;
  page: number;
  limit: number;
}

export async function listJobRoles(
  token: string,
  params: {
    search?: string;
    isActive?: boolean;
    jobPositionId?: string;
    companyId?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedJobRoles> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.jobPositionId) query.set("jobPositionId", params.jobPositionId);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedJobRoles>(`/job-roles${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getJobRoleOptions(
  token: string,
  companyId?: string,
  jobPositionId?: string
): Promise<JobRole[]> {
  const query = new URLSearchParams();
  if (jobPositionId) query.set("jobPositionId", jobPositionId);
  const qs = query.toString();
  return apiFetch<JobRole[]>(`/job-roles/options${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createJobRole(
  token: string,
  data: { name: string; jobPositionId: string; description?: string },
  companyId?: string
): Promise<JobRole> {
  return apiFetch<JobRole>("/job-roles", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateJobRole(
  token: string,
  id: string,
  data: { name?: string; jobPositionId?: string; description?: string; isActive?: boolean }
): Promise<JobRole> {
  return apiFetch<JobRole>(`/job-roles/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteJobRole(
  token: string,
  id: string,
  reassignEmployeesTo?: string
): Promise<null> {
  const qs = reassignEmployeesTo ? `?reassignEmployeesTo=${reassignEmployeesTo}` : "";
  return apiFetch<null>(`/job-roles/${id}${qs}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Permissions ---

// Mirrors apis/src/modules/permission/module-registry.ts's PERMISSION_ACTIONS
// — keep in sync if that list changes.
export const PERMISSION_ACTIONS = [
  "view",
  "create",
  "edit",
  "delete",
  "export",
  "import",
  "approve",
  "reject",
  "assign",
  "manage",
  "restore",
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

export interface ModuleDefinition {
  key: string;
  label: string;
}

export interface Permission {
  id: string;
  key: string;
  module: string;
  action: PermissionAction;
  label: string;
  description: string | null;
  isSystem: boolean;
  createdAt: string;
}

export interface GroupedPermissions {
  module: string;
  moduleLabel: string;
  permissions: Permission[];
}

export async function listModules(token: string): Promise<ModuleDefinition[]> {
  return apiFetch<ModuleDefinition[]>("/permissions/modules", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function listPermissions(
  token: string,
  params: { module?: string } = {}
): Promise<Permission[]> {
  const query = new URLSearchParams();
  if (params.module) query.set("module", params.module);
  const qs = query.toString();
  return apiFetch<Permission[]>(`/permissions${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function listPermissionsGrouped(token: string): Promise<GroupedPermissions[]> {
  return apiFetch<GroupedPermissions[]>("/permissions?grouped=true", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createPermission(
  token: string,
  data: { module: string; action: PermissionAction; label: string; description?: string }
): Promise<Permission> {
  return apiFetch<Permission>("/permissions", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function updatePermission(
  token: string,
  id: string,
  data: { label?: string; description?: string }
): Promise<Permission> {
  return apiFetch<Permission>(`/permissions/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deletePermission(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/permissions/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Employees ---
// Identity-only now (email/password-or-Google/name/avatar/isSuperAdmin) —
// see apis/src/modules/employee/employee.service.ts's header comment.
// Company/role/direct-permission/lifecycle data all lives on
// CompanyMembership instead — see the "--- Company Memberships ---" section
// below, which is what actually powers the Employees page now.

export interface DirectPermissionEntry {
  permissionKey: string;
  effect: "grant" | "deny";
}

export interface RoleSummary {
  id: string;
  name: string;
  slug: string;
  isSuperAdmin: boolean;
}

export interface Employee {
  id: string;
  email: string;
  name: string;
  provider: "local" | "google";
  avatarUrl: string | null;
  isSuperAdmin: boolean;
  createdAt: string;
}

export interface PaginatedEmployees {
  items: Employee[];
  total: number;
  page: number;
  limit: number;
}

export async function listEmployees(
  token: string,
  params: { search?: string; isSuperAdmin?: boolean; page?: number; limit?: number } = {}
): Promise<PaginatedEmployees> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  // Platform-wide "who has unrestricted access" — Super-Admin-actor-only
  // server-side (see employee.service.ts's listEmployees); silently ignored
  // for anyone else.
  if (params.isSuperAdmin !== undefined) query.set("isSuperAdmin", String(params.isSuperAdmin));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedEmployees>(`/employees${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function updateEmployee(
  token: string,
  id: string,
  data: { name?: string }
): Promise<Employee> {
  return apiFetch<Employee>(`/employees/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteEmployee(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/employees/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Company Memberships ---
// The real "employee directory" query — one row per (employee, company)
// pair, joined with Employee identity fields and Role name. Mirrors
// apis/src/modules/company-membership/company-membership.service.ts's
// MembershipWithEmployee response shape exactly.

export interface CompanyMembershipWithEmployee {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  employeeAvatarUrl: string | null;
  employeeProvider: "local" | "google";
  employeeIsSuperAdmin: boolean;
  companyId: string;
  roleId: string | null;
  roleName: string | null;
  directPermissionsCount: number;
  employeeCode: string | null;
  lifecycleStatus: "active" | "inactive" | "offboarded";
  joiningDate: string | null;
  createdAt: string;
}

export interface PaginatedCompanyMemberships {
  items: CompanyMembershipWithEmployee[];
  total: number;
  page: number;
  limit: number;
}

// Every call below sends `X-Company-Id` when a companyId is known, same
// convention as listModuleSettings/writeSetting above — for a non-Super-Admin
// this is redundant (the backend always forces their own company regardless)
// but harmless; for a Super Admin it's what selects which tenant they're
// acting on.
export async function listCompanyMemberships(
  token: string,
  params: {
    companyId?: string;
    employeeId?: string;
    search?: string;
    roleId?: string;
    lifecycleStatus?: "active" | "inactive" | "offboarded";
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedCompanyMemberships> {
  const query = new URLSearchParams();
  if (params.companyId) query.set("companyId", params.companyId);
  if (params.employeeId) query.set("employeeId", params.employeeId);
  if (params.search) query.set("search", params.search);
  if (params.roleId) query.set("roleId", params.roleId);
  if (params.lifecycleStatus) query.set("lifecycleStatus", params.lifecycleStatus);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedCompanyMemberships>(`/company-memberships${qs ? `?${qs}` : ""}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(params.companyId ? { "X-Company-Id": params.companyId } : {}),
    },
  });
}

export async function getCompanyMembership(
  token: string,
  id: string,
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  return apiFetch<CompanyMembershipWithEmployee>(`/company-memberships/${id}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

/** Invite flow A — add an existing Employee (found by email) to `companyId` as a new membership. */
export async function addExistingEmployeeToCompany(
  token: string,
  data: { email: string; roleId?: string | null },
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  const qs = companyId ? `?companyId=${companyId}` : "";
  return apiFetch<CompanyMembershipWithEmployee>(`/company-memberships/add-existing${qs}`, {
    method: "POST",
    body: JSON.stringify(data),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

/** Invite flow B — create a brand-new Employee and its first membership at `companyId` in one call. */
export async function createEmployeeWithMembership(
  token: string,
  data: { email: string; password: string; name: string; roleId?: string | null },
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  const qs = companyId ? `?companyId=${companyId}` : "";
  return apiFetch<CompanyMembershipWithEmployee>(`/company-memberships/create-employee${qs}`, {
    method: "POST",
    body: JSON.stringify(data),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function assignMembershipRole(
  token: string,
  id: string,
  roleId: string | null,
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  return apiFetch<CompanyMembershipWithEmployee>(`/company-memberships/${id}/role`, {
    method: "PATCH",
    body: JSON.stringify({ roleId }),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function setMembershipDirectPermissions(
  token: string,
  id: string,
  directPermissions: DirectPermissionEntry[],
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  return apiFetch<CompanyMembershipWithEmployee>(`/company-memberships/${id}/direct-permissions`, {
    method: "PATCH",
    body: JSON.stringify({ directPermissions }),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function updateMembershipProfile(
  token: string,
  id: string,
  data: { employeeCode?: string; joiningDate?: string },
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  return apiFetch<CompanyMembershipWithEmployee>(`/company-memberships/${id}/profile`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function setMembershipLifecycleStatus(
  token: string,
  id: string,
  lifecycleStatus: "active" | "inactive" | "offboarded",
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  return apiFetch<CompanyMembershipWithEmployee>(`/company-memberships/${id}/lifecycle`, {
    method: "PATCH",
    body: JSON.stringify({ lifecycleStatus }),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function deleteMembership(token: string, id: string, companyId?: string): Promise<null> {
  return apiFetch<null>(`/company-memberships/${id}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

// --- Settings ---
// Mirrors apis/src/modules/settings/setting-registry.ts's SettingUiControl —
// keep in sync manually (separate packages, same "frontend trusts the
// backend's shape" convention as DOMAIN_REGEX in company-form-sheet.tsx).
export type SettingUiControl =
  | { type: "text" }
  | { type: "password" }
  | { type: "number"; min?: number; max?: number; step?: number }
  | { type: "toggle" }
  | { type: "select"; options: { value: string; label: string }[] };

export type SettingScope = "company" | "department" | "employee";

export interface ModuleSettingView {
  key: string;
  value: unknown;
  resolvedAt: SettingScope | "default";
  resolvedScopeId: string | null;
  isLocked: boolean;
  label: string;
  description: string | null;
  uiControl: SettingUiControl;
  temporal: boolean;
  isSecret: boolean;
  scopes: SettingScope[];
}

export async function listModuleSettings(
  token: string,
  params: { module: string; companyId?: string; departmentId?: string; employeeId?: string }
): Promise<ModuleSettingView[]> {
  const query = new URLSearchParams({ module: params.module });
  if (params.companyId) query.set("companyId", params.companyId);
  if (params.departmentId) query.set("departmentId", params.departmentId);
  if (params.employeeId) query.set("employeeId", params.employeeId);
  return apiFetch<ModuleSettingView[]>(`/settings?${query.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(params.companyId ? { "X-Company-Id": params.companyId } : {}),
    },
  });
}

export async function writeSetting(
  token: string,
  key: string,
  data: {
    scope: SettingScope;
    scopeId?: string;
    value: unknown;
    companyId?: string;
    effectiveFrom?: string;
    isLocked?: boolean;
  }
): Promise<{ id: string; value: unknown }> {
  return apiFetch<{ id: string; value: unknown }>(`/settings/${encodeURIComponent(key)}`, {
    method: "PUT",
    body: JSON.stringify(data),
    headers: {
      Authorization: `Bearer ${token}`,
      ...(data.companyId ? { "X-Company-Id": data.companyId } : {}),
    },
  });
}

// --- Audit Log ---
export interface AuditLogEntry {
  id: string;
  companyId: string | null;
  actorId: string;
  actorSnapshot: { name: string; email: string };
  action: string;
  entityType: string;
  entityId: string | null;
  before: unknown;
  after: unknown;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface PaginatedAuditLog {
  items: AuditLogEntry[];
  total: number;
  page: number;
  limit: number;
}

export async function listAuditLog(
  token: string,
  params: { companyId?: string; entityType?: string; entityId?: string; page?: number; limit?: number }
): Promise<PaginatedAuditLog> {
  const query = new URLSearchParams();
  if (params.companyId) query.set("companyId", params.companyId);
  if (params.entityType) query.set("entityType", params.entityType);
  if (params.entityId) query.set("entityId", params.entityId);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedAuditLog>(`/audit-logs${qs ? `?${qs}` : ""}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(params.companyId ? { "X-Company-Id": params.companyId } : {}),
    },
  });
}
