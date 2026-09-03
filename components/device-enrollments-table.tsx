"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table"
import { toast } from "sonner"

import type { DeviceEnrollmentListItem } from "@/lib/api"
import { endDeviceEnrollmentAction } from "@/app/dashboard/attendance-devices/actions"
import { attendanceDeviceKeys, deviceEnrollmentsQueryOptions } from "@/lib/queries/attendance-devices"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useConfirm } from "@/components/providers/confirm-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"
import { formatDate } from "@/lib/format-date"

/**
 * The company-wide list of enrollment-ID-to-employee mappings.
 *
 * This screen exists because bulk mapping was previously invisible. The review
 * queue lists only UNMAPPED ids, so after mapping 80 employees there was nowhere
 * showing the 80 mappings — an operator could neither confirm the bulk apply had
 * done what they meant nor find a row to correct. For an operation that decides
 * whose payslip a punch lands on, that's not an acceptable blind spot.
 *
 * Ending a mapping is here rather than deleting it, deliberately: enrollment IDs
 * get reused when someone leaves and their slot is reassigned. Deleting the row
 * would make the departed employee's historical punches resolve to whoever holds
 * the ID now, silently rewriting past attendance. Ending it closes the window and
 * leaves history intact.
 */
const PAGE_SIZE = 50

export function DeviceEnrollmentsTable({
  initialCompanyId,
  canEdit,
}: {
  initialCompanyId?: string
  canEdit: boolean
}) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [search, setSearch] = React.useState("")
  const [activeOnly, setActiveOnly] = React.useState(true)
  const [page, setPage] = React.useState(1)

  // Debounced so typing an enrollment id doesn't fire a request per keystroke.
  const debouncedSearch = useDebouncedValue(search)
  // Reset to page 1 whenever the filter changes — otherwise a search made while
  // on page 3 returns an empty page and looks like "no results".
  React.useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  const { data, isPending, isFetching, isError, error } = useQuery(
    deviceEnrollmentsQueryOptions({
      companyId,
      search: debouncedSearch || undefined,
      activeOnly,
      page,
      limit: PAGE_SIZE,
    })
  )
  const items = React.useMemo(() => data?.items ?? [], [data])

  const endMutation = useMutation({
    mutationFn: (row: DeviceEnrollmentListItem) =>
      // Ends it as of NOW, so punches already recorded keep resolving to this
      // person and anything from here on doesn't.
      endDeviceEnrollmentAction(row.id, new Date().toISOString(), companyId),
  })

  const handleEnd = async (row: DeviceEnrollmentListItem) => {
    const ok = await confirm({
      title: `Stop mapping ID ${row.enrollmentId}?`,
      description: `Punches from ${row.enrollmentId} will no longer be attributed to ${
        row.employeeName ?? "this employee"
      }. Their existing attendance is unaffected — this only applies from now on.`,
      confirmLabel: "Stop mapping",
    })
    if (!ok) return
    const response = await endMutation.mutateAsync(row)
    if ("error" in response) {
      toast.error(response.error)
      return
    }
    await queryClient.invalidateQueries({ queryKey: attendanceDeviceKeys.all })
    toast.success(`ID ${row.enrollmentId} is no longer mapped.`)
  }

  const columns = React.useMemo<ColumnDef<DeviceEnrollmentListItem>[]>(
    () => [
      {
        id: "enrollmentId",
        header: "Enrollment ID",
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <span className="font-medium tabular-nums">{row.original.enrollmentId}</span>
            <span className="text-xs text-muted-foreground">
              {/* Null device means the mapping covers every device at this
                  company, which is the common case and worth stating rather
                  than showing an empty cell. */}
              {row.original.deviceName ?? "All devices"}
            </span>
          </div>
        ),
      },
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <span className="truncate font-medium">
              {row.original.employeeName ?? (
                <span className="text-destructive">Employee removed</span>
              )}
            </span>
            <span className="truncate text-xs text-muted-foreground">
              {row.original.employeeEmail ?? "—"}
              {row.original.employeeCode && ` · ${row.original.employeeCode}`}
            </span>
          </div>
        ),
      },
      {
        id: "effective",
        header: "In force",
        cell: ({ row }) => (
          <span className="text-xs">
            {formatDate(row.original.effectiveFrom)}
            {row.original.effectiveTo
              ? ` – ${formatDate(row.original.effectiveTo)}`
              : " onwards"}
          </span>
        ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.isActive ? "default" : "secondary"}>
            {row.original.isActive ? "Active" : "Ended"}
          </Badge>
        ),
      },
      {
        id: "actions",
        meta: { headerClassName: "w-px" },
        cell: ({ row }) =>
          canEdit && row.original.isActive ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleEnd(row.original)}
              disabled={endMutation.isPending}
            >
              Stop
            </Button>
          ) : null,
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canEdit, endMutation.isPending]
  )

  const table = useReactTable({
    data: items,
    columns,
    getRowId: (row) => row.id,
    getCoreRowModel: getCoreRowModel(),
  })

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load mappings: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const total = data?.total ?? 0

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="enrollment-search">Find an enrollment ID</Label>
          <Input
            id="enrollment-search"
            value={search}
            placeholder="e.g. 335"
            onChange={(e) => setSearch(e.target.value)}
            className="sm:w-64"
          />
          {/* Said plainly because it's a real constraint, not an oversight: a
              contains-match or a search across employee names couldn't use the
              index and would degrade as this table grows. */}
          <p className="text-xs text-muted-foreground">
            Matches the start of the ID. To find someone by name, open their
            employee page.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setActiveOnly((v) => !v)
            setPage(1)
          }}
        >
          {activeOnly ? "Show ended mappings too" : "Show active only"}
        </Button>
      </div>

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage={
          debouncedSearch
            ? `No mapping starts with "${debouncedSearch}".`
            : "No enrollment IDs are mapped yet. Use Bulk-map from file on the Review queue tab."
        }
        mobileCard={{ title: "enrollmentId", subtitle: "employee", actions: "actions" }}
      />

      <TablePagination
        page={page}
        totalPages={Math.max(1, Math.ceil(total / PAGE_SIZE))}
        total={total}
        onPageChange={setPage}
      />
    </div>
  )
}
