import { cookies } from "next/headers";
import { cache } from "react";
import {
  ACCESS_TOKEN_MAX_AGE_SECONDS,
  PERMISSION_ACTIONS,
  REFRESH_COOKIE_NAME,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
  SESSION_COOKIE_NAME,
} from "@/lib/constants";

// Server-only fetch wrapper around the Express API (apis/sahayi-api).
// Import this from Route Handlers / Server Components only — never from a
// "use client" file, since API_BASE_URL points at a backend that isn't
// reachable (and shouldn't be called directly) from the browser.
// Exported (not just module-local) so app/api/employee-documents/[id]/download/route.ts
// can build the same backend URL for its proxy fetch without duplicating
// the env var / fallback logic.
export const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:4000/api/v1";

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

// The exact string apis/src/utils/jwt.ts's verifyToken throws for a
// jsonwebtoken TokenExpiredError, surfaced verbatim through
// apis/src/middlewares/auth.middleware.ts's 401 response body. This is
// deliberately checked by *exact message*, not just "any 401 from an
// authenticated route" — the same middleware also returns 401 for
// "Token has been revoked" (an intentional server-side logout/session
// revocation — retrying with a refreshed token would be wrong, the user is
// meant to be signed out) and "Authentication temporarily unavailable"
// (Redis unreachable, fails closed — retrying won't help and could hammer
// an already-degraded dependency). Only "Token expired" means "this
// specific credential aged out, a fresh one from the still-valid refresh
// token should just work."
const EXPIRED_ACCESS_TOKEN_MESSAGE = "Token expired";

// apis/src/middlewares/auth.middleware.ts also returns a 401 with this exact
// message, but from a completely different branch than
// EXPIRED_ACCESS_TOKEN_MESSAGE above: it fires when the request reached the
// API with *no* `Authorization: Bearer ...` header at all (or an empty
// token), not when a present-and-well-formed token was rejected as expired.
// This wrapper always attaches a Bearer header when `hasAuthorizationHeader`
// is true below, so in the normal case this message should never come back
// here — but it's cheap and safe to retry once anyway: the retry calls
// `tryRefreshAccessToken()`, which does its own fresh `cookies()` read
// (independent of whatever headers this attempt built), so if the *original*
// request's header value was somehow stale/dropped in flight (e.g. a cookie
// that hadn't finished propagating from a concurrent middleware-driven
// rotation — see tryRefreshAccessToken's concurrency note below), the retry
// gets a genuinely fresh token and a real chance to succeed instead of
// surfacing a raw "Authentication required" as a crashed error state for
// what was actually a signed-in user.
const NO_HEADER_AUTH_MESSAGE = "Authentication required";

/**
 * One-shot silent refresh: exchanges the refresh token cookie for a new
 * access+refresh pair via POST /auth/refresh, and — when legally possible —
 * persists both rotated cookies so later requests keep using them too (the
 * API rotates the refresh token on every use; the old one stops working the
 * moment a new one is issued, see apis/src/modules/session/session.service.ts's
 * refreshTokens doc comment).
 *
 * Returns the new access token on success (for the caller to retry its
 * original request with) or `null` on any failure — a failed refresh means
 * the refresh token itself is invalid/expired/revoked, so the caller should
 * treat this exactly like any other failed-auth 401 (surface it, which
 * middleware.ts's route gate / lib/session.ts's getCurrentUser ultimately
 * turn into a redirect to /login).
 *
 * Cookie-mutation caveat: `cookies().set(...)` is only legal from a Server
 * Action or Route Handler, not a plain Server Component render — but this
 * function is also reachable from there (e.g. lib/session.ts's
 * getCurrentUser, called from app/dashboard/layout.tsx). When called from
 * that context the `.set()` calls below throw; we swallow that and still
 * return the fresh access token so *this* request's retry succeeds, we just
 * can't make the rotation stick for the next request. That gap is why
 * middleware.ts *also* does a proactive refresh-and-forward-cookies pass on
 * every request to a protected path (the one place in this app that both
 * runs before the Server Component render and can legally rewrite cookies
 * for it) — this reactive path here is the second line of defense for
 * whatever slips past that (clock-skew edge cases, or a token that expired
 * in the few seconds between middleware running and the API call landing).
 *
 * Concurrency note — FIXED (previously an accepted tradeoff): several
 * Server Actions/Components can hit an expired/missing-header access token
 * at once (this is exactly what a real page — e.g. /dashboard/attendance —
 * does: several client widgets each independently re-issue their own query
 * as their own Server Action call after hydration). Each of those is a
 * genuinely separate HTTP request into the Next.js server, so React's
 * `cache()` — which only dedupes calls within one request's execution — does
 * NOT help across them. Before this fix, each one independently spent the
 * SAME still-current refresh token cookie against POST /auth/refresh; only
 * the first to land won the API's rotation (see
 * session.model.ts's rotateSession CAS doc comment), and every other
 * concurrent caller got back "Invalid or expired refresh token", returned
 * `null` here, and surfaced its ORIGINAL 401 (e.g. "Authentication
 * required") as a raw, uncaught error — this was a real, frequently
 * reproducing bug (not a rare edge case), not just a theoretical race.
 *
 * Fix: a process-wide (module-scope, NOT per-request) map of
 * refresh-token-value -> in-flight refresh Promise. Next.js runs as a single
 * long-lived Node.js process, so a plain module-level variable genuinely
 * persists across separate incoming requests within that process (unlike
 * React's `cache()`). Concurrent requests arriving before any of them has
 * received the rotated Set-Cookie back are all still carrying the SAME old
 * refresh token value in their own request's cookie jar, so they all key
 * into the SAME map entry and share the one real `/auth/refresh` call
 * instead of racing to spend it. Each caller still uses its own `cookies()`
 * store to persist the (shared) result — that part must stay per-request,
 * since `cookies()` is tied to the calling request's response.
 */
const inFlightRefreshes = new Map<
  string,
  Promise<{ accessToken: string; refreshToken: string } | null>
>();

async function performRefresh(
  refreshToken: string
): Promise<{ accessToken: string; refreshToken: string } | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    const body = (await res.json().catch(() => null)) as
      | ApiEnvelope<{ accessToken: string; refreshToken: string }>
      | null;

    if (!res.ok || !body?.success || !body.data) return null;
    return body.data;
  } catch {
    return null;
  }
}

async function tryRefreshAccessTokenUncached(): Promise<string | null> {
  let store: Awaited<ReturnType<typeof cookies>>;
  let refreshToken: string | undefined;
  try {
    store = await cookies();
    refreshToken = store.get(REFRESH_COOKIE_NAME)?.value;
  } catch {
    return null;
  }
  if (!refreshToken) return null;

  // Share one in-flight `/auth/refresh` call across every concurrent request
  // presenting this same (not-yet-rotated) refresh token — see doc comment
  // above. `.finally` clears the entry once settled so the NEXT genuine
  // refresh (e.g. 15 minutes later) starts a fresh call rather than reusing
  // a stale resolved/rejected promise forever.
  let promise = inFlightRefreshes.get(refreshToken);
  if (!promise) {
    promise = performRefresh(refreshToken).finally(() => {
      inFlightRefreshes.delete(refreshToken as string);
    });
    inFlightRefreshes.set(refreshToken, promise);
  }

  const result = await promise;
  if (!result) return null;

  const { accessToken, refreshToken: newRefreshToken } = result;

  try {
    store.set(SESSION_COOKIE_NAME, accessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: ACCESS_TOKEN_MAX_AGE_SECONDS,
    });
    store.set(REFRESH_COOKIE_NAME, newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_TOKEN_MAX_AGE_SECONDS,
    });
  } catch {
    // Called from a Server Component render — see this function's doc
    // comment above. Fine: this request's retry still gets to use
    // `accessToken` below, it just won't persist past this one request.
  }

  return accessToken;
}

// Kept as a thin per-request memoization layer on top of the cross-request
// map above — harmless (a single request calling this twice still shares one
// promise), just no longer the mechanism doing the real dedup work.
const tryRefreshAccessToken = cache(tryRefreshAccessTokenUncached);

function isRetryableAuthFailureMessage(message: string | undefined): boolean {
  return message === EXPIRED_ACCESS_TOKEN_MESSAGE || message === NO_HEADER_AUTH_MESSAGE;
}

function hasAuthorizationHeader(headers: HeadersInit): boolean {
  const record = headers as Record<string, string>;
  return Boolean(record.Authorization ?? record.authorization);
}

function withAuthorization(headers: HeadersInit, token: string): HeadersInit {
  return { ...(headers as Record<string, string>), Authorization: `Bearer ${token}` };
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const headers: HeadersInit = {
    "Content-Type": "application/json",
    ...init?.headers,
  };

  const doFetch = (h: HeadersInit) =>
    fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: h,
      // This wrapper is used for auth/session data — never cache it.
      cache: "no-store",
    });

  let res = await doFetch(headers);
  let body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (
    res.status === 401 &&
    isRetryableAuthFailureMessage(body?.message) &&
    hasAuthorizationHeader(headers)
  ) {
    const newAccessToken = await tryRefreshAccessToken();
    if (newAccessToken) {
      res = await doFetch(withAuthorization(headers, newAccessToken));
      body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
    }
  }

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
 * `FormData` body. Carries the same silent-refresh-and-retry-once behavior
 * as `apiFetch` — see its doc comments (EXPIRED_ACCESS_TOKEN_MESSAGE,
 * tryRefreshAccessToken) for the full reasoning, not repeated here.
 */
export async function apiFetchForm<T>(
  path: string,
  init: RequestInit & { body: FormData }
): Promise<T> {
  const headers: HeadersInit = { ...init.headers };

  const doFetch = (h: HeadersInit) =>
    fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers: h,
      cache: "no-store",
    });

  let res = await doFetch(headers);
  let body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;

  if (
    res.status === 401 &&
    isRetryableAuthFailureMessage(body?.message) &&
    hasAuthorizationHeader(headers)
  ) {
    const newAccessToken = await tryRefreshAccessToken();
    if (newAccessToken) {
      res = await doFetch(withAuthorization(headers, newAccessToken));
      body = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
    }
  }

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

export type RoleDataScope = "self" | "team" | "department" | "department_tree" | "company";

export interface Role {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  permissionKeys: string[];
  companyId: string | null;
  isSystem: boolean;
  isSuperAdmin: boolean;
  // Whether a new membership at this company falls back to this role when
  // nobody explicitly picks one — see apis/src/modules/role/role.mongoose.ts's
  // doc comment. At most one true per company.
  isDefaultForNewMemberships: boolean;
  // How far this role's holder can see into other employees' data on
  // list/report endpoints that apply data-scope filtering — see
  // apis/src/core/data-scope.ts's resolveDataScopeMembershipIds. Defaults to
  // "company" (no restriction) for any role created before this field
  // existed — see migrations/0013-backfill-role-data-scope.ts.
  dataScope: RoleDataScope;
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
  data: {
    name: string;
    description?: string;
    permissionKeys: string[];
    isDefaultForNewMemberships?: boolean;
    dataScope?: RoleDataScope;
  },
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
  data: {
    name?: string;
    description?: string;
    permissionKeys?: string[];
    isDefaultForNewMemberships?: boolean;
    dataScope?: RoleDataScope;
  }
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
  // Employee id (not a CompanyMembership id) of whoever resolves the
  // "department_head" approval step for this department — see
  // apis/src/modules/department/department.mongoose.ts's field comment.
  // Null means this department has no head of its own; the nearest ancestor
  // with one is used instead (resolveNearestDepartmentHead).
  headEmployeeId: string | null;
  // Which HolidayCalendar's dates apply to this department's employees —
  // falls back to the company's isDefault calendar when null (see
  // holiday.service.ts's resolveEffectiveHolidayCalendarId). Deliberately
  // NOT inherited from a parent department the way headEmployeeId's fallback
  // is — a calendar describes a region/location, not delegated authority.
  holidayCalendarId: string | null;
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

const companyHeader = (companyId?: string): Record<string, string> =>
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
  data: {
    name: string;
    code?: string;
    description?: string;
    parentId?: string | null;
    headEmployeeId?: string | null;
    holidayCalendarId?: string | null;
  },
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
  data: {
    name?: string;
    code?: string;
    description?: string;
    parentId?: string | null;
    headEmployeeId?: string | null;
    holidayCalendarId?: string | null;
    isActive?: boolean;
  }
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

export type Gender = "male" | "female" | "other";
export type MaritalStatus = "single" | "married" | "divorced" | "widowed";
// Renamed from the original "WorkType" to avoid colliding with the Phase 4
// Work Type catalog entity below (task #162) — this one is the simple
// onsite/remote/hybrid work-arrangement field on an employee's profile,
// unrelated to the assignable WorkType catalog module.
export type WorkArrangement = "onsite" | "remote" | "hybrid";
export type EmploymentType = "full_time" | "part_time" | "contract" | "intern";

// Personal/contact profile fields (SRS FR-2.1, task #98) — mirrors
// apis/src/modules/employee/employee.model.ts's EmployeeProfileFields.
export interface EmployeeProfileFields {
  gender: Gender | null;
  dateOfBirth: string | null;
  maritalStatus: MaritalStatus | null;
  numberOfChildren: number | null;
  experienceYears: number | null;
  phone: string | null;
  country: string | null;
  state: string | null;
  city: string | null;
  address: string | null;
  zipCode: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelation: string | null;
}

// Bank/statutory-id fields (SRS FR-5.8) — masked only, mirrors
// apis/src/modules/employee/employee.model.ts's EmployeeBankFields. Full
// values are never part of this shape; see revealEmployeeBankDetails below.
export interface EmployeeBankFields {
  bankName: string | null;
  bankBranch: string | null;
  bankCountry: string | null;
  bankState: string | null;
  bankCity: string | null;
  bankAccountNumberLast4: string | null;
  bankCode1Last4: string | null;
  bankCode2Last4: string | null;
}

export interface Employee extends EmployeeProfileFields, EmployeeBankFields {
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

export interface UpdateEmployeeInput {
  name?: string;
  gender?: Gender;
  dateOfBirth?: string;
  maritalStatus?: MaritalStatus;
  numberOfChildren?: number;
  experienceYears?: number;
  phone?: string;
  country?: string;
  state?: string;
  city?: string;
  address?: string;
  zipCode?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  bankName?: string;
  bankBranch?: string;
  bankCountry?: string;
  bankState?: string;
  bankCity?: string;
  // Plain-text on the wire (over HTTPS, same as a password field) — the API
  // encrypts these before ever touching Mongo (employee.model.ts's
  // updateEmployeeProfile). Never populated from a GET response — only ever
  // typed fresh by whoever's editing, or left blank to leave the stored
  // value untouched.
  bankAccountNumber?: string;
  bankCode1?: string;
  bankCode2?: string;
}

export interface RevealedBankDetails {
  bankAccountNumber: string | null;
  bankCode1: string | null;
  bankCode2: string | null;
}

/** POST /employees/:id/bank-details/reveal — audit-logged server-side on every call (see employee.service.ts's revealBankDetails). Only ever invoked on explicit user action ("Reveal"), never prefetched alongside the rest of an employee's profile. */
export async function revealEmployeeBankDetails(
  token: string,
  id: string,
  companyId?: string
): Promise<RevealedBankDetails> {
  return apiFetch<RevealedBankDetails>(`/employees/${id}/bank-details/reveal`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function updateEmployee(
  token: string,
  id: string,
  data: UpdateEmployeeInput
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
  departmentId: string | null;
  departmentName: string | null;
  jobPositionId: string | null;
  jobPositionName: string | null;
  jobRoleId: string | null;
  jobRoleName: string | null;
  employeeTypeId: string | null;
  employeeTypeName: string | null;
  tags: { id: string; name: string; color: string }[];
  reportingManagerId: string | null;
  reportingManagerName: string | null;
  lifecycleStatus: "active" | "inactive" | "offboarded";
  joiningDate: string | null;
  // Personal/contact profile (SRS FR-2.1, task #98) — sourced from Employee,
  // "employee"-prefixed same as employeeName/employeeEmail above.
  employeeGender: Gender | null;
  employeeDateOfBirth: string | null;
  employeeMaritalStatus: MaritalStatus | null;
  employeeNumberOfChildren: number | null;
  employeeExperienceYears: number | null;
  employeePhone: string | null;
  employeeCountry: string | null;
  employeeState: string | null;
  employeeCity: string | null;
  employeeAddress: string | null;
  employeeZipCode: string | null;
  employeeEmergencyContactName: string | null;
  employeeEmergencyContactPhone: string | null;
  employeeEmergencyContactRelation: string | null;
  // Bank/statutory-id fields (SRS FR-5.8) — masked only, see
  // EmployeeBankFields above for why. "employee"-prefixed, same convention
  // as employeeGender/employeeAddress above.
  employeeBankName: string | null;
  employeeBankBranch: string | null;
  employeeBankCountry: string | null;
  employeeBankState: string | null;
  employeeBankCity: string | null;
  employeeBankAccountNumberLast4: string | null;
  employeeBankCode1Last4: string | null;
  employeeBankCode2Last4: string | null;
  // Employment details (SRS FR-2.1, task #98) — per-company, no "employee" prefix.
  workEmail: string | null;
  workPhone: string | null;
  shift: string | null;
  workType: WorkArrangement | null;
  employmentType: EmploymentType | null;
  location: string | null;
  contractEndDate: string | null;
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
    departmentId?: string;
    jobPositionId?: string;
    jobRoleId?: string;
    reportingManagerId?: string;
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
  if (params.departmentId) query.set("departmentId", params.departmentId);
  if (params.jobPositionId) query.set("jobPositionId", params.jobPositionId);
  if (params.jobRoleId) query.set("jobRoleId", params.jobRoleId);
  if (params.reportingManagerId) query.set("reportingManagerId", params.reportingManagerId);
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

export interface OrgChartNode extends CompanyMembershipWithEmployee {
  children: OrgChartNode[];
}

/**
 * The reporting-line org chart (FR-2.4) — everyone at a company nested by
 * reportingManagerId instead of departmentId. `companyId` is sent as both an
 * explicit query param and the `X-Company-Id` header — unlike
 * departments/job-positions/job-roles, this module's backend
 * `resolveTargetCompanyId` (company-membership.service.ts) doesn't fall back
 * to the header alone for a Super Admin actor, so every call site in this
 * file already duplicates it both ways.
 */
export async function getOrgChart(
  token: string,
  companyId?: string,
  lifecycleStatus?: "active" | "inactive" | "offboarded"
): Promise<OrgChartNode[]> {
  const query = new URLSearchParams();
  if (companyId) query.set("companyId", companyId);
  if (lifecycleStatus) query.set("lifecycleStatus", lifecycleStatus);
  const qs = query.toString();
  return apiFetch<OrgChartNode[]>(`/company-memberships/org-chart${qs ? `?${qs}` : ""}`, {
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
  data: {
    email: string;
    password: string;
    name: string;
    roleId?: string | null;
    departmentId?: string | null;
  },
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

export interface UpdateMembershipProfileInput {
  employeeCode?: string;
  joiningDate?: string;
  departmentId?: string | null;
  jobPositionId?: string | null;
  jobRoleId?: string | null;
  employeeTypeId?: string | null;
  reportingManagerId?: string | null;
  workEmail?: string;
  workPhone?: string;
  shift?: string;
  workType?: WorkArrangement;
  employmentType?: EmploymentType;
  location?: string;
  contractEndDate?: string;
}

export async function updateMembershipProfile(
  token: string,
  id: string,
  data: UpdateMembershipProfileInput,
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

export async function setMembershipTags(
  token: string,
  id: string,
  tagIds: string[],
  companyId?: string
): Promise<CompanyMembershipWithEmployee> {
  return apiFetch<CompanyMembershipWithEmployee>(`/company-memberships/${id}/tags`, {
    method: "PUT",
    body: JSON.stringify({ tagIds }),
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

// --- Employee Documents (task #68) ---
// Mirrors apis/src/modules/employee-document/*.ts. Uploads/deletes/listing
// go through this server-only apiFetch(Form) layer like everything else in
// this file; *downloading* a document is different — the response is a
// binary file stream, not JSON, so the browser fetches it directly from
// app/api/employee-documents/[id]/download/route.ts (a Next.js Route
// Handler that proxies the authenticated request) rather than through a
// Server Action here. See that route file for why.

export type DocumentCategory =
  | "id_proof"
  | "resume"
  | "offer_letter"
  | "contract"
  | "certificate"
  | "other";

export interface EmployeeDocument {
  id: string;
  companyId: string;
  employeeId: string;
  category: DocumentCategory;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  createdAt: string;
  updatedAt: string;
}

export async function listEmployeeDocuments(
  token: string,
  employeeId: string,
  companyId?: string
): Promise<EmployeeDocument[]> {
  const query = new URLSearchParams({ employeeId });
  if (companyId) query.set("companyId", companyId);
  return apiFetch<EmployeeDocument[]>(`/employee-documents?${query.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function uploadEmployeeDocument(
  token: string,
  form: FormData,
  companyId?: string
): Promise<EmployeeDocument> {
  return apiFetchForm<EmployeeDocument>("/employee-documents", {
    method: "POST",
    body: form,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function deleteEmployeeDocument(
  token: string,
  id: string,
  companyId?: string
): Promise<null> {
  return apiFetch<null>(`/employee-documents/${id}`, {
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
  /** Phase 5b — true for a setting the generic form renders under a collapsed "Advanced" section instead of the main list. */
  advanced: boolean;
  example: string | null;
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

/** Verifies the company's currently-*saved* mail.* settings can actually open an SMTP connection — see apis/src/core/mail-transport.ts's verifyMailConnection. Not tied to any unsaved form edits; save first if you just changed the host/credentials. */
export async function testMailConnection(token: string, companyId?: string): Promise<{ ok: true }> {
  const qs = companyId ? `?companyId=${companyId}` : "";
  return apiFetch<{ ok: true }>(`/settings/mail/test-connection${qs}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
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

/**
 * Removes a department/employee-scoped override row, reverting that setting
 * back to whatever the next scope up resolves to (its parent department, or
 * company, or the registry default) — see setting.service.ts's
 * deleteSettingOverride. The company-level row can't be deleted this way
 * (write a new value instead) — the backend rejects that with a 400.
 */
export async function deleteSettingOverride(
  token: string,
  key: string,
  scope: "department" | "employee",
  scopeId: string,
  companyId?: string
): Promise<void> {
  const query = new URLSearchParams({ scope, scopeId });
  if (companyId) query.set("companyId", companyId);
  return apiFetch<void>(`/settings/${encodeURIComponent(key)}/override?${query.toString()}`, {
    method: "DELETE",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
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

// --- Background Jobs (Phase 3 async backbone, task #114) ---
// Mirrors apis/src/modules/job-run/*.ts — the durable, Mongo-backed history
// behind background job runs (mail sends, scheduled automations, bulk
// imports, ...), independent of BullMQ's own short-lived Redis state.

export type JobRunStatus = "queued" | "active" | "completed" | "failed";

export interface JobRun {
  id: string;
  queueName: string;
  jobName: string;
  jobId: string;
  idempotencyKey: string | null;
  companyId: string | null;
  status: JobRunStatus;
  data: unknown;
  result: unknown;
  error: string | null;
  attemptsMade: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedJobRuns {
  items: JobRun[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Manual test hook for FR-9.1/9.2's automated birthday/work-anniversary
 * emails — see apis/src/jobs/automated-communications.routes.ts. Runs the
 * real matching + enqueue + send logic across every active company right
 * now, without waiting for any company's local clock to hit the actual
 * send hour. Super Admin only.
 */
export async function triggerAutomatedCommunicationsCheck(
  token: string
): Promise<{ checkedAt: string }> {
  return apiFetch<{ checkedAt: string }>("/admin/jobs/automated-communications/trigger", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function listJobRuns(
  token: string,
  params: {
    queueName?: string;
    status?: JobRunStatus;
    companyId?: string;
    page?: number;
    limit?: number;
  }
): Promise<PaginatedJobRuns> {
  const query = new URLSearchParams();
  if (params.queueName) query.set("queueName", params.queueName);
  if (params.status) query.set("status", params.status);
  if (params.companyId) query.set("companyId", params.companyId);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedJobRuns>(`/admin/jobs${qs ? `?${qs}` : ""}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(params.companyId ? { "X-Company-Id": params.companyId } : {}),
    },
  });
}

// --- Email Templates (FR-9.4) ---
// Mirrors apis/src/modules/email-template/*.ts — a fixed registry of
// automated email types (birthday/work_anniversary/employee_of_month), each
// with a built-in default a company can override.

export type EmailTemplateType = "birthday" | "work_anniversary" | "employee_of_month";

export interface EmailTemplateVariable {
  key: string;
  description: string;
}

export interface EmailTemplate {
  type: string;
  label: string;
  description: string;
  subject: string;
  bodyHtml: string;
  variables: EmailTemplateVariable[];
  isCustomized: boolean;
  version: number;
  updatedAt: string | null;
}

export async function listEmailTemplates(token: string, companyId?: string): Promise<EmailTemplate[]> {
  const qs = companyId ? `?companyId=${companyId}` : "";
  return apiFetch<EmailTemplate[]>(`/email-templates${qs}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function updateEmailTemplate(
  token: string,
  type: string,
  data: { subject: string; bodyHtml: string },
  companyId?: string
): Promise<EmailTemplate & { unknownPlaceholders: string[] }> {
  return apiFetch<EmailTemplate & { unknownPlaceholders: string[] }>(`/email-templates/${type}`, {
    method: "PUT",
    body: JSON.stringify({ ...data, companyId }),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function previewEmailTemplate(
  token: string,
  type: string,
  companyId?: string
): Promise<{ subject: string; bodyHtml: string }> {
  const qs = companyId ? `?companyId=${companyId}` : "";
  return apiFetch<{ subject: string; bodyHtml: string }>(`/email-templates/${type}/preview${qs}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

export async function testSendEmailTemplate(
  token: string,
  type: string,
  to: string,
  companyId?: string,
  // When provided, sends *this* subject/body instead of the saved override —
  // lets the editor test whatever's currently typed without a Save first.
  draft?: { subject: string; bodyHtml: string }
): Promise<{ status: "sent" | "failed"; error: string | null }> {
  return apiFetch<{ status: "sent" | "failed"; error: string | null }>(`/email-templates/${type}/test-send`, {
    method: "POST",
    body: JSON.stringify({ to, companyId, ...draft }),
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(companyId ? { "X-Company-Id": companyId } : {}),
    },
  });
}

// --- Email Send Log (FR-9.6) ---
// Mirrors apis/src/modules/email-log/*.ts — durable send history, always
// per-tenant (unlike JobRun, there's no platform-level row here).

export type EmailLogStatus = "pending" | "sent" | "failed" | "bounced";

export interface EmailLog {
  id: string;
  companyId: string;
  templateType: string | null;
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  status: EmailLogStatus;
  messageId: string | null;
  error: string | null;
  triggeredByEmployeeId: string | null;
  sentAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEmailLogs {
  items: EmailLog[];
  total: number;
  page: number;
  limit: number;
}

export async function listEmailLog(
  token: string,
  params: { companyId?: string; status?: EmailLogStatus; templateType?: string; page?: number; limit?: number }
): Promise<PaginatedEmailLogs> {
  const query = new URLSearchParams();
  if (params.companyId) query.set("companyId", params.companyId);
  if (params.status) query.set("status", params.status);
  if (params.templateType) query.set("templateType", params.templateType);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedEmailLogs>(`/email-log${qs ? `?${qs}` : ""}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      ...(params.companyId ? { "X-Company-Id": params.companyId } : {}),
    },
  });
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

// --- Employee Groups (Phase 3 — audience/targeting sets, roadmap §2.1 A2) ---

export interface EmployeeGroup {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  memberEmployeeIds: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEmployeeGroups {
  items: EmployeeGroup[];
  total: number;
  page: number;
  limit: number;
}

export async function listEmployeeGroups(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedEmployeeGroups> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedEmployeeGroups>(`/employee-groups${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getEmployeeGroupOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string }[]> {
  return apiFetch<{ id: string; name: string }[]>("/employee-groups/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createEmployeeGroup(
  token: string,
  data: { name: string; description?: string; memberEmployeeIds: string[] },
  companyId?: string
): Promise<EmployeeGroup> {
  return apiFetch<EmployeeGroup>("/employee-groups", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateEmployeeGroup(
  token: string,
  id: string,
  data: { name?: string; description?: string | null; memberEmployeeIds?: string[]; isActive?: boolean }
): Promise<EmployeeGroup> {
  return apiFetch<EmployeeGroup>(`/employee-groups/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteEmployeeGroup(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/employee-groups/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Sessions (self-service "logged-in devices" management, two-token
// auth overhaul, risk R17) — mirrors
// apis/src/modules/session/session.service.ts's SessionSummary. Always
// scoped to the calling employee's own sessions server-side (IDOR-checked
// on revoke) — there is no companyId/X-Company-Id concept here at all,
// unlike almost everything else in this file, since a session belongs to an
// Employee identity, not a per-company membership.

export interface SessionSummary {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastUsedAt: string;
  // The session that issued the access token used on *this* request — see
  // session.service.ts's listMySessions/toSummary.
  isCurrent: boolean;
}

export async function listMySessions(token: string): Promise<SessionSummary[]> {
  return apiFetch<SessionSummary[]>("/sessions", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

/** Revokes one of the calling employee's own sessions ("log out that other device"). 403/404 from the API if it isn't theirs. */
export async function revokeSession(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/sessions/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

/** "Log out everywhere else" — never touches the session making this call. */
export async function revokeAllOtherSessions(
  token: string
): Promise<{ revokedCount: number }> {
  return apiFetch<{ revokedCount: number }>("/sessions/revoke-all-others", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Work Types (Phase 4 — Employee Configuration) ---

export interface WorkType {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedWorkTypes {
  items: WorkType[];
  total: number;
  page: number;
  limit: number;
}

export async function listWorkTypes(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedWorkTypes> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedWorkTypes>(`/work-types${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getWorkTypeOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string; isDefault: boolean }[]> {
  return apiFetch<{ id: string; name: string; isDefault: boolean }[]>("/work-types/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createWorkType(
  token: string,
  data: { name: string; description?: string; isDefault?: boolean },
  companyId?: string
): Promise<WorkType> {
  return apiFetch<WorkType>("/work-types", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateWorkType(
  token: string,
  id: string,
  data: { name?: string; description?: string | null; isDefault?: boolean; isActive?: boolean }
): Promise<WorkType> {
  return apiFetch<WorkType>(`/work-types/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteWorkType(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/work-types/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Rotating Work Types (Phase 4 — Employee Configuration) ---

export interface RotatingWorkType {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  workTypeIds: string[];
  intervalDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedRotatingWorkTypes {
  items: RotatingWorkType[];
  total: number;
  page: number;
  limit: number;
}

export async function listRotatingWorkTypes(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedRotatingWorkTypes> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedRotatingWorkTypes>(`/rotating-work-types${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getRotatingWorkTypeOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string }[]> {
  return apiFetch<{ id: string; name: string }[]>("/rotating-work-types/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createRotatingWorkType(
  token: string,
  data: { name: string; description?: string; workTypeIds: string[]; intervalDays: number },
  companyId?: string
): Promise<RotatingWorkType> {
  return apiFetch<RotatingWorkType>("/rotating-work-types", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateRotatingWorkType(
  token: string,
  id: string,
  data: {
    name?: string;
    description?: string | null;
    workTypeIds?: string[];
    intervalDays?: number;
    isActive?: boolean;
  }
): Promise<RotatingWorkType> {
  return apiFetch<RotatingWorkType>(`/rotating-work-types/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteRotatingWorkType(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/rotating-work-types/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Employee Types (Phase 4 — Employee Configuration) ---

export interface EmployeeType {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  probationDurationDays?: number;
  noticePeriodDays?: number;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEmployeeTypes {
  items: EmployeeType[];
  total: number;
  page: number;
  limit: number;
}

export async function listEmployeeTypes(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedEmployeeTypes> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedEmployeeTypes>(`/employee-types${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getEmployeeTypeOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string; isDefault: boolean }[]> {
  return apiFetch<{ id: string; name: string; isDefault: boolean }[]>("/employee-types/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createEmployeeType(
  token: string,
  data: {
    name: string;
    description?: string;
    probationDurationDays?: number;
    noticePeriodDays?: number;
    isDefault?: boolean;
  },
  companyId?: string
): Promise<EmployeeType> {
  return apiFetch<EmployeeType>("/employee-types", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateEmployeeType(
  token: string,
  id: string,
  data: {
    name?: string;
    description?: string | null;
    probationDurationDays?: number | null;
    noticePeriodDays?: number | null;
    isDefault?: boolean;
    isActive?: boolean;
  }
): Promise<EmployeeType> {
  return apiFetch<EmployeeType>(`/employee-types/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteEmployeeType(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/employee-types/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Disciplinary Action Types (Phase 4 — Employee Configuration) ---

export type DisciplinaryActionSeverity = "low" | "medium" | "high" | "critical";

export interface DisciplinaryActionType {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  severity: DisciplinaryActionSeverity;
  requiresApproval: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedDisciplinaryActionTypes {
  items: DisciplinaryActionType[];
  total: number;
  page: number;
  limit: number;
}

export async function listDisciplinaryActionTypes(
  token: string,
  params: {
    search?: string;
    severity?: DisciplinaryActionSeverity;
    isActive?: boolean;
    companyId?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedDisciplinaryActionTypes> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.severity) query.set("severity", params.severity);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedDisciplinaryActionTypes>(`/disciplinary-action-types${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getDisciplinaryActionTypeOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string; severity: DisciplinaryActionSeverity; requiresApproval: boolean }[]> {
  return apiFetch<{ id: string; name: string; severity: DisciplinaryActionSeverity; requiresApproval: boolean }[]>(`/disciplinary-action-types/options`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createDisciplinaryActionType(
  token: string,
  data: {
    name: string;
    description?: string;
    severity: DisciplinaryActionSeverity;
    requiresApproval?: boolean;
  },
  companyId?: string
): Promise<DisciplinaryActionType> {
  return apiFetch<DisciplinaryActionType>("/disciplinary-action-types", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateDisciplinaryActionType(
  token: string,
  id: string,
  data: {
    name?: string;
    description?: string | null;
    severity?: DisciplinaryActionSeverity;
    requiresApproval?: boolean;
    isActive?: boolean;
  }
): Promise<DisciplinaryActionType> {
  return apiFetch<DisciplinaryActionType>(`/disciplinary-action-types/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteDisciplinaryActionType(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/disciplinary-action-types/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Employee Tags (Phase 4 — Employee Configuration) ---

export interface EmployeeTag {
  id: string;
  companyId: string;
  name: string;
  color: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEmployeeTags {
  items: EmployeeTag[];
  total: number;
  page: number;
  limit: number;
}

export async function listEmployeeTags(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedEmployeeTags> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedEmployeeTags>(`/employee-tags${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getEmployeeTagOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string; color: string }[]> {
  return apiFetch<{ id: string; name: string; color: string }[]>(`/employee-tags/options`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createEmployeeTag(
  token: string,
  data: { name: string; color: string },
  companyId?: string
): Promise<EmployeeTag> {
  return apiFetch<EmployeeTag>("/employee-tags", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateEmployeeTag(
  token: string,
  id: string,
  data: { name?: string; color?: string; isActive?: boolean }
): Promise<EmployeeTag> {
  return apiFetch<EmployeeTag>(`/employee-tags/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteEmployeeTag(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/employee-tags/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Employee Shifts (Phase 4 — Employee Configuration) ---

export interface EmployeeShift {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
  weeklyOffDays: number[];
  graceInMinutes: number;
  graceOutMinutes: number;
  isNightShift: boolean;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEmployeeShifts {
  items: EmployeeShift[];
  total: number;
  page: number;
  limit: number;
}

export async function listEmployeeShifts(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedEmployeeShifts> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedEmployeeShifts>(`/employee-shifts${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getEmployeeShiftOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string; startTime: string; endTime: string; isDefault: boolean }[]> {
  return apiFetch<{ id: string; name: string; startTime: string; endTime: string; isDefault: boolean }[]>(
    "/employee-shifts/options",
    {
      headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
    }
  );
}

export async function createEmployeeShift(
  token: string,
  data: {
    name: string;
    description?: string;
    startTime: string;
    endTime: string;
    breakMinutes?: number;
    weeklyOffDays?: number[];
    graceInMinutes?: number;
    graceOutMinutes?: number;
    isDefault?: boolean;
  },
  companyId?: string
): Promise<EmployeeShift> {
  return apiFetch<EmployeeShift>("/employee-shifts", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateEmployeeShift(
  token: string,
  id: string,
  data: {
    name?: string;
    description?: string | null;
    startTime?: string;
    endTime?: string;
    breakMinutes?: number;
    weeklyOffDays?: number[];
    graceInMinutes?: number;
    graceOutMinutes?: number;
    isDefault?: boolean;
    isActive?: boolean;
  }
): Promise<EmployeeShift> {
  return apiFetch<EmployeeShift>(`/employee-shifts/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteEmployeeShift(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/employee-shifts/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Rotating Shifts (Phase 4 — Employee Configuration) ---

export interface RotatingShift {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  shiftIds: string[];
  intervalDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedRotatingShifts {
  items: RotatingShift[];
  total: number;
  page: number;
  limit: number;
}

export async function listRotatingShifts(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedRotatingShifts> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedRotatingShifts>(`/rotating-shifts${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getRotatingShiftOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string }[]> {
  return apiFetch<{ id: string; name: string }[]>("/rotating-shifts/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createRotatingShift(
  token: string,
  data: { name: string; description?: string; shiftIds: string[]; intervalDays: number },
  companyId?: string
): Promise<RotatingShift> {
  return apiFetch<RotatingShift>("/rotating-shifts", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateRotatingShift(
  token: string,
  id: string,
  data: {
    name?: string;
    description?: string | null;
    shiftIds?: string[];
    intervalDays?: number;
    isActive?: boolean;
  }
): Promise<RotatingShift> {
  return apiFetch<RotatingShift>(`/rotating-shifts/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteRotatingShift(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/rotating-shifts/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Shift Assignments (Phase 4 — effective-dated, task #167) ---

export type ShiftAssignmentKind = "shift" | "rotation";

export interface ShiftAssignment {
  id: string;
  companyId: string;
  membershipId: string;
  kind: ShiftAssignmentKind;
  shiftId: string | null;
  rotatingShiftId: string | null;
  anchorDate: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function listShiftAssignments(
  token: string,
  membershipId: string,
  companyId?: string
): Promise<ShiftAssignment[]> {
  const query = new URLSearchParams({ membershipId });
  return apiFetch<ShiftAssignment[]>(`/shift-assignments?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createShiftAssignment(
  token: string,
  data: {
    membershipId: string;
    kind: ShiftAssignmentKind;
    shiftId?: string;
    rotatingShiftId?: string;
    anchorDate?: string;
    effectiveFrom: string;
    effectiveTo?: string | null;
  },
  companyId?: string
): Promise<ShiftAssignment> {
  return apiFetch<ShiftAssignment>("/shift-assignments", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function deleteShiftAssignment(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/shift-assignments/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Employee Shift Schedule derivation (Phase 4, task #166) ---

export type ScheduleDaySource = "assignment" | "rotation" | "exception-off" | "exception-shift" | "none";

export interface DerivedScheduleDay {
  date: string;
  shiftId: string | null;
  shiftName: string | null;
  startTime: string | null;
  endTime: string | null;
  isNightShift: boolean;
  isWeeklyOff: boolean;
  isException: boolean;
  source: ScheduleDaySource;
  // Company/department holiday overlay — see apis's schedule.service.ts's
  // identical fields. Informational only; doesn't change shiftId/source.
  isHoliday: boolean;
  holidayName: string | null;
  isOptionalHoliday: boolean;
}

export async function getEmployeeSchedule(
  token: string,
  membershipId: string,
  from: string,
  to: string,
  companyId?: string
): Promise<DerivedScheduleDay[]> {
  const query = new URLSearchParams({ from, to });
  return apiFetch<DerivedScheduleDay[]>(`/employees/${membershipId}/schedule?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export interface PreviewShiftDay {
  date: string;
  shiftId: string | null;
  shiftName: string | null;
  startTime: string | null;
  endTime: string | null;
  isNightShift: boolean;
}

export async function previewRotatingShift(
  token: string,
  rotatingShiftId: string,
  data: { from: string; to: string; anchorDate?: string },
  companyId?: string
): Promise<PreviewShiftDay[]> {
  return apiFetch<PreviewShiftDay[]>(`/rotating-shifts/${rotatingShiftId}/preview`, {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export interface ShiftScheduleException {
  id: string;
  companyId: string;
  membershipId: string;
  date: string;
  isDayOff: boolean;
  overrideShiftId: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function createShiftScheduleException(
  token: string,
  data: {
    membershipId: string;
    date: string;
    isDayOff?: boolean;
    overrideShiftId?: string;
    note?: string;
  },
  companyId?: string
): Promise<ShiftScheduleException> {
  return apiFetch<ShiftScheduleException>("/shift-schedule-exceptions", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function deleteShiftScheduleException(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/shift-schedule-exceptions/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Work Type Assignments (Phase 4 — effective-dated, task #167) ---

export type WorkTypeAssignmentKind = "workType" | "rotation";

export interface WorkTypeAssignment {
  id: string;
  companyId: string;
  membershipId: string;
  kind: WorkTypeAssignmentKind;
  workTypeId: string | null;
  rotatingWorkTypeId: string | null;
  anchorDate: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function listWorkTypeAssignments(
  token: string,
  membershipId: string,
  companyId?: string
): Promise<WorkTypeAssignment[]> {
  const query = new URLSearchParams({ membershipId });
  return apiFetch<WorkTypeAssignment[]>(`/work-type-assignments?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createWorkTypeAssignment(
  token: string,
  data: {
    membershipId: string;
    kind: WorkTypeAssignmentKind;
    workTypeId?: string;
    rotatingWorkTypeId?: string;
    anchorDate?: string;
    effectiveFrom: string;
    effectiveTo?: string | null;
  },
  companyId?: string
): Promise<WorkTypeAssignment> {
  return apiFetch<WorkTypeAssignment>("/work-type-assignments", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function deleteWorkTypeAssignment(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/work-type-assignments/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Ad-hoc internal mail (FR-9.8) ---

export type RecipientScopeType = "employee" | "department" | "company" | "employee_group";

export interface RecipientScopeInput {
  type: RecipientScopeType;
  ids?: string[];
}

export interface SendAdHocMailResult {
  recipientCount: number;
  queuedAt: string;
}

export async function sendAdHocMail(
  token: string,
  data: { scope: RecipientScopeInput; subject: string; bodyHtml: string },
  companyId?: string
): Promise<SendAdHocMailResult> {
  return apiFetch<SendAdHocMailResult>("/mail/send", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Employee of the Month (FR-9.3) ---

export interface EmployeeOfMonthEntry {
  id: string;
  companyId: string;
  employeeId: string;
  month: number;
  year: number;
  citation: string;
  publishedByEmployeeId: string;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEmployeeOfMonth {
  items: EmployeeOfMonthEntry[];
  total: number;
  page: number;
  limit: number;
}

export async function listEmployeeOfMonth(
  token: string,
  params: { companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedEmployeeOfMonth> {
  const query = new URLSearchParams();
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedEmployeeOfMonth>(`/employee-of-month${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function publishEmployeeOfMonth(
  token: string,
  data: { employeeId: string; month: number; year: number; citation: string },
  companyId?: string
): Promise<EmployeeOfMonthEntry> {
  return apiFetch<EmployeeOfMonthEntry>("/employee-of-month", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- In-app notifications ---

export interface AppNotification {
  id: string;
  companyId: string | null;
  type: "approval_requested" | "approval_approved" | "approval_rejected" | "system";
  title: string;
  body: string;
  link: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedNotifications {
  items: AppNotification[];
  total: number;
  page: number;
  limit: number;
  unreadCount: number;
}

export async function listMyNotifications(
  token: string,
  params: { isRead?: boolean; page?: number; limit?: number } = {},
  companyId?: string
): Promise<PaginatedNotifications> {
  const query = new URLSearchParams();
  if (params.isRead !== undefined) query.set("isRead", String(params.isRead));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedNotifications>(`/notifications${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function getMyUnreadNotificationCount(
  token: string,
  companyId?: string
): Promise<{ count: number }> {
  return apiFetch<{ count: number }>("/notifications/unread-count", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function markNotificationRead(
  token: string,
  id: string,
  companyId?: string
): Promise<AppNotification> {
  return apiFetch<AppNotification>(`/notifications/${id}/read`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function markAllNotificationsRead(
  token: string,
  companyId?: string
): Promise<{ updated: number }> {
  return apiFetch<{ updated: number }>("/notifications/read-all", {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Approvals (Phase 3's generic approval primitive) ---

export type ApprovalStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface ApprovalRequestEntry {
  id: string;
  companyId: string;
  entityType: string;
  entityId: string;
  requestedByEmployeeId: string;
  approverEmployeeId: string;
  status: ApprovalStatus;
  reason: string;
  decisionNote: string | null;
  decidedByEmployeeId: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
  // Present only when entityType === "LeaveApplication" — a lightweight,
  // read-only preview so the approver can see which dates are being
  // requested without leaving the Approvals list. See
  // approval.controller.ts's enrichWithLeaveDates.
  leaveDates?: {
    startDate: string;
    endDate: string;
    dayPortion: "full" | "half";
    totalDays: number;
    // Which leave type this is (Casual/Sick/etc.) — see
    // apis's approval.controller.ts's enrichWithLeaveDates.
    leaveTypeName: string;
    // Whether this leave application would exceed its leave type's monthly
    // usage cap — see apis's approval.controller.ts's enrichWithLeaveDates.
    // Approving it requires overrideMonthlyCap: true (see
    // decideLeaveApplication in lib/api.ts).
    exceedsMonthlyCap: boolean;
    monthlyCapExceededByDays: number;
  } | null;
}

export interface PaginatedApprovalRequests {
  items: ApprovalRequestEntry[];
  total: number;
  page: number;
  limit: number;
}

export async function submitApprovalRequest(
  token: string,
  data: { entityType: string; entityId: string; approverEmployeeId: string; reason: string },
  companyId?: string
): Promise<ApprovalRequestEntry> {
  return apiFetch<ApprovalRequestEntry>("/approvals", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function listPendingApprovalsForMe(
  token: string,
  params: { status?: ApprovalStatus; page?: number; limit?: number } = {},
  companyId?: string
): Promise<PaginatedApprovalRequests> {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedApprovalRequests>(`/approvals/pending${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function listMyApprovalRequests(
  token: string,
  params: { status?: ApprovalStatus; page?: number; limit?: number } = {},
  companyId?: string
): Promise<PaginatedApprovalRequests> {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedApprovalRequests>(`/approvals/mine${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function decideApprovalRequest(
  token: string,
  id: string,
  data: { decision: "approved" | "rejected"; note?: string }
): Promise<ApprovalRequestEntry> {
  return apiFetch<ApprovalRequestEntry>(`/approvals/${id}/decide`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function cancelApprovalRequest(token: string, id: string): Promise<ApprovalRequestEntry> {
  return apiFetch<ApprovalRequestEntry>(`/approvals/${id}/cancel`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Attendance Reasons (Phase 5 — Attendance Settings + Engine) ---

export type AttendanceReasonTrigger = "late" | "early_out" | "work_from_home" | "on_duty" | "regularization";

export interface AttendanceReason {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  appliesTo: AttendanceReasonTrigger[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAttendanceReasons {
  items: AttendanceReason[];
  total: number;
  page: number;
  limit: number;
}

export async function listAttendanceReasons(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedAttendanceReasons> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedAttendanceReasons>(`/attendance-reasons${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getAttendanceReasonOptions(
  token: string,
  companyId?: string,
  trigger?: AttendanceReasonTrigger
): Promise<{ id: string; name: string }[]> {
  const query = new URLSearchParams();
  if (trigger) query.set("trigger", trigger);
  const qs = query.toString();
  return apiFetch<{ id: string; name: string }[]>(`/attendance-reasons/options${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createAttendanceReason(
  token: string,
  data: { name: string; description?: string; appliesTo?: AttendanceReasonTrigger[] },
  companyId?: string
): Promise<AttendanceReason> {
  return apiFetch<AttendanceReason>("/attendance-reasons", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateAttendanceReason(
  token: string,
  id: string,
  data: { name?: string; description?: string | null; appliesTo?: AttendanceReasonTrigger[]; isActive?: boolean }
): Promise<AttendanceReason> {
  return apiFetch<AttendanceReason>(`/attendance-reasons/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteAttendanceReason(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/attendance-reasons/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Attendance (Phase 5 — self-service check-in/out + admin views) ---

export type AttendanceStatus = "present" | "half_day" | "absent" | "on_leave";
export type AttendanceSource = "check_in" | "manual" | "biometric_import" | "auto_absent" | "auto_checkout";

export interface AttendancePunch {
  type: "in" | "out";
  at: string;
  source: AttendanceSource;
  ip?: string;
}

export interface Attendance {
  id: string;
  companyId: string;
  membershipId: string;
  date: string;
  status: AttendanceStatus;
  punches: AttendancePunch[];
  checkInAt: string | null;
  checkOutAt: string | null;
  isLate: boolean;
  lateByMinutes: number;
  isEarlyOut: boolean;
  earlyByMinutes: number;
  workedMinutes: number;
  shiftId: string | null;
  reasonId: string | null;
  note: string | null;
  source: AttendanceSource;
  markedByMembershipId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAttendance {
  items: Attendance[];
  total: number;
  page: number;
  limit: number;
}

// GET /attendance/today only — every other Attendance-shaped response
// (list, report) stays plain `Attendance`. `canCheckInAgain` reflects
// attendance.multiple_punches_per_day_enabled, computed server-side (see
// attendance.service.ts's getTodayAttendance) rather than the widget
// guessing from checkInAt/checkOutAt alone — that guess used to hide the
// Check In button even with the setting on, making it look broken.
export interface TodayAttendance extends Attendance {
  canCheckInAgain: boolean;
}

export interface AttendanceMonthlySummary {
  id: string;
  companyId: string;
  membershipId: string;
  yearMonth: string;
  presentDays: number;
  halfDays: number;
  absentDays: number;
  onLeaveDays: number;
  /** Loss of Pay days (e.g. sandwich-leave) — deliberately separate from absentDays, see attendance-summary.mongoose.ts. 0 unless the company has the sandwich-leave policy enabled. */
  lopDays: number;
  lateCount: number;
  earlyOutCount: number;
  totalWorkedMinutes: number;
  /** Phase 5b — 0 unless the company has turned on the late-coming-to-deduction policy (Settings → Attendance → Advanced). */
  lateDeductionDays: number;
  createdAt: string;
  updatedAt: string;
}

export async function checkIn(
  token: string,
  data: { reasonId?: string } = {},
  companyId?: string
): Promise<Attendance> {
  return apiFetch<Attendance>("/attendance/check-in", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function checkOut(
  token: string,
  data: { reasonId?: string } = {},
  companyId?: string
): Promise<Attendance> {
  return apiFetch<Attendance>("/attendance/check-out", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function getTodayAttendance(token: string, companyId?: string): Promise<TodayAttendance | null> {
  return apiFetch<TodayAttendance | null>("/attendance/today", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function listAttendance(
  token: string,
  params: {
    companyId?: string;
    membershipId?: string;
    from?: string;
    to?: string;
    status?: AttendanceStatus;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedAttendance> {
  const query = new URLSearchParams();
  if (params.membershipId) query.set("membershipId", params.membershipId);
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedAttendance>(`/attendance${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getAttendanceMonthlySummary(
  token: string,
  params: { yearMonth: string; companyId?: string; membershipId?: string }
): Promise<AttendanceMonthlySummary> {
  const query = new URLSearchParams();
  query.set("yearMonth", params.yearMonth);
  if (params.membershipId) query.set("membershipId", params.membershipId);
  return apiFetch<AttendanceMonthlySummary>(`/attendance/summary?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

// --- Attendance Calendar (Phase 7 attendance calendar) ---

// Broader than `AttendanceStatus` above — the calendar view surfaces a few
// states (lop/weekly_off/holiday/future/no_shift) that the plain
// check-in/list/regularization flows never need to represent. Kept as its
// own type instead of widening `AttendanceStatus` so every existing switch/
// map keyed on that narrower enum (regularization, list, summary) doesn't
// need to grow cases it can never actually see.
export type AttendanceCalendarStatus =
  | "present"
  | "half_day"
  | "absent"
  | "on_leave"
  | "lop"
  | "weekly_off"
  | "holiday"
  | "future"
  | "no_shift";

export interface AttendanceCalendarEntry {
  date: string;
  status: AttendanceCalendarStatus;
  leaveTypeName?: string;
  checkIn?: string;
  checkOut?: string;
  workedMinutes?: number;
  isLate?: boolean;
  isEarlyOut?: boolean;
  isSandwichLop?: boolean;
  isManualOverride?: boolean;
}

export async function getAttendanceCalendar(
  token: string,
  params: { membershipId?: string; companyId?: string; yearMonth: string }
): Promise<AttendanceCalendarEntry[]> {
  const query = new URLSearchParams();
  query.set("yearMonth", params.yearMonth);
  if (params.membershipId) query.set("membershipId", params.membershipId);
  return apiFetch<AttendanceCalendarEntry[]>(`/attendance/calendar?${query.toString()}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

// Subset of AttendanceCalendarStatus an HR override can set — the
// server-computed/read-only states (weekly_off/holiday/future/no_shift)
// aren't valid override targets (see attendance.schema.ts's
// overrideAttendanceStatusSchema).
export type AttendanceOverrideStatus = "present" | "half_day" | "absent" | "on_leave" | "lop";

export async function overrideAttendanceStatus(
  token: string,
  membershipId: string,
  date: string,
  data: { companyId?: string; status: AttendanceOverrideStatus; note: string }
): Promise<Attendance> {
  return apiFetch<Attendance>(`/attendance/${membershipId}/${date}/override`, {
    method: "PATCH",
    body: JSON.stringify({ status: data.status, note: data.note }),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}

// --- Attendance Regularization (Phase 5 — self-service correction requests) ---

export type AttendanceRegularizationStatus = "pending" | "approved" | "rejected" | "cancelled";

export interface AttendanceRegularization {
  id: string;
  companyId: string;
  membershipId: string;
  date: string;
  requestedStatus: AttendanceStatus;
  requestedCheckInAt: string | null;
  requestedCheckOutAt: string | null;
  reasonId: string | null;
  note: string;
  approvalRequestId: string | null;
  status: AttendanceRegularizationStatus;
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedAttendanceRegularizations {
  items: AttendanceRegularization[];
  total: number;
  page: number;
  limit: number;
}

export async function submitRegularizationRequest(
  token: string,
  data: {
    date: string;
    requestedStatus: AttendanceStatus;
    requestedCheckInAt?: string;
    requestedCheckOutAt?: string;
    reasonId?: string;
    note: string;
    approverEmployeeId?: string;
  },
  companyId?: string
): Promise<AttendanceRegularization> {
  return apiFetch<AttendanceRegularization>("/attendance-regularizations", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function listRegularizationRequests(
  token: string,
  params: {
    companyId?: string;
    membershipId?: string;
    status?: AttendanceRegularizationStatus;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedAttendanceRegularizations> {
  const query = new URLSearchParams();
  if (params.membershipId) query.set("membershipId", params.membershipId);
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedAttendanceRegularizations>(`/attendance-regularizations${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function decideRegularizationRequest(
  token: string,
  id: string,
  data: { decision: "approved" | "rejected"; note?: string }
): Promise<AttendanceRegularization> {
  return apiFetch<AttendanceRegularization>(`/attendance-regularizations/${id}/decide`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Leave Types (Phase 6 — Leave Management) ---

export type LeaveAccrualFrequency = "none" | "monthly" | "yearly";
export type LeaveUnitGranularity = "full_day" | "half_day" | "hourly";
export type LeaveGenderEligibility = "all" | "male" | "female";

export interface LeaveType {
  id: string;
  companyId: string;
  name: string;
  code?: string;
  description?: string;
  isPaid: boolean;
  accrualFrequency: LeaveAccrualFrequency;
  accrualAmountPerPeriod: number;
  annualEntitlement: number;
  carryForwardCap: number;
  // Max days of this leave type that can actually be taken within any single
  // calendar month, independent of accrued/carried-forward balance — 0 = no
  // cap. See apis's leave-type.mongoose.ts's identical field comment.
  monthlyUsageCap: number;
  allowEncashment: boolean;
  maxEncashmentDays: number | null;
  genderEligibility: LeaveGenderEligibility;
  minTenureMonths: number;
  noticePeriodDays: number;
  unitGranularity: LeaveUnitGranularity;
  requiresApproval: boolean;
  // Marks this as the company's compensatory-leave ("comp-off") type — see
  // apis's leave-type.mongoose.ts's identical field comment. At most one per
  // company.
  isCompOff: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedLeaveTypes {
  items: LeaveType[];
  total: number;
  page: number;
  limit: number;
}

export interface LeaveTypeFormData {
  name: string;
  code?: string;
  description?: string;
  isPaid?: boolean;
  accrualFrequency?: LeaveAccrualFrequency;
  accrualAmountPerPeriod?: number;
  annualEntitlement?: number;
  carryForwardCap?: number;
  monthlyUsageCap?: number;
  allowEncashment?: boolean;
  maxEncashmentDays?: number | null;
  genderEligibility?: LeaveGenderEligibility;
  minTenureMonths?: number;
  noticePeriodDays?: number;
  unitGranularity?: LeaveUnitGranularity;
  requiresApproval?: boolean;
  isCompOff?: boolean;
}

export async function listLeaveTypes(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedLeaveTypes> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedLeaveTypes>(`/leave-types${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getLeaveTypeOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string; code?: string }[]> {
  return apiFetch<{ id: string; name: string; code?: string }[]>("/leave-types/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createLeaveType(
  token: string,
  data: LeaveTypeFormData,
  companyId?: string
): Promise<LeaveType> {
  return apiFetch<LeaveType>("/leave-types", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateLeaveType(
  token: string,
  id: string,
  data: Partial<LeaveTypeFormData> & { isActive?: boolean }
): Promise<LeaveType> {
  return apiFetch<LeaveType>(`/leave-types/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteLeaveType(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/leave-types/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Blackout Periods (Phase 6 — Leave Restrictions) ---

export interface BlackoutPeriod {
  id: string;
  companyId: string;
  name: string;
  startDate: string;
  endDate: string;
  departmentId: string | null;
  leaveTypeId: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedBlackoutPeriods {
  items: BlackoutPeriod[];
  total: number;
  page: number;
  limit: number;
}

export interface BlackoutPeriodFormData {
  name: string;
  startDate: string;
  endDate: string;
  departmentId?: string | null;
  leaveTypeId?: string | null;
}

export async function listBlackoutPeriods(
  token: string,
  params: { isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedBlackoutPeriods> {
  const query = new URLSearchParams();
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedBlackoutPeriods>(`/blackout-periods${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function createBlackoutPeriod(
  token: string,
  data: BlackoutPeriodFormData,
  companyId?: string
): Promise<BlackoutPeriod> {
  return apiFetch<BlackoutPeriod>("/blackout-periods", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateBlackoutPeriod(
  token: string,
  id: string,
  data: Partial<BlackoutPeriodFormData> & { isActive?: boolean }
): Promise<BlackoutPeriod> {
  return apiFetch<BlackoutPeriod>(`/blackout-periods/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteBlackoutPeriod(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/blackout-periods/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Holiday Calendars (Phase 6 — Leave Management) ---

export interface HolidayCalendar {
  id: string;
  companyId: string;
  name: string;
  description?: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedHolidayCalendars {
  items: HolidayCalendar[];
  total: number;
  page: number;
  limit: number;
}

export async function listHolidayCalendars(
  token: string,
  params: { search?: string; isActive?: boolean; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedHolidayCalendars> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.isActive !== undefined) query.set("isActive", String(params.isActive));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedHolidayCalendars>(`/holiday-calendars${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getHolidayCalendarOptions(
  token: string,
  companyId?: string
): Promise<{ id: string; name: string; isDefault: boolean }[]> {
  return apiFetch<{ id: string; name: string; isDefault: boolean }[]>("/holiday-calendars/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function getHolidayCalendar(token: string, id: string): Promise<HolidayCalendar> {
  return apiFetch<HolidayCalendar>(`/holiday-calendars/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function createHolidayCalendar(
  token: string,
  data: { name: string; description?: string; isDefault?: boolean },
  companyId?: string
): Promise<HolidayCalendar> {
  return apiFetch<HolidayCalendar>("/holiday-calendars", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateHolidayCalendar(
  token: string,
  id: string,
  data: { name?: string; description?: string | null; isDefault?: boolean; isActive?: boolean }
): Promise<HolidayCalendar> {
  return apiFetch<HolidayCalendar>(`/holiday-calendars/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteHolidayCalendar(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/holiday-calendars/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Holidays (Phase 6 — Leave Management) ---

export interface Holiday {
  id: string;
  companyId: string;
  holidayCalendarId: string;
  name: string;
  date: string;
  isOptional: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedHolidays {
  items: Holiday[];
  total: number;
  page: number;
  limit: number;
}

export async function listHolidays(
  token: string,
  params: {
    holidayCalendarId?: string;
    fromDate?: string;
    toDate?: string;
    companyId?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedHolidays> {
  const query = new URLSearchParams();
  if (params.holidayCalendarId) query.set("holidayCalendarId", params.holidayCalendarId);
  if (params.fromDate) query.set("fromDate", params.fromDate);
  if (params.toDate) query.set("toDate", params.toDate);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedHolidays>(`/holidays${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

/**
 * Self-scoped — resolves the caller's own department calendar (or company
 * Default) server-side, no calendarId picker needed. companyId is still
 * required for a Super Admin actor (same convention as getLeaveBalances)
 * since their active company comes from the header, not their own
 * membership — a regular employee's own membership already fixes their
 * company, so it's a no-op for them either way.
 */
export async function getMyHolidays(token: string, year?: number, companyId?: string): Promise<Holiday[]> {
  const qs = year ? `?year=${year}` : "";
  return apiFetch<Holiday[]>(`/holidays/mine${qs}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createHoliday(
  token: string,
  data: { holidayCalendarId: string; name: string; date: string; isOptional?: boolean },
  companyId?: string
): Promise<Holiday> {
  return apiFetch<Holiday>("/holidays", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function updateHoliday(
  token: string,
  id: string,
  data: { name?: string; date?: string; isOptional?: boolean; isActive?: boolean }
): Promise<Holiday> {
  return apiFetch<Holiday>(`/holidays/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function deleteHoliday(token: string, id: string): Promise<null> {
  return apiFetch<null>(`/holidays/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Leave Ledger: balances + transactions (Phase 6 — Leave Management) ---

export type LeaveTransactionType =
  | "opening_balance"
  | "accrual"
  | "carry_forward"
  | "adjustment"
  | "leave_taken"
  | "leave_cancelled"
  | "encashment";

export interface LeaveBalance {
  id: string;
  companyId: string;
  membershipId: string;
  leaveTypeId: string;
  leaveYear: number;
  balance: number;
  lastRecomputedAt: string;
}

export interface LeaveTransaction {
  id: string;
  companyId: string;
  membershipId: string;
  leaveTypeId: string;
  transactionType: LeaveTransactionType;
  amount: number;
  leaveYear: number;
  referenceType: string | null;
  referenceId: string | null;
  note: string | null;
  createdByEmployeeId: string | null;
  createdAt: string;
}

export interface PaginatedLeaveTransactions {
  items: LeaveTransaction[];
  total: number;
  page: number;
  limit: number;
}

// No membershipId => "my own balances" (self-service, no permission needed —
// see leave-ledger.routes.ts's comment). Passing membershipId asks for
// someone else's, gated server-side on "leave.view".
export async function getLeaveBalances(
  token: string,
  params: { membershipId?: string; leaveYear?: number; companyId?: string } = {}
): Promise<LeaveBalance[]> {
  const query = new URLSearchParams();
  if (params.membershipId) query.set("membershipId", params.membershipId);
  if (params.leaveYear) query.set("leaveYear", String(params.leaveYear));
  const qs = query.toString();
  return apiFetch<LeaveBalance[]>(`/leave-balances${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function listLeaveTransactions(
  token: string,
  params: {
    membershipId?: string;
    leaveTypeId?: string;
    leaveYear?: number;
    companyId?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedLeaveTransactions> {
  const query = new URLSearchParams();
  if (params.membershipId) query.set("membershipId", params.membershipId);
  if (params.leaveTypeId) query.set("leaveTypeId", params.leaveTypeId);
  if (params.leaveYear) query.set("leaveYear", String(params.leaveYear));
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedLeaveTransactions>(`/leave-transactions${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export type LeaveAdjustmentTransactionType = "opening_balance" | "adjustment" | "accrual" | "carry_forward";

export interface LeaveAdjustmentResult {
  transaction: LeaveTransaction;
  balance: LeaveBalance;
}

// Backend returns { transaction, balance } (see leave-ledger.service.ts's
// postManualAdjustment) — not a bare LeaveTransaction — because posting an
// adjustment always recomputes and returns the resulting balance too, which
// is what the calling UI actually wants to show without a second round-trip.
export async function postLeaveAdjustment(
  token: string,
  data: {
    membershipId: string;
    leaveTypeId: string;
    transactionType: LeaveAdjustmentTransactionType;
    amount: number;
    leaveYear?: number;
    note?: string;
  },
  companyId?: string
): Promise<LeaveAdjustmentResult> {
  return apiFetch<LeaveAdjustmentResult>("/leave-transactions/adjust", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Leave Applications (Phase 6 — Leave Management) ---

export type LeaveApplicationStatus = "pending" | "approved" | "rejected" | "cancelled";
export type LeaveDayPortion = "full" | "half";

export interface LeaveApplication {
  id: string;
  companyId: string;
  membershipId: string;
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  dayPortion: LeaveDayPortion;
  totalDays: number;
  reason: string;
  status: LeaveApplicationStatus;
  leaveYear: number;
  approvalRequestId: string | null;
  decidedAt: string | null;
  cancelledAt: string | null;
  // Whether this application, at submission time, would push some month it
  // spans past its leave type's monthlyUsageCap — see apis's
  // leave-application.mongoose.ts's identical field comment. Approving one
  // requires passing overrideMonthlyCap: true to decideLeaveApplication.
  exceedsMonthlyCap: boolean;
  // How many days over the cap, for display (e.g. "exceeds by 1 day") — 0
  // when exceedsMonthlyCap is false.
  monthlyCapExceededByDays: number;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedLeaveApplications {
  items: LeaveApplication[];
  total: number;
  page: number;
  limit: number;
}

// Omitting both approverEmployeeId/steps submits against the default
// single-step "reporting_manager" chain — see
// leave-application.service.ts's submitLeaveApplication.
export async function submitLeaveApplication(
  token: string,
  data: {
    leaveTypeId: string;
    startDate: string;
    endDate: string;
    dayPortion?: LeaveDayPortion;
    reason: string;
    approverEmployeeId?: string;
  },
  companyId?: string
): Promise<LeaveApplication> {
  return apiFetch<LeaveApplication>("/leave-applications", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function listLeaveApplications(
  token: string,
  params: {
    membershipId?: string;
    leaveTypeId?: string;
    status?: LeaveApplicationStatus;
    companyId?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedLeaveApplications> {
  const query = new URLSearchParams();
  if (params.membershipId) query.set("membershipId", params.membershipId);
  if (params.leaveTypeId) query.set("leaveTypeId", params.leaveTypeId);
  if (params.status) query.set("status", params.status);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedLeaveApplications>(`/leave-applications${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getLeaveApplication(token: string, id: string): Promise<LeaveApplication> {
  return apiFetch<LeaveApplication>(`/leave-applications/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function decideLeaveApplication(
  token: string,
  id: string,
  // overrideMonthlyCap must be explicitly true to approve an application
  // flagged exceedsMonthlyCap — see apis's decideLeaveApplication's identical
  // requirement. Not needed to reject, and harmless to omit for anything not
  // flagged.
  data: { decision: "approved" | "rejected"; note?: string; overrideMonthlyCap?: boolean }
): Promise<LeaveApplication> {
  return apiFetch<LeaveApplication>(`/leave-applications/${id}/decide`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function cancelLeaveApplication(token: string, id: string): Promise<LeaveApplication> {
  return apiFetch<LeaveApplication>(`/leave-applications/${id}/cancel`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
  });
}

// --- Team/Department Leave Calendar (Phase 6 task #227) ---

export interface TeamLeaveCalendarEntry {
  membershipId: string;
  employeeName: string;
  leaveTypeId: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  dayPortion: LeaveDayPortion;
  totalDays: number;
}

export interface TeamLeaveCalendarResult {
  departmentId: string;
  // Resolved server-side even when entries is empty, so the UI can always
  // say "you're viewing X's calendar" — see apis's
  // leave-application.service.ts's TeamLeaveCalendarResult.
  departmentName: string;
  entries: TeamLeaveCalendarEntry[];
}

// Omitting departmentId asks for the caller's own department (self-service,
// no permission needed — see apis's leave-application.service.ts's
// getTeamLeaveCalendar); a different one requires "leave.view" server-side.
export async function getTeamLeaveCalendar(
  token: string,
  params: { departmentId?: string; month?: number; year?: number; companyId?: string } = {}
): Promise<TeamLeaveCalendarResult> {
  const query = new URLSearchParams();
  if (params.departmentId) query.set("departmentId", params.departmentId);
  if (params.month) query.set("month", String(params.month));
  if (params.year) query.set("year", String(params.year));
  const qs = query.toString();
  return apiFetch<TeamLeaveCalendarResult>(`/leave-applications/team-calendar${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

// --- Leave Reports (Phase 6 task #229 — FR-3.7) ---

export interface LeaveBalanceSummaryRow {
  membershipId: string;
  employeeName: string;
  leaveTypeId: string;
  leaveTypeName: string;
  leaveYear: number;
  balance: number;
}

export async function getLeaveBalanceSummaryReport(
  token: string,
  params: { departmentId?: string; leaveYear?: number; companyId?: string } = {}
): Promise<LeaveBalanceSummaryRow[]> {
  const query = new URLSearchParams();
  if (params.departmentId) query.set("departmentId", params.departmentId);
  if (params.leaveYear) query.set("leaveYear", String(params.leaveYear));
  const qs = query.toString();
  return apiFetch<LeaveBalanceSummaryRow[]>(`/leave-reports/balance-summary${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export interface LeaveUsageSummaryRow {
  leaveTypeId: string;
  leaveTypeName: string;
  appliedCount: number;
  approvedCount: number;
  rejectedCount: number;
  cancelledCount: number;
  pendingCount: number;
  approvedDays: number;
}

export async function getLeaveUsageSummaryReport(
  token: string,
  params: { departmentId?: string; fromDate?: string; toDate?: string; companyId?: string } = {}
): Promise<LeaveUsageSummaryRow[]> {
  const query = new URLSearchParams();
  if (params.departmentId) query.set("departmentId", params.departmentId);
  if (params.fromDate) query.set("fromDate", params.fromDate);
  if (params.toDate) query.set("toDate", params.toDate);
  const qs = query.toString();
  return apiFetch<LeaveUsageSummaryRow[]>(`/leave-reports/usage-summary${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

// --- Salary Components (Payroll module) ---
// Mirrors apis/src/modules/salary-component/*.ts. Money fields elsewhere in
// this module are always integer minor units (paise) — see formatMinorUnits
// in lib/format-money.ts for display-time conversion.

export type SalaryComponentType = "earning" | "deduction";
export type SalaryComponentCalculationType = "percentage" | "statutory" | "formula";
export type SalaryComponentPercentageOf = "grossEarnings" | "basic" | "ctc";

export interface SalaryComponent {
  id: string;
  companyId: string;
  name: string;
  code: string;
  type: SalaryComponentType;
  calculationType: SalaryComponentCalculationType;
  percentageOf: SalaryComponentPercentageOf | null;
  taxable: boolean;
  // System-seeded statutory rows (EPF/ESIC/PT/LWF) — can't be edited/deleted
  // through the UI, disable those actions when this is true.
  isStatutory: boolean;
  isSystem: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedSalaryComponents {
  items: SalaryComponent[];
  total: number;
  page: number;
  limit: number;
}

export interface SalaryComponentOption {
  id: string;
  name: string;
}

export async function listSalaryComponents(
  token: string,
  params: { search?: string; companyId?: string; type?: SalaryComponentType; page?: number; limit?: number } = {}
): Promise<PaginatedSalaryComponents> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.type) query.set("type", params.type);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedSalaryComponents>(`/salary-components${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getSalaryComponentOptions(
  token: string,
  companyId?: string
): Promise<SalaryComponentOption[]> {
  return apiFetch<SalaryComponentOption[]>("/salary-components/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function getSalaryComponent(
  token: string,
  id: string,
  companyId?: string
): Promise<SalaryComponent> {
  return apiFetch<SalaryComponent>(`/salary-components/${id}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createSalaryComponent(
  token: string,
  data: {
    companyId: string;
    name: string;
    code: string;
    type: SalaryComponentType;
    calculationType: SalaryComponentCalculationType;
    percentageOf?: SalaryComponentPercentageOf;
    taxable: boolean;
  }
): Promise<SalaryComponent> {
  return apiFetch<SalaryComponent>("/salary-components", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}

export async function updateSalaryComponent(
  token: string,
  id: string,
  data: {
    name?: string;
    code?: string;
    type?: SalaryComponentType;
    calculationType?: SalaryComponentCalculationType;
    percentageOf?: SalaryComponentPercentageOf;
    taxable?: boolean;
  },
  companyId?: string
): Promise<SalaryComponent> {
  return apiFetch<SalaryComponent>(`/salary-components/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function deleteSalaryComponent(
  token: string,
  id: string,
  companyId?: string
): Promise<null> {
  return apiFetch<null>(`/salary-components/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Salary Structures (Payroll module) ---

export interface SalaryStructureComponent {
  salaryComponentId: string;
  name: string;
  type: SalaryComponentType;
  calculationType: SalaryComponentCalculationType;
  percentageOf: SalaryComponentPercentageOf | null;
  // A percentage number, e.g. 40 for 40% — not a fraction.
  value: number;
  isBasicComponent: boolean;
  includeInPfWage: boolean;
}

export interface SalaryStructure {
  id: string;
  companyId: string;
  name: string;
  description: string | null;
  components: SalaryStructureComponent[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedSalaryStructures {
  items: SalaryStructure[];
  total: number;
  page: number;
  limit: number;
}

export interface SalaryStructureOption {
  id: string;
  name: string;
}

// Input shape for creating/replacing a structure's components — exactly one
// entry may have isBasicComponent: true; any number may have
// includeInPfWage: true. See PATCH's doc comment below: it replaces the
// whole array wholesale, no partial merge.
export interface SalaryStructureComponentInput {
  salaryComponentId: string;
  value: number;
  isBasicComponent?: boolean;
  includeInPfWage?: boolean;
}

export async function listSalaryStructures(
  token: string,
  params: { search?: string; companyId?: string; page?: number; limit?: number } = {}
): Promise<PaginatedSalaryStructures> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedSalaryStructures>(`/salary-structures${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getSalaryStructureOptions(
  token: string,
  companyId?: string
): Promise<SalaryStructureOption[]> {
  return apiFetch<SalaryStructureOption[]>("/salary-structures/options", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function getSalaryStructure(
  token: string,
  id: string,
  companyId?: string
): Promise<SalaryStructure> {
  return apiFetch<SalaryStructure>(`/salary-structures/${id}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function createSalaryStructure(
  token: string,
  data: {
    companyId: string;
    name: string;
    description?: string;
    components: SalaryStructureComponentInput[];
  }
): Promise<SalaryStructure> {
  return apiFetch<SalaryStructure>("/salary-structures", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}

/**
 * PATCH replaces the whole `components` array wholesale — there's no partial
 * merge on the backend, so the edit form must always resend every component
 * (not just the ones that changed).
 */
export async function updateSalaryStructure(
  token: string,
  id: string,
  data: {
    name?: string;
    description?: string;
    components?: SalaryStructureComponentInput[];
  },
  companyId?: string
): Promise<SalaryStructure> {
  return apiFetch<SalaryStructure>(`/salary-structures/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function deleteSalaryStructure(
  token: string,
  id: string,
  companyId?: string
): Promise<null> {
  return apiFetch<null>(`/salary-structures/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Employee Salary Assignments (Payroll module) ---
// One row per (membership, effective period) — the currently open one has
// effectiveTo: null. Creating a new assignment auto-closes the previous open
// one; backdating before the currently-open assignment's effectiveFrom is
// rejected (409).

export type SalaryAnchorBase = "grossEarnings" | "basic" | "ctc";

export interface EmployeeSalaryAssignment {
  id: string;
  companyId: string;
  membershipId: string;
  salaryStructureId: string;
  anchorBase: SalaryAnchorBase;
  anchorAmountMinorUnits: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  createdAt: string;
  updatedAt: string;
}

export async function listEmployeeSalaryAssignments(
  token: string,
  params: { membershipId?: string; companyId?: string } = {}
): Promise<EmployeeSalaryAssignment[]> {
  const query = new URLSearchParams();
  if (params.membershipId) query.set("membershipId", params.membershipId);
  const qs = query.toString();
  return apiFetch<EmployeeSalaryAssignment[]>(`/employee-salary-assignments${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function createEmployeeSalaryAssignment(
  token: string,
  data: {
    companyId: string;
    membershipId: string;
    salaryStructureId: string;
    anchorBase: SalaryAnchorBase;
    anchorAmountMinorUnits: number;
    effectiveFrom: string;
    effectiveTo?: null;
  }
): Promise<EmployeeSalaryAssignment> {
  return apiFetch<EmployeeSalaryAssignment>("/employee-salary-assignments", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}

/** Deleting an open-ended (effectiveTo: null) assignment reopens its predecessor. */
export async function deleteEmployeeSalaryAssignment(
  token: string,
  id: string,
  companyId?: string
): Promise<null> {
  return apiFetch<null>(`/employee-salary-assignments/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Payroll Runs (Payroll module) ---

export type PayrollRunStatus = "draft" | "calculated" | "approved" | "released";

export interface PayrollLineItemComponentAmount {
  componentId: string;
  name: string;
  amountMinorUnits: number;
  sourceAdjustmentId?: string;
  taxable?: boolean;
}

export interface PayrollRunLineItem {
  membershipId: string;
  salaryStructureId: string;
  earnings: PayrollLineItemComponentAmount[];
  deductions: PayrollLineItemComponentAmount[];
  grossEarningsMinorUnits: number;
  totalDeductionsMinorUnits: number;
  netPayMinorUnits: number;
}

export interface PayrollRunSkippedMembership {
  membershipId: string;
  reason: string;
}

export interface PayrollRun {
  id: string;
  companyId: string;
  // "YYYY-MM"
  yearMonth: string;
  status: PayrollRunStatus;
  lineItems: PayrollRunLineItem[];
  skippedMemberships: PayrollRunSkippedMembership[];
  calculatedAt: string | null;
  approvedAt: string | null;
  approvedBy: string | null;
  releasedAt: string | null;
  releasedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedPayrollRuns {
  items: PayrollRun[];
  total: number;
  page: number;
  limit: number;
}

export interface PayrollRunHistoryEntry {
  id: string;
  yearMonth: string;
  status: PayrollRunStatus;
  totalGrossEarningsMinorUnits: number;
  totalDeductionsMinorUnits: number;
  totalNetPayMinorUnits: number;
  employeeCount: number;
}

export async function listPayrollRuns(
  token: string,
  params: {
    companyId?: string;
    status?: PayrollRunStatus;
    yearMonth?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedPayrollRuns> {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.yearMonth) query.set("yearMonth", params.yearMonth);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedPayrollRuns>(`/payroll-runs${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

/** GET /payroll-runs/history — named distinctly from listPayrollRuns since it returns a flat summary array, not a paginated PayrollRun[] list. */
export async function getPayrollRunHistory(
  token: string,
  params: { companyId?: string; fromYearMonth?: string; toYearMonth?: string } = {}
): Promise<PayrollRunHistoryEntry[]> {
  const query = new URLSearchParams();
  if (params.fromYearMonth) query.set("fromYearMonth", params.fromYearMonth);
  if (params.toYearMonth) query.set("toYearMonth", params.toYearMonth);
  const qs = query.toString();
  return apiFetch<PayrollRunHistoryEntry[]>(`/payroll-runs/history${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

export async function getPayrollRun(
  token: string,
  id: string,
  companyId?: string
): Promise<PayrollRun> {
  return apiFetch<PayrollRun>(`/payroll-runs/${id}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

/** 409 if a run for that period already exists in any status. */
export async function createPayrollRun(
  token: string,
  data: { companyId: string; yearMonth: string }
): Promise<PayrollRun> {
  return apiFetch<PayrollRun>("/payroll-runs", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}

/** 409 if already approved/released. */
export async function calculatePayrollRun(
  token: string,
  id: string,
  companyId?: string
): Promise<PayrollRun> {
  return apiFetch<PayrollRun>(`/payroll-runs/${id}/calculate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

/** Only valid from "calculated". */
export async function approvePayrollRun(
  token: string,
  id: string,
  companyId?: string
): Promise<PayrollRun> {
  return apiFetch<PayrollRun>(`/payroll-runs/${id}/approve`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

/** Only valid from "approved", back to "calculated". 409 if "released" (terminal). */
export async function revertPayrollRun(
  token: string,
  id: string,
  companyId?: string
): Promise<PayrollRun> {
  return apiFetch<PayrollRun>(`/payroll-runs/${id}/revert`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

/** Only valid from "approved". */
export async function releasePayrollRun(
  token: string,
  id: string,
  companyId?: string
): Promise<PayrollRun> {
  return apiFetch<PayrollRun>(`/payroll-runs/${id}/release`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

/** Only valid from "draft". */
export async function deletePayrollRun(
  token: string,
  id: string,
  companyId?: string
): Promise<null> {
  return apiFetch<null>(`/payroll-runs/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Payslips (nested under Payroll Runs) ---
// GET /payroll-runs/:runId/payslips/:membershipId returns a binary PDF, not
// JSON — that one is NOT wrapped here, it goes through the Route Handler
// proxy pattern instead (see app/api/payroll-runs/[id]/payslips/[membershipId]/route.ts),
// same reasoning as employee-documents' download route.

export interface PayslipListEntry {
  membershipId: string;
  employeeName: string;
  netPayMinorUnits: number;
  pdfPath: string;
}

/** 409 if the run isn't "released". */
export async function listPayslips(
  token: string,
  runId: string,
  companyId?: string
): Promise<PayslipListEntry[]> {
  return apiFetch<PayslipListEntry[]>(`/payroll-runs/${runId}/payslips`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Payroll Adjustments ---
// Ad-hoc bonuses/incentives/reimbursements/deductions layered onto a
// membership's payroll for a specific period, folded into that period's run
// at calculate time. Mutations are all rejected (409) once that period's run
// is already approved/released.

export type PayrollAdjustmentType = "bonus" | "incentive" | "reimbursement" | "deduction";

export interface PayrollAdjustment {
  id: string;
  companyId: string;
  membershipId: string;
  // "YYYY-MM"
  yearMonth: string;
  type: PayrollAdjustmentType;
  label: string;
  amountMinorUnits: number;
  taxable: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedPayrollAdjustments {
  items: PayrollAdjustment[];
  total: number;
  page: number;
  limit: number;
}

export async function listPayrollAdjustments(
  token: string,
  params: {
    companyId?: string;
    membershipId?: string;
    yearMonth?: string;
    page?: number;
    limit?: number;
  } = {}
): Promise<PaginatedPayrollAdjustments> {
  const query = new URLSearchParams();
  if (params.membershipId) query.set("membershipId", params.membershipId);
  if (params.yearMonth) query.set("yearMonth", params.yearMonth);
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const qs = query.toString();
  return apiFetch<PaginatedPayrollAdjustments>(`/payroll-adjustments${qs ? `?${qs}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

/** 409 if that period's run is already approved/released. */
export async function createPayrollAdjustment(
  token: string,
  data: {
    companyId: string;
    membershipId: string;
    yearMonth: string;
    type: PayrollAdjustmentType;
    label: string;
    amountMinorUnits: number;
    taxable: boolean;
  }
): Promise<PayrollAdjustment> {
  return apiFetch<PayrollAdjustment>("/payroll-adjustments", {
    method: "POST",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}

/** 409 if that period's run is already approved/released. */
export async function updatePayrollAdjustment(
  token: string,
  id: string,
  data: {
    type?: PayrollAdjustmentType;
    label?: string;
    amountMinorUnits?: number;
    taxable?: boolean;
  },
  companyId?: string
): Promise<PayrollAdjustment> {
  return apiFetch<PayrollAdjustment>(`/payroll-adjustments/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

/** 409 if that period's run is already approved/released. */
export async function deletePayrollAdjustment(
  token: string,
  id: string,
  companyId?: string
): Promise<null> {
  return apiFetch<null>(`/payroll-adjustments/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

// --- Statutory Settings ---
// Reuses the existing generic settings API (listModuleSettings/writeSetting
// above, from Phase 5b) rather than duplicating a payroll-specific settings
// wrapper — call listModuleSettings(token, { module: "statutory_settings",
// companyId }) and writeSetting(token, key, { companyId, scope: "company",
// value, effectiveFrom }), exactly like every other settings module already
// does.

// --- Attendance Devices (biometric integration, Phase 2) ---
// See apis/docs/ATTENDANCE_DEVICE_INTEGRATION.md for the architecture. The
// device registry and enrollment mappings are gated on `attendance_devices.*`;
// importing punch data is gated on `attendance.import`.

export type DeviceProviderKey =
  | "csv_generic"
  | "essl_etimetracklite"
  | "essl_adms"
  | "zkteco_agent";
export type DeviceInOutStrategy = "derive" | "device_state";

export interface AttendanceDevice {
  id: string;
  companyId: string;
  name: string;
  providerKey: DeviceProviderKey;
  serialNumber: string | null;
  /** Last 4 chars only — the plaintext token is returned exactly once, at create/rotate. */
  tokenLast4: string | null;
  tokenIssuedAt: string | null;
  hasToken: boolean;
  timezone: string;
  departmentId: string | null;
  inOutStrategy: DeviceInOutStrategy;
  debounceSeconds: number;
  isActive: boolean;
  lastSeenAt: string | null;
  lastPunchAt: string | null;
  clockDriftSeconds: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface DeviceEnrollment {
  id: string;
  companyId: string;
  deviceId: string | null;
  enrollmentId: string;
  membershipId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  note: string | null;
  createdAt: string;
}

export interface UnmappedEnrollment {
  enrollmentId: string;
  deviceId: string;
  count: number;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface DeviceSyncRun {
  id: string;
  companyId: string;
  deviceId: string | null;
  providerKey: string;
  direction: "push" | "pull" | "file";
  status: "running" | "completed" | "failed";
  receivedCount: number;
  acceptedCount: number;
  duplicateCount: number;
  unmappedCount: number;
  rejectedCount: number;
  startedAt: string;
  completedAt: string | null;
  error: string | null;
  createdAt: string;
}

export interface PunchImportResult {
  syncRunId: string;
  received: number;
  accepted: number;
  duplicate: number;
  /** Dropped as a double-tap and NEVER stored — distinct from `duplicate`. */
  debounced: number;
  unmapped: number;
  rejected: number;
  issues: { line: number; reason: string }[];
  issueCount: number;
  attendanceRowsTouched: number;
}

export async function listAttendanceDevices(
  token: string,
  params: { companyId?: string; activeOnly?: boolean } = {}
): Promise<AttendanceDevice[]> {
  const qs = new URLSearchParams();
  if (params.activeOnly) qs.set("activeOnly", "true");
  const query = qs.toString();
  return apiFetch<AttendanceDevice[]>(`/attendance-devices${query ? `?${query}` : ""}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

/** The `token` in the response is the plaintext device credential — shown once, never retrievable again. */
export async function createAttendanceDevice(
  token: string,
  data: {
    companyId?: string;
    name: string;
    providerKey: DeviceProviderKey;
    serialNumber?: string;
    timezone: string;
    departmentId?: string | null;
    inOutStrategy?: DeviceInOutStrategy;
    debounceSeconds?: number;
  }
): Promise<{ device: AttendanceDevice; token: string }> {
  return apiFetch<{ device: AttendanceDevice; token: string }>("/attendance-devices", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
    body: JSON.stringify(data),
  });
}

export async function updateAttendanceDevice(
  token: string,
  id: string,
  data: {
    companyId?: string;
    name?: string;
    serialNumber?: string | null;
    timezone?: string;
    departmentId?: string | null;
    inOutStrategy?: DeviceInOutStrategy;
    debounceSeconds?: number;
    isActive?: boolean;
  }
): Promise<AttendanceDevice> {
  return apiFetch<AttendanceDevice>(`/attendance-devices/${id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
    body: JSON.stringify(data),
  });
}

export async function rotateAttendanceDeviceToken(
  token: string,
  id: string,
  companyId?: string
): Promise<{ device: AttendanceDevice; token: string }> {
  return apiFetch<{ device: AttendanceDevice; token: string }>(`/attendance-devices/${id}/rotate-token`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
    body: JSON.stringify({ companyId }),
  });
}

/** Deactivates rather than deleting — historical punches reference the device. */
export async function deactivateAttendanceDevice(
  token: string,
  id: string,
  companyId?: string
): Promise<AttendanceDevice> {
  return apiFetch<AttendanceDevice>(`/attendance-devices/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

export async function listUnmappedEnrollments(
  token: string,
  companyId?: string
): Promise<UnmappedEnrollment[]> {
  return apiFetch<UnmappedEnrollment[]>("/attendance-devices/unmapped", {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
  });
}

/** One row of the company-wide mapping list, with employee and device names joined on. */
export interface DeviceEnrollmentListItem {
  id: string;
  companyId: string;
  deviceId: string | null;
  enrollmentId: string;
  membershipId: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  note: string | null;
  employeeName: string | null;
  employeeEmail: string | null;
  employeeCode: string | null;
  /** Null means the mapping applies to every device at this company. */
  deviceName: string | null;
  isActive: boolean;
}

export async function listDeviceEnrollments(
  token: string,
  params: {
    companyId?: string;
    search?: string;
    activeOnly?: boolean;
    page?: number;
    limit?: number;
  }
): Promise<{
  items: DeviceEnrollmentListItem[];
  total: number;
  page: number;
  limit: number;
}> {
  const query = new URLSearchParams();
  if (params.search) query.set("search", params.search);
  if (params.activeOnly) query.set("activeOnly", "true");
  if (params.page) query.set("page", String(params.page));
  if (params.limit) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return apiFetch(`/attendance-devices/enrollments${suffix}`, {
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) },
  });
}

/**
 * Maps an enrollment id to an employee. `requeuedPunches` is how many
 * previously-parked punches this rescued — the number worth showing the user,
 * since it's the whole point of the review queue.
 */
export async function createDeviceEnrollment(
  token: string,
  data: {
    companyId?: string;
    deviceId?: string | null;
    enrollmentId: string;
    membershipId: string;
    effectiveFrom?: string;
    effectiveTo?: string | null;
    note?: string | null;
  }
): Promise<{ enrollment: DeviceEnrollment; requeuedPunches: number }> {
  return apiFetch<{ enrollment: DeviceEnrollment; requeuedPunches: number }>(
    "/attendance-devices/enrollments",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
      body: JSON.stringify(data),
    }
  );
}

export async function listEnrollmentsForMembership(
  token: string,
  membershipId: string,
  companyId?: string
): Promise<DeviceEnrollment[]> {
  return apiFetch<DeviceEnrollment[]>(
    `/attendance-devices/enrollments/membership/${membershipId}`,
    { headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) } }
  );
}

export async function endDeviceEnrollment(
  token: string,
  id: string,
  effectiveTo: string,
  companyId?: string
): Promise<DeviceEnrollment> {
  return apiFetch<DeviceEnrollment>(`/attendance-devices/enrollments/${id}/end`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(companyId) },
    body: JSON.stringify({ effectiveTo, companyId }),
  });
}

/** Multipart — vendor exports arrive as .csv/.txt/.dat with inconsistent MIME types, so no type restriction. */
export async function importPunchFile(
  token: string,
  data: {
    deviceId: string;
    companyId?: string;
    dayFirstDates?: boolean;
    /** Which value of the export's own company column belongs to this tenant. */
    companyFilter?: string;
  },
  file: File
): Promise<PunchImportResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("deviceId", data.deviceId);
  if (data.companyId) form.append("companyId", data.companyId);
  form.append("dayFirstDates", data.dayFirstDates === false ? "false" : "true");
  if (data.companyFilter) form.append("companyFilter", data.companyFilter);
  return apiFetchForm<PunchImportResult>("/attendance-devices/import", {
    method: "POST",
    body: form,
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}

export async function listDeviceSyncRuns(
  token: string,
  params: {
    companyId?: string;
    deviceId?: string;
    status?: "running" | "completed" | "failed";
    page?: number;
    limit?: number;
  } = {}
): Promise<{ items: DeviceSyncRun[]; total: number; page: number; limit: number }> {
  const qs = new URLSearchParams();
  if (params.deviceId) qs.set("deviceId", params.deviceId);
  if (params.status) qs.set("status", params.status);
  if (params.page) qs.set("page", String(params.page));
  if (params.limit) qs.set("limit", String(params.limit));
  const query = qs.toString();
  return apiFetch<{ items: DeviceSyncRun[]; total: number; page: number; limit: number }>(
    `/attendance-devices/sync-runs${query ? `?${query}` : ""}`,
    { headers: { Authorization: `Bearer ${token}`, ...companyHeader(params.companyId) } }
  );
}

/** Re-derives attendance from stored raw punches. The recovery tool for a misconfigured device. */
export async function replayDeviceAttendance(
  token: string,
  data: { companyId?: string; membershipId: string; from: string; to: string }
): Promise<{ datesProcessed: number; datesSkipped: number }> {
  return apiFetch<{ datesProcessed: number; datesSkipped: number }>("/attendance-devices/replay", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
    body: JSON.stringify(data),
  });
}

// --- Bulk enrollment mapping import ---

export type MappingRowStatus =
  | "ready"
  | "already_mapped"
  | "conflict"
  | "ambiguous"
  | "not_found"
  | "inactive";

export interface ClassifiedMappingRow {
  line: number;
  enrollmentId: string;
  identifier: string;
  matchBy: "email" | "employeeCode" | "name";
  status: MappingRowStatus;
  membershipId: string | null;
  matchedName: string | null;
  detail: string;
}

export interface EnrollmentImportResult {
  matchBy: "email" | "employeeCode" | "name" | null;
  /** true when nothing was written — this was a preview. */
  dryRun: boolean;
  rows: ClassifiedMappingRow[];
  summary: Record<MappingRowStatus, number>;
  parseIssues: { line: number; reason: string }[];
  applied: number;
  requeuedPunches: number;
}

/**
 * Bulk-maps enrollment IDs to employees from an exported list.
 *
 * Always call with `dryRun: true` first and show the operator the classified
 * rows. The same file is re-uploaded to apply — the server deliberately does not
 * accept previewed rows back, because that would mean trusting the browser to
 * say whose payslip a punch lands on.
 */
export type EmployeeRowStatus =
  | "ready"
  | "already_exists"
  | "invalid_email"
  | "duplicate_email_in_file"
  | "duplicate_code_in_file"
  | "code_taken"
  | "unknown_department";

export interface EmployeeImportResult {
  summary: {
    total: number;
    ready: number;
    alreadyExists: number;
    invalidEmail: number;
    duplicateEmailInFile: number;
    duplicateCodeInFile: number;
    codeTaken: number;
    unknownDepartment: number;
  };
  rows: {
    line: number;
    email: string;
    name: string;
    employeeCode: string | null;
    departmentName: string | null;
    status: EmployeeRowStatus;
    detail: string | null;
  }[];
  rowCount: number;
  issues: { line: number; reason: string }[];
  issueCount: number;
  columnsFound: {
    employeeCode: boolean;
    department: boolean;
    joiningDate: boolean;
    nameFromParts: boolean;
  };
  /** Present only on an apply (dryRun=false) response. */
  created?: number;
  failed?: { line: number; email: string; reason: string }[];
}

/** Multipart. Defaults to a dry run at the API, but this always sends the flag explicitly. */
export async function importEmployees(
  token: string,
  data: { companyId?: string; dryRun: boolean },
  file: File
): Promise<EmployeeImportResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("dryRun", data.dryRun ? "true" : "false");
  if (data.companyId) form.append("companyId", data.companyId);
  return apiFetchForm<EmployeeImportResult>("/company-memberships/import", {
    method: "POST",
    body: form,
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}

export async function importEnrollmentMappings(
  token: string,
  data: { companyId?: string; deviceId?: string | null; dryRun: boolean },
  file: File
): Promise<EnrollmentImportResult> {
  const form = new FormData();
  form.append("file", file);
  form.append("dryRun", data.dryRun ? "true" : "false");
  if (data.companyId) form.append("companyId", data.companyId);
  if (data.deviceId) form.append("deviceId", data.deviceId);
  return apiFetchForm<EnrollmentImportResult>("/attendance-devices/enrollments/import", {
    method: "POST",
    body: form,
    headers: { Authorization: `Bearer ${token}`, ...companyHeader(data.companyId) },
  });
}
