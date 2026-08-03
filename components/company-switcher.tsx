"use client"

import * as React from "react"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { ChevronsUpDownIcon, Building2Icon } from "lucide-react"

// Minimal shape this component actually needs — a full `Company` (address,
// prefix, emailDomain, etc.) for the Super Admin's "every company" list, or
// the lighter `SessionMembership`-derived shape (companyId/companyName only,
// no logoUrl) for a regular employee's "companies I belong to" list. Keeping
// this decoupled from `Company` is what lets both callers share one component.
export interface CompanySwitcherOption {
  id: string
  name: string
  logoUrl?: string | null
}

// Global "which company is the sidebar switcher on" selector. The selection
// itself lives in Zustand state (lib/stores/company-context-store.ts), not
// the URL — pages that are company-scoped (companies-table.tsx,
// employees-table.tsx) each subscribe to that store directly and react to
// changes themselves, so switching company here doesn't need to know or
// care which page is currently open.
export function CompanySwitcher({
  companies,
  initialCompanyId,
  allowAllCompanies = true,
}: {
  companies: CompanySwitcherOption[]
  // Cookie-derived (see lib/company-cookie.ts, app/dashboard/layout.tsx),
  // synchronously known on the very first render/reload. The Zustand store
  // below only becomes trustworthy once `hasHydrated` flips to `true` — its
  // encrypted-localStorage read is asynchronous, so trusting it immediately
  // would render "All Companies" for a moment on every reload, then jump to
  // the real selection once hydration finishes. Using this prop until then
  // is the same fix already applied to components/employees-table.tsx.
  initialCompanyId?: string
  // Super Admins get a real "All Companies" (unscoped) view — every backend
  // list endpoint already supports `companyId: undefined` for them. A
  // regular employee has no such unscoped mode (resolveTargetCompanyId
  // forces them onto exactly one companyId — see
  // company-membership.service.ts), so for them "no selection yet" isn't a
  // valid resting state; it just means their access hasn't been pointed at
  // one of their companies yet, which this component fixes by force-picking
  // the first one instead of ever offering "All Companies" as a choice.
  allowAllCompanies?: boolean
}) {
  const hasHydrated = useCompanyContextStore((state) => state.hasHydrated)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  const setSelectedCompanyId = useCompanyContextStore((state) => state.setSelectedCompanyId)
  const selectedCompanyId = useActiveCompanyId(initialCompanyId)
  // Looked up from the `companies` prop (already fully loaded server-side —
  // see app/dashboard/layout.tsx) rather than persisted itself, so there's
  // no risk of a stale cached name/logo drifting from the source of truth.
  const activeCompany = companies.find((c) => c.id === selectedCompanyId) ?? null

  const selectCompany = (companyId: string | null) => {
    setSelectedCompanyId(companyId)
  }

  // Non-Super-Admin employees always need a company selected — if hydration
  // has finished and nothing's selected (or the stored selection doesn't
  // match any company this employee currently belongs to, e.g. they were
  // removed from it), default onto the first membership rather than leaving
  // them stuck on an unscoped/invalid selection with no way to fix it short
  // of manually opening this menu.
  React.useEffect(() => {
    if (allowAllCompanies) return
    if (!hasHydrated) return
    if (companies.length === 0) return
    const stillValid = companies.some((c) => c.id === storeCompanyId)
    if (!stillValid) {
      setSelectedCompanyId(companies[0].id)
    }
  }, [allowAllCompanies, hasHydrated, companies, storeCompanyId, setSelectedCompanyId])

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="data-open:bg-sidebar-accent data-open:text-sidebar-accent-foreground"
              />
            }
          >
            <Avatar className="rounded-md">
              {activeCompany ? (
                <AvatarImage src={activeCompany.logoUrl ?? undefined} alt={activeCompany.name} />
              ) : null}
              <AvatarFallback className="rounded-md">
                <Building2Icon className="size-4" />
              </AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-medium">
                {activeCompany ? activeCompany.name : "All Companies"}
              </span>
            </div>
            <ChevronsUpDownIcon className="ml-auto" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-64" align="start" sideOffset={4}>
            <DropdownMenuGroup>
              <DropdownMenuLabel className="text-xs text-muted-foreground">
                Companies
              </DropdownMenuLabel>
              {allowAllCompanies && (
                <DropdownMenuItem onClick={() => selectCompany(null)} className="gap-2 p-2">
                  <div className="flex size-6 items-center justify-center shrink-0">
                    <Building2Icon className="size-4" />
                  </div>
                  All Companies
                </DropdownMenuItem>
              )}
              {allowAllCompanies && companies.length > 0 && <DropdownMenuSeparator />}
              {companies.map((company) => (
                <DropdownMenuItem
                  key={company.id}
                  onClick={() => selectCompany(company.id)}
                  className="gap-2 p-2"
                >
                  <Avatar className="size-6 rounded-md">
                    <AvatarImage src={company.logoUrl ?? undefined} alt={company.name} />
                    <AvatarFallback className="rounded-md text-xs">
                      {company.name.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {company.name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
