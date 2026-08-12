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
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useConfirm } from "@/components/providers/confirm-provider"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { rolesListQueryOptions } from "@/lib/queries/roles"
import { membershipKeys, membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { jobPositionOptionsQueryOptions } from "@/lib/queries/job-positions"
import { jobRoleOptionsQueryOptions } from "@/lib/queries/job-roles"
import { slugify } from "@/lib/slug"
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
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
import { EmployeeOrgSheet } from "@/components/employee-org-sheet"
import { EmployeeProfileSheet } from "@/components/employee-profile-sheet"
import { EmployeeDocumentsSheet } from "@/components/employee-documents-sheet"
import { EmployeeShiftSheet } from "@/components/employee-shift-sheet"
import { EmployeeSalarySheet } from "@/components/employee-salary-sheet"
import { EmployeeBankDetailsSheet } from "@/components/employee-bank-details-sheet"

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
  canViewDocuments: boolean
  canUploadDocuments: boolean
  canDeleteDocuments: boolean
  canManageShifts: boolean
  canViewSalary: boolean
  canManageSalary: boolean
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
  canViewDocuments,
  canUploadDocuments,
  canDeleteDocuments,
  canManageShifts,
  canViewSalary,
  canManageSalary,
}: EmployeesTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [formState, setFormState] = React.useState<
    | { mode: "create"; initialEmail?: string }
    | { mode: "edit"; employee: { id: string; name: string } }
    | null
  >(null)
  const [roleSheetMembership, setRoleSheetMembership] = React.useState<CompanyMembershipWithEmployee | null>(
    null
  )
  const [orgSheetMembership, setOrgSheetMembership] = React.useState<CompanyMembershipWithEmployee | null>(
    null
  )
  const [profileSheetMembership, setProfileSheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)
  const [documentsSheetMembership, setDocumentsSheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)
  const [shiftSheetMembership, setShiftSheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)
  const [salarySheetMembership, setSalarySheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)
  const [bankDetailsSheetMembership, setBankDetailsSheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)
  const [companySheetTarget, setCompanySheetTarget] = React.useState<
    { employeeId: string; employeeName: string; employeeEmail: string } | null
  >(null)
  const [directSheetMembership, setDirectSheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)
  const [effectiveSheetMembership, setEffectiveSheetMembership] =
    React.useState<CompanyMembershipWithEmployee | null>(null)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  // Employee directory filters (task #67) — plain URL query params, but
  // holding *slugs* (`department`/`position`/`role`), never the underlying
  // Mongo ObjectIds. Unlike `companyId` (kept out of the URL entirely,
  // because it's the tenant-scoping value — see
  // app/dashboard/employees/page.tsx's comment), these filters narrow
  // *within* the already-resolved company and are safe as ids in principle
  // (a foreign id would just yield zero rows, never another tenant's data —
  // see company-membership.model.ts's listMemberships). The reason they're
  // slugs and not raw ids anyway is purely cosmetic/UX: a shareable link
  // reading `?department=engineering-developers` is legible; one reading
  // `?departmentId=6a6c448cfd50c3a81a330b69` is not. See lib/slug.ts for how
  // the slug is derived and why it's collision-safe in practice.
  const departmentSlug = searchParams.get("department") ?? undefined
  const jobPositionSlug = searchParams.get("position") ?? undefined
  const jobRoleSlug = searchParams.get("role") ?? undefined
  const lifecycleStatus =
    (searchParams.get("status") as "active" | "inactive" | "offboarded" | null) ?? undefined
  // Before the store finishes rehydrating, trust the server/cookie-derived
  // prop (matches what was prefetched); once it has, the live store value
  // takes over so switching companies mid-session updates instantly.
  const companyId = useActiveCompanyId(initialCompanyId)

  // Filter dropdown option lists — same company-scoped options queries the
  // employee org sheet already uses (departmentOptionsQueryOptions etc.), so
  // this is a cache hit if that sheet was opened this session, and (for the
  // very first render) already seeded via app/dashboard/employees/page.tsx's
  // server-side prefetch. Job position options are scoped to the currently
  // resolved department filter (or every position at the company when none
  // is chosen); job role options are likewise scoped to the resolved job
  // position filter. These have to be fetched, and the slugs above resolved
  // to real ids below, *before* `listParams` is built — the membership list
  // query itself needs the real ids, not the slugs, to filter server-side.
  const { data: departmentOptions = [] } = useQuery(departmentOptionsQueryOptions(companyId))
  // A department's `path` is unique per company (siblings can't share a
  // name under the same parent — see department.mongoose.ts), so matching
  // the URL slug against `slugify(o.path)` reliably finds at most one
  // department. If the slug doesn't match anything (a stale/broken link,
  // or the department was renamed/deleted since it was shared),
  // `departmentId` is simply `undefined` — the filter falls back to "all
  // departments" rather than erroring.
  const departmentId = departmentSlug
    ? departmentOptions.find((o) => slugify(o.path) === departmentSlug)?.id
    : undefined
  const { data: jobPositionOptions = [] } = useQuery(
    jobPositionOptionsQueryOptions(companyId, departmentId)
  )
  const jobPositionId = jobPositionSlug
    ? jobPositionOptions.find((p) => slugify(p.name) === jobPositionSlug)?.id
    : undefined
  const { data: jobRoleOptions = [] } = useQuery(jobRoleOptionsQueryOptions(companyId, jobPositionId))
  const jobRoleId = jobRoleSlug
    ? jobRoleOptions.find((r) => slugify(r.name) === jobRoleSlug)?.id
    : undefined

  const listParams = {
    search: urlSearch,
    companyId,
    page,
    limit: 20,
    departmentId,
    jobPositionId,
    jobRoleId,
    lifecycleStatus,
  }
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

  // Base UI's Select can't resolve the trigger's label from a value alone
  // until a matching entry exists in its `items` array (see
  // employee-org-sheet.tsx's identical comment, and task #20's original fix
  // for this same bug) — otherwise it falls back to rendering the raw
  // value string (a slug here, not an id, but still worth guarding: a
  // shared link's slug can arrive before its options have loaded). Injecting
  // a "Loading…" placeholder entry for that gap keeps the trigger legible
  // until the real option arrives and takes its place.
  const departmentSelectItems = React.useMemo(() => {
    const items = [
      { label: "All departments", value: "all" },
      ...departmentOptions.map((o) => ({ label: o.path, value: slugify(o.path) })),
    ]
    if (departmentSlug && !items.some((item) => item.value === departmentSlug)) {
      items.push({ label: "Loading…", value: departmentSlug })
    }
    return items
  }, [departmentOptions, departmentSlug])
  const jobPositionSelectItems = React.useMemo(() => {
    const items = [
      { label: "All job positions", value: "all" },
      ...jobPositionOptions.map((p) => ({ label: p.name, value: slugify(p.name) })),
    ]
    if (jobPositionSlug && !items.some((item) => item.value === jobPositionSlug)) {
      items.push({ label: "Loading…", value: jobPositionSlug })
    }
    return items
  }, [jobPositionOptions, jobPositionSlug])
  const jobRoleSelectItems = React.useMemo(() => {
    const items = [
      { label: "All job roles", value: "all" },
      ...jobRoleOptions.map((r) => ({ label: r.name, value: slugify(r.name) })),
    ]
    if (jobRoleSlug && !items.some((item) => item.value === jobRoleSlug)) {
      items.push({ label: "Loading…", value: jobRoleSlug })
    }
    return items
  }, [jobRoleOptions, jobRoleSlug])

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

  // Each filter change resets pagination to page 1 (a stale page number from
  // a wider result set would otherwise land out of range on a narrower
  // filtered one) and, for department/job position, clears whatever
  // narrower filter was selected under it in the URL too — same
  // cascading-clear reasoning as employee-org-sheet.tsx's
  // handleDepartmentChange: a job position filter picked under the old
  // department is almost never valid under a new one (or "all departments").
  const handleDepartmentFilterChange = (value: string | undefined) => {
    pushParams({ department: value, position: undefined, role: undefined, page: undefined })
  }
  const handleJobPositionFilterChange = (value: string | undefined) => {
    pushParams({ position: value, role: undefined, page: undefined })
  }
  const handleJobRoleFilterChange = (value: string | undefined) => {
    pushParams({ role: value, page: undefined })
  }
  const handleStatusFilterChange = (value: string | undefined) => {
    pushParams({ status: value, page: undefined })
  }

  // companyId above already comes straight from the store (once hydrated),
  // so switching companies via the sidebar re-derives `listParams` and
  // `useQuery` refetches on its own — no URL involvement needed. Besides
  // resetting pagination back to page 1 (so switching companies mid-way
  // through page 3 of company A doesn't leave you looking at an
  // out-of-range page of company B), this also clears the department/job
  // position/job role filters from the URL — those slugs are scoped to one
  // company, so carrying them over to a newly selected company would
  // silently resolve to nothing (the same slug text won't match any
  // department at a different company).
  const prevCompanyIdRef = React.useRef(companyId)
  React.useEffect(() => {
    if (prevCompanyIdRef.current === companyId) return
    prevCompanyIdRef.current = companyId
    pushParams({ page: undefined, department: undefined, position: undefined, role: undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId])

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
        id: "department",
        header: "Department",
        cell: ({ row }) => {
          const { departmentName, jobPositionName } = row.original
          if (!departmentName) return <span className="text-muted-foreground">—</span>
          return (
            <div className="flex flex-col">
              <span>{departmentName}</span>
              {jobPositionName && (
                <span className="text-xs text-muted-foreground">{jobPositionName}</span>
              )}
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
                {canEdit && (
                  <DropdownMenuItem onClick={() => setOrgSheetMembership(membership)}>
                    Edit organization
                  </DropdownMenuItem>
                )}
                {canEdit && (
                  <DropdownMenuItem onClick={() => setProfileSheetMembership(membership)}>
                    Edit profile
                  </DropdownMenuItem>
                )}
                {canViewDocuments && (
                  <DropdownMenuItem onClick={() => setDocumentsSheetMembership(membership)}>
                    Documents
                  </DropdownMenuItem>
                )}
                {canManageShifts && (
                  <DropdownMenuItem onClick={() => setShiftSheetMembership(membership)}>
                    Shift & schedule
                  </DropdownMenuItem>
                )}
                {canViewSalary && (
                  <DropdownMenuItem onClick={() => setSalarySheetMembership(membership)}>
                    Salary assignment
                  </DropdownMenuItem>
                )}
                {canEdit && (
                  <DropdownMenuItem onClick={() => setBankDetailsSheetMembership(membership)}>
                    Bank details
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
      canViewDocuments,
      canManageShifts,
      canViewSalary,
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

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={departmentSlug ?? "all"}
          onValueChange={(value) => handleDepartmentFilterChange(!value || value === "all" ? undefined : value)}
          items={departmentSelectItems}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All departments</SelectItem>
            {departmentOptions.map((o) => (
              <SelectItem key={o.id} value={slugify(o.path)}>
                {o.path}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={jobPositionSlug ?? "all"}
          onValueChange={(value) => handleJobPositionFilterChange(!value || value === "all" ? undefined : value)}
          items={jobPositionSelectItems}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All job positions</SelectItem>
            {jobPositionOptions.map((p) => (
              <SelectItem key={p.id} value={slugify(p.name)}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={jobRoleSlug ?? "all"}
          onValueChange={(value) => handleJobRoleFilterChange(!value || value === "all" ? undefined : value)}
          items={jobRoleSelectItems}
        >
          <SelectTrigger className="w-[180px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All job roles</SelectItem>
            {jobRoleOptions.map((r) => (
              <SelectItem key={r.id} value={slugify(r.name)}>
                {r.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={lifecycleStatus ?? "all"}
          onValueChange={(value) => handleStatusFilterChange(!value || value === "all" ? undefined : value)}
          items={[{ label: "All statuses", value: "all" }, ...LIFECYCLE_OPTIONS]}
        >
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All statuses</SelectItem>
            {LIFECYCLE_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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

      {orgSheetMembership && (
        <EmployeeOrgSheet
          membership={orgSheetMembership}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setOrgSheetMembership(null)
          }}
        />
      )}

      {profileSheetMembership && (
        <EmployeeProfileSheet
          membership={profileSheetMembership}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setProfileSheetMembership(null)
          }}
        />
      )}

      {documentsSheetMembership && (
        <EmployeeDocumentsSheet
          membership={documentsSheetMembership}
          companyId={companyId}
          canUpload={canUploadDocuments}
          canDelete={canDeleteDocuments}
          onOpenChange={(open) => {
            if (!open) setDocumentsSheetMembership(null)
          }}
        />
      )}

      {shiftSheetMembership && (
        <EmployeeShiftSheet
          membership={shiftSheetMembership}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setShiftSheetMembership(null)
          }}
        />
      )}

      {salarySheetMembership && (
        <EmployeeSalarySheet
          membership={salarySheetMembership}
          companyId={companyId}
          canManage={canManageSalary}
          onOpenChange={(open) => {
            if (!open) setSalarySheetMembership(null)
          }}
        />
      )}

      {bankDetailsSheetMembership && (
        <EmployeeBankDetailsSheet
          membership={bankDetailsSheetMembership}
          companyId={companyId}
          canEdit={canEdit}
          onOpenChange={(open) => {
            if (!open) setBankDetailsSheetMembership(null)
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
