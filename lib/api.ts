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
  // loginWithGoogle. Manual assignment on the Users page is unaffected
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
  params: { search?: string; page?: number; limit?: number } = {}
): Promise<PaginatedRoles> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedRoles>(`/roles${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getRole(token: string, id: string): Promise<Role> {
  return apiFetch<Role>(`/roles/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getRoleUsers(
  token: string,
  id: string,
  params: { page?: number; limit?: number } = {}
): Promise<PaginatedUsers> {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedUsers>(`/roles/${id}/users${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createRole(
  token: string,
  data: { name: string; description?: string; permissionKeys: string[] }
): Promise<Role> {
  return apiFetch<Role>("/roles", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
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

// --- Users ---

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

export interface User {
  id: string;
  email: string;
  name: string;
  provider: "local" | "google";
  avatarUrl: string | null;
  roleId: string | null;
  directPermissions: DirectPermissionEntry[];
  companyId: string | null;
  createdAt: string;
}

export interface PaginatedUsers {
  items: User[];
  total: number;
  page: number;
  limit: number;
}

export interface EffectivePermissions {
  role: RoleSummary | null;
  isSuperAdmin: boolean;
  permissions: string[];
}

export async function listUsers(
  token: string,
  params: {
    search?: string;
    roleId?: string;
    // Only has an effect for a Super Admin caller — see listUsers in
    // apis/src/modules/user/user.service.ts.
    companyId?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedUsers> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.roleId) query.set("roleId", params.roleId);
  if (params.companyId) query.set("companyId", params.companyId);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));

  const qs = query.toString();
  return apiFetch<PaginatedUsers>(`/users${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getUser(token: string, id: string): Promise<User> {
  return apiFetch<User>(`/users/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createUser(
  token: string,
  data: { email: string; password: string; name: string; roleId?: string | null; companyId?: string | null }
): Promise<User> {
  return apiFetch<User>("/users", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function updateUser(
  token: string,
  id: string,
  data: { name?: string }
): Promise<User> {
  return apiFetch<User>(`/users/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function assignUserRole(
  token: string,
  id: string,
  roleId: string | null
): Promise<User> {
  return apiFetch<User>(`/users/${id}/role`, {
    method: "PATCH",
    body: JSON.stringify({ roleId }),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function assignUserCompany(
  token: string,
  id: string,
  companyId: string | null
): Promise<User> {
  return apiFetch<User>(`/users/${id}/company`, {
    method: "PATCH",
    body: JSON.stringify({ companyId }),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function setUserDirectPermissions(
  token: string,
  id: string,
  directPermissions: DirectPermissionEntry[]
): Promise<User> {
  return apiFetch<User>(`/users/${id}/direct-permissions`, {
    method: "PATCH",
    body: JSON.stringify({ directPermissions }),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteUser(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/users/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getUserEffectivePermissions(
  token: string,
  id: string
): Promise<EffectivePermissions> {
  return apiFetch<EffectivePermissions>(`/users/${id}/effective-permissions`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}
