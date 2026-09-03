"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table"
import { toast } from "sonner"
import { CheckCircle2Icon, UploadIcon } from "lucide-react"

import type { AttendanceDevice, UnmappedEnrollment } from "@/lib/api"
import { createDeviceEnrollmentAction } from "@/app/dashboard/attendance-devices/actions"
import { attendanceDeviceKeys, unmappedEnrollmentsQueryOptions } from "@/lib/queries/attendance-devices"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { EnrollmentImportDialog } from "@/components/enrollment-import-dialog"
import { formatDate } from "@/lib/format-date"

/**
 * The unmapped-punch review queue.
 *
 * This exists because the physical world runs ahead of the database: a new
 * joiner's finger gets enrolled on the machine before HR creates them in the
 * HRM, or an admin reassigns a departed employee's enrollment slot. Those
 * punches are real and must never be dropped — so they're parked here, and
 * resolving one retroactively applies every punch that id already made.
 *
 * Grouped by enrollment id rather than listed punch-by-punch, because the
 * decision an operator makes is "id 47 is Rahib", once — not the same decision
 * forty times.
 */
export function UnmappedPunchesPanel({
  initialCompanyId,
  devices,
  canEdit,
}: {
  initialCompanyId?: string
  devices: AttendanceDevice[]
  canEdit: boolean
}) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const [mapping, setMapping] = React.useState<UnmappedEnrollment | null>(null)
  const [bulkOpen, setBulkOpen] = React.useState(false)

  const { data: unmapped = [], isPending, isFetching, isError, error } = useQuery(
    unmappedEnrollmentsQueryOptions(companyId)
  )

  const deviceName = React.useCallback(
    (deviceId: string) => devices.find((d) => d.id === deviceId)?.name ?? "Unknown device",
    [devices]
  )

  const columns = React.useMemo<ColumnDef<UnmappedEnrollment>[]>(
    () => [
      {
        id: "enrollmentId",
        header: "Enrollment ID",
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <span className="font-medium tabular-nums">{row.original.enrollmentId}</span>
            <span className="text-xs text-muted-foreground">{deviceName(row.original.deviceId)}</span>
          </div>
        ),
      },
      {
        id: "count",
        header: "Punches waiting",
        meta: { align: "right" },
        cell: ({ row }) => (
          <div className="text-right">
            <Badge variant="destructive">{row.original.count}</Badge>
          </div>
        ),
      },
      {
        id: "firstSeenAt",
        header: "First seen",
        cell: ({ row }) => (
          <span className="text-xs">
            {formatDate(row.original.firstSeenAt)}
          </span>
        ),
      },
      {
        id: "lastSeenAt",
        header: "Last seen",
        cell: ({ row }) => (
          <span className="text-xs">{formatDate(row.original.lastSeenAt)}</span>
        ),
      },
      {
        id: "actions",
        meta: { headerClassName: "w-px" },
        cell: ({ row }) =>
          canEdit ? (
            <Button size="sm" onClick={() => setMapping(row.original)}>
              Assign
            </Button>
          ) : null,
      },
    ],
    [canEdit, deviceName]
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: unmapped,
    columns,
    getRowId: (row) => `${row.deviceId}:${row.enrollmentId}`,
    getCoreRowModel: getCoreRowModel(),
  })

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load the review queue: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Have a list from your punch software? Map everyone at once instead of one at a time.
          </p>
          <Button variant="outline" size="sm" onClick={() => setBulkOpen(true)}>
            <UploadIcon data-icon="inline-start" />
            Bulk-map from file
          </Button>
        </div>
      )}

      {!isPending && unmapped.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-center">
          <CheckCircle2Icon className="size-6 text-muted-foreground" />
          <p className="text-sm font-medium">Nothing waiting</p>
          <p className="text-sm text-muted-foreground">
            Every punch received so far has been matched to an employee.
          </p>
        </div>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            These IDs punched in but aren&apos;t linked to anyone yet. Assign each one and their
            attendance will be filled in automatically, including the punches already listed here.
          </p>
          <ResponsiveDataTable
            table={table}
            columns={columns}
            isPending={isPending}
            isFetching={isFetching}
            emptyMessage="Nothing waiting for review."
            mobileCard={{ title: "enrollmentId", subtitle: "count", actions: "actions" }}
          />
        </>
      )}

      {bulkOpen && (
        <EnrollmentImportDialog companyId={companyId} onOpenChange={setBulkOpen} />
      )}

      {mapping && (
        <AssignEnrollmentDialog
          unmapped={mapping}
          companyId={companyId}
          deviceName={deviceName(mapping.deviceId)}
          onOpenChange={(open) => {
            if (!open) setMapping(null)
          }}
        />
      )}
    </div>
  )
}

function AssignEnrollmentDialog({
  unmapped,
  companyId,
  deviceName,
  onOpenChange,
}: {
  unmapped: UnmappedEnrollment
  companyId?: string
  deviceName: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [membershipId, setMembershipId] = React.useState("")
  const [scope, setScope] = React.useState<"device" | "company">("company")
  const [error, setError] = React.useState<string | null>(null)

  // Employee picker. limit is high because this is a closed-list select over one
  // company's staff, and paginating a picker makes "find my colleague" harder
  // than scrolling it.
  const { data: memberships } = useQuery(
    membershipsListQueryOptions({ companyId, limit: 200, page: 1 })
  )
  const employees = React.useMemo(() => memberships?.items ?? [], [memberships])

  const mutation = useMutation({
    mutationFn: () =>
      createDeviceEnrollmentAction({
        companyId,
        // "company" scope stores deviceId: null, which makes the mapping apply
        // to every device — the right default when a client enrolled everyone
        // with the same id on every machine.
        deviceId: scope === "device" ? unmapped.deviceId : null,
        enrollmentId: unmapped.enrollmentId,
        membershipId,
      }),
  })

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!membershipId) {
      setError("Choose which employee this ID belongs to")
      return
    }
    const result = await mutation.mutateAsync()
    if ("error" in result) {
      setError(result.error)
      return
    }
    await queryClient.invalidateQueries({ queryKey: attendanceDeviceKeys.all })
    toast.success(
      result.requeuedPunches > 0
        ? `Linked. ${result.requeuedPunches} punch(es) applied to their attendance.`
        : "Linked successfully"
    )
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Who is enrollment ID {unmapped.enrollmentId}?</DialogTitle>
          <DialogDescription>
            {unmapped.count} punch(es) from {deviceName} are waiting to be attributed.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label>Employee</Label>
            <Select
              value={membershipId}
              onValueChange={(value) => setMembershipId(value ?? "")}
              items={employees.map((m) => ({
                label: `${m.employeeName} (${m.employeeEmail})`,
                value: m.id,
              }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Choose an employee" />
              </SelectTrigger>
              <SelectContent>
                {employees.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.employeeName}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-3">
            <Label>Applies to</Label>
            <Select
              value={scope}
              onValueChange={(value) => setScope(value === "device" ? "device" : "company")}
              items={[
                { label: "All devices at this company", value: "company" },
                { label: `Only ${deviceName}`, value: "device" },
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="company">All devices at this company</SelectItem>
                <SelectItem value="device">Only {deviceName}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Choose &quot;all devices&quot; if this person has the same ID on every machine. Pick a
              single device if IDs differ between machines.
            </p>
          </div>

          <p className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
            If this ID previously belonged to someone who has left, don&apos;t reuse it here — end
            their old mapping first, so their past attendance stays theirs.
          </p>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </form>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={mutation.isPending}>
            {mutation.isPending ? "Linking…" : "Link employee"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
