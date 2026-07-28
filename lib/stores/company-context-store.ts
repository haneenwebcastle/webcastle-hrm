import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

import type { Company } from "@/lib/api"
import { encryptedLocalStorage } from "@/lib/crypto/encrypted-storage"

interface CompanyContextState {
  selectedCompany: Company | null
  setSelectedCompany: (company: Company | null) => void
}

// Global "which company is the sidebar switcher currently on" state —
// deliberately not in the URL (see company-switcher.tsx). Persisted so the
// selection survives a reload; `null` means "All Companies".
export const useCompanyContextStore = create<CompanyContextState>()(
  persist(
    (set) => ({
      selectedCompany: null,
      setSelectedCompany: (company) => set({ selectedCompany: company }),
    }),
    {
      name: "webcastle:company-context",
      storage: createJSONStorage(() => encryptedLocalStorage),
    }
  )
)
