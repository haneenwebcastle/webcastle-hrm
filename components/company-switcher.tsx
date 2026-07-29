"use client"

import type { Company } from "@/lib/api"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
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

// Global "which company is the sidebar switcher on" selector. The selection
// itself lives in Zustand state (lib/stores/company-context-store.ts), not
// the URL — pages that are company-scoped (companies-table.tsx,
// users-table.tsx) each subscribe to that store directly and react to
// changes themselves, so switching company here doesn't need to know or
// care which page is currently open.
export function CompanySwitcher({
  companies,
  initialCompanyId,
}: {
  companies: Company[]
  // Cookie-derived (see lib/company-cookie.ts, app/dashboard/layout.tsx),
  // synchronously known on the very first render/reload. The Zustand store
  // below only becomes trustworthy once `hasHydrated` flips to `true` — its
  // encrypted-localStorage read is asynchronous, so trusting it immediately
  // would render "All Companies" for a moment on every reload, then jump to
  // the real selection once hydration finishes. Using this prop until then
  // is the same fix already applied to components/users-table.tsx.
  initialCompanyId?: string
}) {
  const hasHydrated = useCompanyContextStore((state) => state.hasHydrated)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  const setSelectedCompanyId = useCompanyContextStore((state) => state.setSelectedCompanyId)
  const selectedCompanyId = hasHydrated ? (storeCompanyId ?? undefined) : initialCompanyId
  // Looked up from the `companies` prop (already fully loaded server-side —
  // see app/dashboard/layout.tsx) rather than persisted itself, so there's
  // no risk of a stale cached name/logo drifting from the source of truth.
  const activeCompany = companies.find((c) => c.id === selectedCompanyId) ?? null

  const selectCompany = (companyId: string | null) => {
    setSelectedCompanyId(companyId)
  }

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
              <DropdownMenuItem onClick={() => selectCompany(null)} className="gap-2 p-2">
                <div className="flex size-6 items-center justify-center shrink-0">
                  <Building2Icon className="size-4" />
                </div>
                All Companies
              </DropdownMenuItem>
              {companies.length > 0 && <DropdownMenuSeparator />}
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
