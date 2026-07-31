"use client"

import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

import { COMPANY_COOKIE_NAME } from "@/lib/constants/company-cookie"
import { encryptedLocalStorage } from "@/lib/crypto/encrypted-storage"

const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365 // 1 year

// Mirrors the selection into a plain (unencrypted, non-httpOnly) cookie so
// the *server* can read it synchronously on the next request — see
// lib/company-cookie.ts. This is what lets app/dashboard/employees/page.tsx
// prefetch the correctly-scoped query on first render instead of always
// starting from "all companies" and correcting itself client-side a moment
// later.
function writeCompanyCookie(companyId: string | null) {
  if (typeof document === "undefined") return
  if (companyId) {
    document.cookie = `${COMPANY_COOKIE_NAME}=${companyId}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; samesite=lax`
  } else {
    document.cookie = `${COMPANY_COOKIE_NAME}=; path=/; max-age=0; samesite=lax`
  }
}

interface CompanyContextState {
  selectedCompanyId: string | null
  // Zustand's `persist` reads the encrypted localStorage entry
  // asynchronously, so `selectedCompanyId` is only trustworthy once this
  // flips to `true`. Consumers that need a value on the very first render
  // (before that promise resolves) should fall back to a server-provided
  // prop (derived from the cookie) instead of reading `selectedCompanyId`
  // directly — see components/employees-table.tsx.
  hasHydrated: boolean
  setSelectedCompanyId: (companyId: string | null) => void
  _setHasHydrated: (value: boolean) => void
}

// Global "which company is the sidebar switcher currently on" state —
// deliberately not in the URL (see company-switcher.tsx and
// lib/company-cookie.ts for why). Persisted to localStorage so the
// selection survives a reload *for the client*, and mirrored into a cookie
// so it also survives a reload *for the server*. `null` means "All Companies".
export const useCompanyContextStore = create<CompanyContextState>()(
  persist(
    (set) => ({
      selectedCompanyId: null,
      hasHydrated: false,
      setSelectedCompanyId: (companyId) => {
        writeCompanyCookie(companyId)
        set({ selectedCompanyId: companyId })
      },
      _setHasHydrated: (value) => set({ hasHydrated: value }),
    }),
    {
      name: "webcastle:company-context",
      storage: createJSONStorage(() => encryptedLocalStorage),
      onRehydrateStorage: () => (state) => {
        state?._setHasHydrated(true)
      },
    }
  )
)
