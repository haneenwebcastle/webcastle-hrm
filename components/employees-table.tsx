"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { CompanyMembershipWithEmployee } from "@/lib/api"
import { deleteMembershipAction, setMembershipLifecycleAction } from "@/app/dashboard/employees/actions"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { useConfirm } from "@/components/providers/confirm-provider"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { rolesListQueryOptions } from "@/lib/queries/roles"
import { membershipKeys, membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { SearchInput } from "@/components/search-input"
import { EmployeeCompanySheet } from "@/components/employee-company-sheet"
import { EmployeeDirectPermissionsSheet } from "@/components/employee-direct-permissions-sheet"
import { EmployeeEffectivePermissionsSheet } from "@/components/employee-effective-permissions-sheet"
import { EmployeeFormSheet } from "@/components/employee-form-sheet"
import { EmployeeRoleSheet } from "@/components/employee-role-sheet"

interface EmployeesTableProps {
  initialSearch: string
  // Cookie-derived (see lib/company-cookie.ts), synchronously known on the
  // very first render — unlike the Zustand store below, which only becomes
  // trustworthy once its encrypted-localStorage rehydration finishes (see
  // `hasHydrated`). Used as the query-scoping value until that happens, so
  // the first client render's query key matches what the server prefetched
  // and there's no flash of a different company's (or the unfiltered) list.
  initialCompanyId?: string
  currentEmployeeId: string
  isSuperAdmin: boolean
  canCreate: boolean
  canEdit: boolean
  canAssign: boolean
  canManageDirect: boolean
  canDelete: boolean
}

const LIFECYCLE_OPTIONS: { value: "active" | "inactive" | "offboarded"; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "offboarded", label: "Offboarded" },
]

export function EmployeesTable({
  initialSearch,
  initialCompanyId,
  currentEmployeeId,
  isSuperAdmin,
  canCreate,
  canEdit,
  canAssign,
  canManageDirect,
  canDelete,
}: EmployeesTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const hasHydrated = useCompanyContextStore((state) => state.hasHydrated)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  const [formState, setFormState] = React.useState<
    | { mode: "create"; initialEmail?: string }
    | { mode: "edit"; employee: { id: string; name: string } }
    | null
  >(null)
  const [roleSheetMembership, setRoleSheetMembership] = React.useState<CompanyMembershipWithEmployee | null>(
    null
  )
  const [companySheetTarget, setCompanySheetTarget] = React.useState<
    { employeeId: string; employeeName: string; employeeEmail: string } | null
  >(null)
  const [directSheetMembership, setDirectSheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)
  const [effectiveSheetMembership, setEffectiveSheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  // Before the store finishes rehydrating, trust the server/cookie-derived
  // prop (matches what was prefetched); once it has, the live store value
  // takes over so switching companies mid-session updates instantly.
  const companyId = hasHydrated ? (storeCompanyId ?? undefined) : initialCompanyId
  const listParams = { search: urlSearch, companyId, page, limit: 20 }
  // Only meaningful for a Super Admin (the switcher itself, and the "all
  // companies" list needed to resolve its display name, only render/fetch
  // for them) — see app-sidebar.tsx.
  const { data: companiesData } = useQuery({
    ...companiesListQueryOptions({ limit: 100 }),
    enabled: isSuperAdmin,
  })
  const selectedCompanyName = companiesData?.items.find((c) => c.id === companyId)?.name

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...membershipsListQueryOptions(listParams),
    // Only bridge with the previous page's data when this is a pagination
    // step within the *same* scope (same company/search). When the scope
    // itself changes — most commonly the Super Admin switching companies via
    // the sidebar — showing the old company's rows while the new (possibly
    // empty) result loads reads as "these are this company's employees,"
    // which is actively misleading rather than a helpful no-flash
    // transition. In that case we fall through to the plain loading state
    // instead of `keepPreviousData`.
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })
  // Every role for the *currently selected company* (not just this page's
  // memberships' roles) — needed to feed the assign-role/create-employee
  // pickers and the effective-permissions approximation. Company-scoped
  // since each company now has its own independent Company Admin/HR
  // Manager/Manager/Employee (see role.mongoose.ts) — offering another
  // company's roles in a picker here would let someone assign a role that
  // isn't even valid at this company (assertRoleAssignable would reject it
  // server-side, but there's no reason to let the picker offer it at all).
  // Same queryKey the Roles page itself uses when scoped to this company, so
  // this is a cache hit whenever that page has been visited this session for
  // the same company, not a second network round trip.
  const { data: rolesData } = useQuery(rolesListQueryOptions({ limit: 100, companyId }))
  // Memoized (not `rolesData?.items ?? []` inline) so the columns useMemo
  // below — which lists `roles` as a dependency — gets a referentially
  // stable array whenever `rolesData` itself hasn't changed, instead of a
  // new `[]` every render while `rolesData` is still loading.
  const roles = React.useMemo(() => rolesData?.items ?? [], [rolesData])

  const lifecycleMutation = useMutation({
    mutationFn: (params: { id: string; status: "active" | "inactive" | "offboarded"; companyId: string }) =>
      setMembershipLifecycleAction(params.id, params.status, params.companyId),
  })
  const deleteMembershipMutation = useMutation({
    mutationFn: (params: { id: string; companyId: string }) =>
      deleteMembershipAction(params.id, params.companyId),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/employees?${next.toString()}`)
  }

  // companyId above already comes straight from the store (once hydrated),
  // so switching companies via the sidebar re-derives `listParams` and
  // `useQuery` refetches on its own — no URL involvement needed. The only
  // thing still worth doing here is resetting pagination back to page 1 so
  // switching companies mid-way through page 3 of company A doesn't leave
  // you looking at an out-of-range page of company B.
  const prevCompanyIdRef = React.useRef(companyId)
  React.useEffect(() => {
    if (!hasHydrated || prevCompanyIdRef.current === companyId) return
    prevCompanyIdRef.current = companyId
    if (page !== 1) pushParams({ page: undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, hasHydrated])

  const handleSetLifecycle = React.useCallback(
    async (membership: CompanyMembershipWithEmployee, status: "active" | "inactive" | "offboarded") => {
      if (status === membership.lifecycleStatus) return
      const result = await lifecycleMutation.mutateAsync({
        id: membership.id,
        status,
        companyId: membership.companyId,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${membership.employeeName} is now ${status} at this company`)
      await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lifecycleMutation]
  )

  const handleRemoveMembership = React.useCallback(
    async (membership: CompanyMembershipWithEmployee) => {
      const confirmed = await confirm({
        title: `Remove ${membership.employeeName} from this company?`,
        description:
          "This deletes only this one membership — their account and any other companies' memberships are unaffected. This can't be undone.",
        confirmLabel: "Remove",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMembershipMutation.mutateAsync({
        id: membership.id,
        companyId: membership.companyId,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${membership.employeeName} removed from this company`)
      await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMembershipMutation]
  )

  const columns = React.useMemo<ColumnDef<CompanyMembershipWithEmployee>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar>
              <AvatarImage src={row.original.employeeAvatarUrl ?? undefined} alt={row.original.employeeName} />
              <AvatarFallback>{row.original.employeeName.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col">
              <span className="font-medium">
                {row.original.employeeName}
                {row.original.employeeId === currentEmployeeId && (
                  <span className="ml-2 text-xs text-muted-foreground">(you)</span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">{row.original.employeeEmail}</span>
            </div>
          </div>
        ),
      },
      {
        id: "role",
        header: "Role",
        cell: ({ row }) => {
          // employeeIsSuperAdmin is a global platform flag (see
          // employee.mongoose.ts), independent of this row's own roleId — a
          // Super Admin routinely has no role at a given company (they don't
          // need one to act there), so this badge has to be checked
          // separately from "does this membership have a role," not nested
          // inside it, or a Super Admin with no company role silently shows
          // as "No role" with nothing to tell them apart from someone who
          // genuinely has no access at all.
          if (!row.original.roleName) {
            return row.original.employeeIsSuperAdmin ? (
              <Badge>Super Admin</Badge>
            ) : (
              <span className="text-muted-foreground">No role</span>
            )
          }
          return (
            <div className="flex items-center gap-2">
              <span>{row.original.roleName}</span>
              {row.original.employeeIsSuperAdmin && <Badge>Super Admin</Badge>}
            </div>
          )
        },
      },
      {
        id: "employeeCode",
        header: "Employee code",
        cell: ({ row }) =>
          row.original.employeeCode ?? <span className="text-muted-foreground">—</span>,
      },
      {
        id: "directOverrides",
        header: "Direct overrides",
        cell: ({ row }) =>
          row.original.directPermissionsCount > 0 ? (
            <Badge variant="outline">{row.original.directPermissionsCount}</Badge>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => {
          const status = row.original.lifecycleStatus
          return (
            <Badge
              variant={status === "active" ? "default" : status === "inactive" ? "secondary" : "destructive"}
            >
              {status}
            </Badge>
          )
        },
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const membership = row.original
          const role = membership.roleId ? roles.find((r) => r.id === membership.roleId) : null
          const isSelf = membership.employeeId === currentEmployeeId
          return (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Open menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => setEffectiveSheetMembership(membership)}>
                  View effective permissions
                </DropdownMenuItem>
                {canEdit && (
                  <DropdownMenuItem
                    onClick={() =>
                      setFormState({
                        mode: "edit",
                        employee: { id: membership.employeeId, name: membership.employeeName },
                      })
                    }
                  >
                    Edit name
                  </DropdownMenuItem>
                )}
                {canAssign && (
                  <DropdownMenuItem
                    disabled={isSelf && role?.isSuperAdmin === true}
                    onClick={() => setRoleSheetMembership(membership)}
                  >
                    Assign role
                  </DropdownMenuItem>
                )}
                {canAssign && isSuperAdmin && (
                  <DropdownMenuItem
                    onClick={() =>
                      setCompanySheetTarget({
                        employeeId: membership.employeeId,
                        employeeName: membership.employeeName,
                        employeeEmail: membership.employeeEmail,
                      })
                    }
                  >
                    Manage companies
                  </DropdownMenuItem>
                )}
                {canManageDirect && (
                  <DropdownMenuItem onClick={() => setDirectSheetMembership(membership)}>
                    Direct permissions
                  </DropdownMenuItem>
                )}
                {canEdit && (
                  <DropdownMenuSub>
                    <DropdownMenuSubTrigger disabled={isSelf}>Set status</DropdownMenuSubTrigger>
                    <DropdownMenuSubContent>
                      {LIFECYCLE_OPTIONS.map((option) => (
                        <DropdownMenuItem
                          key={option.value}
                          disabled={option.value === membership.lifecycleStatus}
                          onClick={() => void handleSetLifecycle(membership, option.value)}
                        >
                          {option.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuSubContent>
                  </DropdownMenuSub>
                )}
                {canDelete && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={isSelf}
                      onClick={() => void handleRemoveMembership(membership)}
                    >
                      Remove membership
                    </DropdownMenuItem>
                  </>
                )}
                {/* TODO: deleting the underlying Employee identity
                    (DELETE /employees/:id) is deliberately not offered here
                    — it's a rarer, more destructive action than removing one
                    membership, and belongs on a future "manage this
                    person's account" screen instead. */}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
    ],
    [
      roles,
      currentEmployeeId,
      canEdit,
      canAssign,
      canManageDirect,
      canDelete,
      isSuperAdmin,
      handleSetLifecycle,
      handleRemoveMembership,
    ]
  )

  const items = data?.items ?? []
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load employees: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {isSuperAdmin && (
        <div className="text-sm text-muted-foreground">
          Showing employees for:{" "}
          <span className="font-medium text-foreground">{selectedCompanyName ?? "…"}</span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SearchInput
          initialValue={initialSearch}
          placeholder="Search by name or email"
          aria-label="Search employees"
        />
        {canCreate && (
          <Button size="sm" onClick={() => setFormState({ mode: "create" })}>
            <PlusIcon data-icon="inline-start" />
            Add Employee
          </Button>
        )}
      </div>

      <div
        className={`overflow-hidden rounded-lg border transition-opacity ${
          isFetching && !isPending ? "opacity-60" : ""
        }`}
      >
        <Table>
          <TableHeader className="bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  No employees found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Page {data?.page ?? page} of {totalPages} ({total} total)
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => pushParams({ page: String(page - 1) })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => pushParams({ page: String(page + 1) })}
          >
            Next
          </Button>
        </div>
      </div>

      {formState && (
        <EmployeeFormSheet
          mode={formState.mode}
          employee={formState.mode === "edit" ? formState.employee : undefined}
          roles={roles}
          companyId={companyId}
          initialEmail={formState.mode === "create" ? formState.initialEmail : undefined}
          onOpenChange={(open) => {
            if (!open) setFormState(null)
          }}
        />
      )}

      {roleSheetMembership && (
        <EmployeeRoleSheet
          membership={roleSheetMembership}
          roles={roles}
          onOpenChange={(open) => {
            if (!open) setRoleSheetMembership(null)
          }}
        />
      )}

      {companySheetTarget && (
        <EmployeeCompanySheet
          employeeId={companySheetTarget.employeeId}
          employeeName={companySheetTarget.employeeName}
          onOpenChange={(open) => {
            if (!open) setCompanySheetTarget(null)
          }}
          onAddToCompany={() => {
            setFormState({ mode: "create", initialEmail: companySheetTarget.employeeEmail })
            setCompanySheetTarget(null)
          }}
        />
      )}

      {directSheetMembership && (
        <EmployeeDirectPermissionsSheet
          membership={directSheetMembership}
          onOpenChange={(open) => {
            if (!open) setDirectSheetMembership(null)
          }}
        />
      )}

      {effectiveSheetMembership && (
        <EmployeeEffectivePermissionsSheet
          membership={effectiveSheetMembership}
          roles={roles}
          onOpenChange={(open) => {
            if (!open) setEffectiveSheetMembership(null)
          }}
        />
      )}
    </div>
  )
}
