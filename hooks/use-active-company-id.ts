"use client"

import { useCompanyContextStore } from "@/lib/stores/company-context-store"

/**
 * The one place every company-scoped component should read "which company
 * is currently active" — supersedes the same three-line snippet copy-pasted
 * across ~20 components (jobs, audit log, email log, employee groups, mail,
 * Employee of the Month, notifications, approvals, departments, job
 * positions/roles, roles, settings, and more), several of which either
 * forgot the `hasHydrated` guard or never passed an `initialCompanyId` at
 * all — both real, previously-shipped bugs (stale/wrong company data
 * flashing before hydration, or after switching companies).
 *
 * `initialCompanyId` should be the server-resolved value (e.g. from
 * `getSelectedCompanyIdFromCookies()` in a Server Component) so the very
 * first render — before the Zustand store finishes rehydrating from
 * encrypted localStorage — still shows the right company instead of
 * "All Companies" for a flash. Once hydrated, the live store value always
 * wins, so switching companies re-scopes immediately without a reload.
 */
export function useActiveCompanyId(initialCompanyId?: string): string | undefined {
  const hasHydrated = useCompanyContextStore((state) => state.hasHydrated)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  return hasHydrated ? (storeCompanyId ?? undefined) : initialCompanyId
}
