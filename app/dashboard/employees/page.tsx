import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"
import { EmployeesTable } from "@/components/employees-table"
import { SiteHeader } from "@/components/site-header"
import { getSelectedCompanyIdFromCookies } from "@/lib/company-cookie"
import { getQueryClient } from "@/lib/query-client"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { permissionsGroupedQueryOptions } from "@/lib/queries/permissions"
import { rolesListQueryOptions } from "@/lib/queries/roles"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { departmentKeys } from "@/lib/queries/departments"
import { jobPositionKeys } from "@/lib/queries/job-positions"
import { jobRoleKeys } from "@/lib/queries/job-roles"
import { getDepartmentOptionsQuery } from "@/app/dashboard/departments/actions"
import { getJobPositionOptionsQuery } from "@/app/dashboard/job-positions/actions"
import { getJobRoleOptionsQuery } from "@/app/dashboard/job-roles/actions"
import { slugify } from "@/lib/slug"
import { getCurrentUser } from "@/lib/session"

export default async function EmployeesPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string
    page?: string
    department?: string
    position?: string
    role?: string
    status?: "active" | "inactive" | "offboarded"
  }>
}) {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }
  if (!user.isSuperAdmin && !user.permissions.includes("employees.view")) {
    redirect("/dashboard")
  }

  const params = await searchParams
  const page = params.page ? Number(params.page) : 1
  // Which company is a per-Super-Admin sidebar preference, not a page
  // filter — deliberately sourced from a cookie rather than the URL (no
  // raw Mongo ObjectId in the address bar, and no non-superadmin able to
  // smuggle another company's id through a query string). Reading it here,
  // server-side, is what lets the very first render prefetch the correctly
  // scoped list — see lib/company-cookie.ts for the full rationale.
  const companyId = user.isSuperAdmin ? await getSelectedCompanyIdFromCookies() : undefined

  // A Super Admin has no company of their own — the API requires an
  // explicit companyId from them (see company-membership.service.ts's
  // resolveTargetCompanyId) and rejects the request with 400 otherwise. Same
  // cookie + initialCompanyId handoff pattern as /dashboard/settings and
  // /dashboard/audit-log: a non-superadmin's own company is applied
  // server-side regardless of this value, so this empty state only ever
  // shows for a Super Admin who hasn't picked a company yet.
  if (user.isSuperAdmin && !companyId) {
    return (
      <>
        <SiteHeader title="Employees" />
        <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
          <p className="text-sm text-muted-foreground">
            Select a company from the switcher above to view and manage its employees.
          </p>
        </div>
      </>
    )
  }

  const queryClient = getQueryClient()

  // Employee directory filters (task #67) — the URL holds *slugs*
  // (`department`/`position`/`role`), never the underlying Mongo ObjectIds
  // (see components/employees-table.tsx's comment on why). The membership
  // list query itself still needs the real ids to filter server-side, so
  // they're resolved here the same way the client does: fetch each options
  // list, find the entry whose slugified path/name matches the URL slug.
  // Fetching directly (not via queryClient.prefetchQuery) means the data is
  // already in hand to also seed the cache below via setQueryData — one
  // network call each, not two — and to resolve the *next* filter down the
  // chain (department -> position -> role), each of which depends on the
  // previous one's resolved id.
  const departmentOptions = await getDepartmentOptionsQuery(companyId)
  queryClient.setQueryData(departmentKeys.options(companyId), departmentOptions)
  const departmentId = params.department
    ? departmentOptions.find((o) => slugify(o.path) === params.department)?.id
    : undefined

  const jobPositionOptions = await getJobPositionOptionsQuery(companyId, departmentId)
  queryClient.setQueryData(jobPositionKeys.options(companyId, departmentId), jobPositionOptions)
  const jobPositionId = params.position
    ? jobPositionOptions.find((p) => slugify(p.name) === params.position)?.id
    : undefined

  const jobRoleOptions = await getJobRoleOptionsQuery(companyId, jobPositionId)
  queryClient.setQueryData(jobRoleKeys.options(companyId, jobPositionId), jobRoleOptions)
  const jobRoleId = params.role
    ? jobRoleOptions.find((r) => slugify(r.name) === params.role)?.id
    : undefined

  // Prefetched server-side here for the same reason search/page already
  // are: so the client's very first render asks for exactly what the
  // server already fetched (same queryKey), and there's no refetch flash
  // even for a shared/bookmarked filtered link.
  const listParams = {
    search: params.search,
    companyId,
    page,
    limit: 20,
    departmentId,
    jobPositionId,
    jobRoleId,
    lifecycleStatus: params.status,
  }

  await Promise.all([
    queryClient.prefetchQuery(membershipsListQueryOptions(listParams)),
    // Every role at this company, not just the current page's worth —
    // EmployeesTable needs the full set to populate the assign-role/
    // create-employee pickers. Scoped by companyId for the same reason
    // membershipsListQueryOptions above is — see role.mongoose.ts.
    queryClient.prefetchQuery(rolesListQueryOptions({ limit: 100, companyId })),
    queryClient.prefetchQuery(permissionsGroupedQueryOptions()),
    ...(user.isSuperAdmin
      ? [queryClient.prefetchQuery(companiesListQueryOptions({ limit: 100 }))]
      : []),
  ])

  const canCreate = user.isSuperAdmin || user.permissions.includes("employees.create")
  const canEdit = user.isSuperAdmin || user.permissions.includes("employees.edit")
  const canAssign = user.isSuperAdmin || user.permissions.includes("employees.assign")
  const canManageDirect = user.isSuperAdmin || user.permissions.includes("employees.edit")
  const canDelete = user.isSuperAdmin || user.permissions.includes("employees.delete")
  // Documents (task #68) reuse the pre-existing, previously-unused
  // "documents" permission module key — see employee-document.routes.ts's
  // comment — rather than employees.* keys, since a company may want to
  // grant/withhold document access independently of general employee edit
  // rights (e.g. an HR assistant who can view profiles but not ID proofs).
  const canViewDocuments = user.isSuperAdmin || user.permissions.includes("documents.view")
  const canUploadDocuments = user.isSuperAdmin || user.permissions.includes("documents.create")
  const canDeleteDocuments = user.isSuperAdmin || user.permissions.includes("documents.delete")
  // Shift & Schedule (task #166/#167/#168) — gated on "shifts.assign" since
  // it's the same permission that already governs assigning a shift to an
  // employee at all (see module-registry.ts's "shifts" entry); viewing the
  // derived schedule inside the sheet only needs "shifts.view", which every
  // "shifts.assign" holder also implicitly benefits from having the sheet
  // open for.
  const canManageShifts = user.isSuperAdmin || user.permissions.includes("shifts.assign")
  // Salary assignment (Payroll module, task #16) — gated on the
  // SalaryStructure catalog's own module keys, not employees.*: "assign" is
  // its own action on that module (same convention as shifts.assign/
  // work_types.assign — see
  // employee-salary-assignment.routes.ts's header comment), so a role can
  // view/reassign employees' salary structures independently of general
  // employee edit rights.
  const canViewSalary = user.isSuperAdmin || user.permissions.includes("salary_structures.view")
  const canManageSalary = user.isSuperAdmin || user.permissions.includes("salary_structures.assign")

  return (
    <>
      <SiteHeader title="Employees" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <EmployeesTable
            initialSearch={params.search ?? ""}
            initialCompanyId={companyId}
            currentEmployeeId={user.id}
            isSuperAdmin={user.isSuperAdmin}
            canCreate={canCreate}
            canEdit={canEdit}
            canAssign={canAssign}
            canManageDirect={canManageDirect}
            canDelete={canDelete}
            canViewDocuments={canViewDocuments}
            canUploadDocuments={canUploadDocuments}
            canDeleteDocuments={canDeleteDocuments}
            canManageShifts={canManageShifts}
            canViewSalary={canViewSalary}
            canManageSalary={canManageSalary}
          />
        </HydrationBoundary>
      </div>
    </>
  )
}
