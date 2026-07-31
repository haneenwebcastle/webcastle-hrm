"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { CompanyMembershipWithEmployee } from "@/lib/api"
import { updateMembershipProfileAction } from "@/app/dashboard/employees/actions"
import { membershipKeys, membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { jobPositionOptionsQueryOptions } from "@/lib/queries/job-positions"
import { jobRoleOptionsQueryOptions } from "@/lib/queries/job-roles"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxLoading,
} from "@/components/ui/combobox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"

/**
 * Sets the four org-structure fields CompanyMembership has carried since the
 * Department/Job Position/Job Role modules shipped (task #60/#61) but that
 * had no picker anywhere in the admin UI until now: department, job position
 * (scoped to that department), job role (scoped to that position), and
 * reporting manager (another membership at the same company). Mirrors
 * employee-role-sheet.tsx's shape — one membership-scoped PATCH, invalidate
 * on success.
 */
export function EmployeeOrgSheet({
  membership,
  companyId,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  companyId?: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [departmentId, setDepartmentId] = React.useState<string | null>(membership.departmentId)
  const [jobPositionId, setJobPositionId] = React.useState<string | null>(membership.jobPositionId)
  const [jobRoleId, setJobRoleId] = React.useState<string | null>(membership.jobRoleId)
  const [reportingManagerId, setReportingManagerId] = React.useState<string | null>(
    membership.reportingManagerId
  )
  // The label for the currently-selected manager is already known from the
  // membership's own joined fields (see company-membership.service.ts's
  // joinEmployeeAndRole) — no need to search for it just to display what's
  // already set.
  const [selectedManager, setSelectedManager] = React.useState<{ id: string; label: string } | null>(
    membership.reportingManagerId
      ? { id: membership.reportingManagerId, label: membership.reportingManagerName ?? "Unknown" }
      : null
  )
  const [managerQuery, setManagerQuery] = React.useState("")
  const debouncedManagerQuery = useDebouncedValue(managerQuery, 300)

  const { data: departmentOptions = [] } = useQuery(departmentOptionsQueryOptions(companyId))
  // Job position options are scoped to the currently chosen department (or
  // every position at the company when none is chosen yet) — a position
  // can't be picked before its parent department is, since it always
  // belongs to exactly one.
  const { data: jobPositionOptions = [] } = useQuery(
    jobPositionOptionsQueryOptions(companyId, departmentId ?? undefined)
  )
  const { data: jobRoleOptions = [] } = useQuery(
    jobRoleOptionsQueryOptions(companyId, jobPositionId ?? undefined)
  )
  // Coworkers at the same company, for the reporting-manager picker — server-
  // searched as the admin types (via the shared `search` param the employee
  // directory itself uses) rather than loading everyone into a closed list.
  // A company with a few hundred/thousand employees would otherwise either
  // truncate silently past whatever fixed limit was chosen, or ship the
  // entire directory to the browser on every open — neither scales. Only
  // fires once 2+ characters are typed, same threshold as most large-list
  // search UIs, so opening the picker doesn't immediately fetch an
  // unfiltered "first N employees" page that's rarely who you're looking for.
  const { data: managerSearchData, isFetching: isSearchingManagers } = useQuery({
    ...membershipsListQueryOptions({ companyId, search: debouncedManagerQuery, limit: 20 }),
    enabled: debouncedManagerQuery.trim().length >= 2,
  })
  const managerOptions = (managerSearchData?.items ?? [])
    .filter((m) => m.id !== membership.id)
    .map((m) => ({ id: m.id, label: m.employeeName }))

  const updateMutation = useMutation({
    mutationFn: (data: {
      departmentId?: string | null
      jobPositionId?: string | null
      jobRoleId?: string | null
      reportingManagerId?: string | null
    }) => updateMembershipProfileAction(membership.id, data, companyId),
  })

  const handleDepartmentChange = (value: string | null) => {
    setDepartmentId(value)
    // A position/role picked under the old department is almost never valid
    // under the new one — clear both rather than silently keep a stale,
    // now-mismatched selection the server would reject anyway.
    setJobPositionId(null)
    setJobRoleId(null)
  }

  const handleJobPositionChange = (value: string | null) => {
    setJobPositionId(value)
    setJobRoleId(null)
  }

  const handleSubmit = async () => {
    const result = await updateMutation.mutateAsync({
      departmentId,
      jobPositionId,
      jobRoleId,
      reportingManagerId,
    })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Updated ${membership.employeeName}'s organization details`)
    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Organization — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            Department, job position, job role, and reporting manager at this company.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          <div className="flex flex-col gap-3">
            <Label>Department</Label>
            <Select
              value={departmentId ?? "none"}
              onValueChange={(value) => handleDepartmentChange(value === "none" ? null : value)}
              items={[
                { label: "No department", value: "none" },
                ...departmentOptions.map((o) => ({ label: o.path, value: o.id })),
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No department</SelectItem>
                {departmentOptions.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label>Job position</Label>
            <Select
              value={jobPositionId ?? "none"}
              onValueChange={(value) => handleJobPositionChange(value === "none" ? null : value)}
              items={[
                { label: "No job position", value: "none" },
                ...jobPositionOptions.map((p) => ({ label: p.name, value: p.id })),
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a department first" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No job position</SelectItem>
                {jobPositionOptions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label>Job role</Label>
            <Select
              value={jobRoleId ?? "none"}
              onValueChange={(value) => setJobRoleId(value === "none" ? null : value)}
              items={[
                { label: "No job role", value: "none" },
                ...jobRoleOptions.map((r) => ({ label: r.name, value: r.id })),
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select a job position first" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No job role</SelectItem>
                {jobRoleOptions.map((r) => (
                  <SelectItem key={r.id} value={r.id}>
                    {r.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label>Reporting manager</Label>
            <Combobox
              items={managerOptions}
              // Server already filtered by `search` — re-filtering
              // client-side would just redo the same substring match for no
              // benefit, and would break entirely once the server's search
              // logic (name *or* email, case-insensitive) diverges from
              // whatever simple default AriaCombobox would apply instead.
              filter={null}
              value={selectedManager}
              onValueChange={(item) => {
                setSelectedManager(item)
                setReportingManagerId(item?.id ?? null)
              }}
              onInputValueChange={(value) => setManagerQuery(value)}
              itemToStringLabel={(item) => item?.label ?? ""}
              isItemEqualToValue={(a, b) => a?.id === b?.id}
            >
              <ComboboxInputGroup>
                <ComboboxInput placeholder="Search coworkers by name…" />
                <ComboboxClear />
              </ComboboxInputGroup>
              <ComboboxContent>
                {/* ComboboxEmpty self-gates on "the list has zero items" —
                    rendering more than one at once would stack them, so only
                    the branch matching our own loading/min-length state ever
                    mounts one, and the true "searched, found nothing" case is
                    the only one that actually uses ComboboxEmpty itself. */}
                {isSearchingManagers ? (
                  <ComboboxLoading />
                ) : managerQuery.trim().length < 2 ? (
                  <p className="p-3 text-center text-sm text-muted-foreground">
                    Type at least 2 characters to search
                  </p>
                ) : (
                  <ComboboxEmpty>No matching coworkers found</ComboboxEmpty>
                )}
                {managerOptions.map((item) => (
                  <ComboboxItem key={item.id} value={item}>
                    {item.label}
                  </ComboboxItem>
                ))}
              </ComboboxContent>
            </Combobox>
            {selectedManager && (
              <button
                type="button"
                className="self-start text-xs text-muted-foreground underline-offset-2 hover:underline"
                onClick={() => {
                  setSelectedManager(null)
                  setReportingManagerId(null)
                }}
              >
                Clear reporting manager
              </button>
            )}
          </div>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={() => void handleSubmit()} disabled={updateMutation.isPending}>
            {updateMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
