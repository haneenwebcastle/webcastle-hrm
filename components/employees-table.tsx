"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { EllipsisVerticalIcon, PlusIcon, UploadIcon } from "lucide-react"

import type { CompanyMembershipWithEmployee } from "@/lib/api"
import { deleteMembershipAction } from "@/app/dashboard/employees/actions"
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
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ListToolbar } from "@/components/ui/list-toolbar"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"
import { SearchInput } from "@/components/search-input"
import { EmployeeFormSheet } from "@/components/employee-form-sheet"
import { EmployeeImportDialog } from "@/components/employee-import-dialog"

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
  canDelete,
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
  const [importOpen, setImportOpen] = React.useState(false)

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
  // Drives the badge on ListToolbar's mobile "Filters" button — how many of
  // the four filters are currently narrowing the list.
  const activeFilterCount = [departmentSlug, jobPositionSlug, jobRoleSlug, lifecycleStatus].filter(
    (value) => value !== undefined
  ).length
  const handleClearFilters = () => {
    pushParams({
      department: undefined,
      position: undefined,
      role: undefined,
      status: undefined,
      page: undefined,
    })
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
          const isSelf = membership.employeeId === currentEmployeeId
          return (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Open menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem render={<Link href={`/dashboard/employees/${membership.id}`} />}>
                  View Details
                </DropdownMenuItem>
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
                {/* Every other action that used to live here — edit
                    name/profile/organization, assign role, set status,
                    manage companies, documents, shift & schedule, salary,
                    bank details, direct/effective permissions — now lives on
                    the employee detail page's tabs (see
                    employee-detail-tabs.tsx). Deleting the underlying
                    Employee identity (DELETE /employees/:id) is deliberately
                    not offered anywhere yet — it's a rarer, more destructive
                    action than removing one membership. */}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
    ],
    [currentEmployeeId, canDelete, handleRemoveMembership]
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
      <ListToolbar
        search={
          <SearchInput
            initialValue={initialSearch}
            placeholder="Search by name or email"
            aria-label="Search employees"
          />
        }
        action={
          canCreate && (
            <div className="flex items-center gap-2">
              {/* Secondary to "Add Employee": bulk import is the onboarding
                  path used once when a company is set up, not the everyday one. */}
              <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
                <UploadIcon data-icon="inline-start" />
                Import
              </Button>
              <Button size="sm" onClick={() => setFormState({ mode: "create" })}>
                <PlusIcon data-icon="inline-start" />
                Add Employee
              </Button>
            </div>
          )
        }
        activeFilterCount={activeFilterCount}
        onClearFilters={handleClearFilters}
        filters={
          <>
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
          </>
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No employees found."
        mobileCard={{
          // The employee cell already stacks avatar + name + email, so it is
          // the whole card headline and no subtitle is needed.
          title: "employee",
          actions: "actions",
          // A direct-permission-override count is admin plumbing, only
          // actionable from the employee detail page — noise on a phone.
          hidden: ["directOverrides"],
        }}
      />

      {/* `page` here is the URL param rather than `data?.page`, so Previous /
          Next stay in step with the URL that drives the query even while a
          page transition is still in flight. */}
      <TablePagination
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={(p) => pushParams({ page: String(p) })}
      />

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

      {importOpen && (
        <EmployeeImportDialog companyId={companyId} onOpenChange={setImportOpen} />
      )}
    </div>
  )
}
