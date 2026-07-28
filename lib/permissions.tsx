"use client"

import * as React from "react"

interface PermissionContextValue {
  isSuperAdmin: boolean
  permissions: Set<string>
}

const PermissionContext = React.createContext<PermissionContextValue | null>(null)

/**
 * Bootstraps client-side permission checks from the same effective
 * permission set the API already computed for the signed-in user (see
 * lib/session.ts's SessionUser — populated from /auth/me). This does not
 * re-implement the RBAC priority order (Super Admin > direct > role > deny)
 * on the client; it just holds the server's already-resolved answer and
 * lets components ask "is this key in it."
 *
 * Mount once near the root of the authenticated app (see
 * app/dashboard/layout.tsx) — every page/component under it can then use
 * usePermission()/HasPermission/etc. without re-fetching anything.
 */
export function PermissionProvider({
  isSuperAdmin,
  permissions,
  children,
}: {
  isSuperAdmin: boolean
  permissions: string[]
  children: React.ReactNode
}) {
  const value = React.useMemo<PermissionContextValue>(
    () => ({ isSuperAdmin, permissions: new Set(permissions) }),
    [isSuperAdmin, permissions]
  )

  return <PermissionContext.Provider value={value}>{children}</PermissionContext.Provider>
}

function usePermissionContext(): PermissionContextValue {
  const ctx = React.useContext(PermissionContext)
  if (!ctx) {
    throw new Error(
      "usePermission (or HasPermission/HasAnyPermission/HasAllPermissions) was used outside a <PermissionProvider>"
    )
  }
  return ctx
}

export interface UsePermissionResult {
  isSuperAdmin: boolean
  has: (key: string) => boolean
  hasAny: (keys: string[]) => boolean
  hasAll: (keys: string[]) => boolean
}

/**
 * The one place permission checks happen — every other permission-gated
 * component in this app (HasPermission and friends, sidebar nav filtering,
 * page-level guards) is built on this hook. Never hardcode
 * `user.role === "..."` or a raw permission-key comparison anywhere else;
 * route it through here so there's exactly one place that understands "Super
 * Admin bypasses everything."
 */
export function usePermission(): UsePermissionResult {
  const { isSuperAdmin, permissions } = usePermissionContext()

  return React.useMemo<UsePermissionResult>(
    () => ({
      isSuperAdmin,
      has: (key) => isSuperAdmin || permissions.has(key),
      hasAny: (keys) => isSuperAdmin || keys.some((key) => permissions.has(key)),
      hasAll: (keys) => isSuperAdmin || keys.every((key) => permissions.has(key)),
    }),
    [isSuperAdmin, permissions]
  )
}

interface HasPermissionProps {
  permission: string
  fallback?: React.ReactNode
  children: React.ReactNode
}

/** Renders `children` only if the signed-in user has this exact permission key. */
export function HasPermission({ permission, fallback = null, children }: HasPermissionProps) {
  const { has } = usePermission()
  return has(permission) ? <>{children}</> : <>{fallback}</>
}

interface HasAnyPermissionProps {
  permissions: string[]
  fallback?: React.ReactNode
  children: React.ReactNode
}

/** Renders `children` if the user has at least one of these permission keys. */
export function HasAnyPermission({ permissions, fallback = null, children }: HasAnyPermissionProps) {
  const { hasAny } = usePermission()
  return hasAny(permissions) ? <>{children}</> : <>{fallback}</>
}

interface HasAllPermissionsProps {
  permissions: string[]
  fallback?: React.ReactNode
  children: React.ReactNode
}

/** Renders `children` only if the user has every one of these permission keys. */
export function HasAllPermissions({ permissions, fallback = null, children }: HasAllPermissionsProps) {
  const { hasAll } = usePermission()
  return hasAll(permissions) ? <>{children}</> : <>{fallback}</>
}
