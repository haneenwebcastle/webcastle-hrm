"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table"
import { toast } from "sonner"
import { EllipsisVerticalIcon, PlusIcon, UploadIcon } from "lucide-react"

import type { AttendanceDevice } from "@/lib/api"
import {
  deactivateAttendanceDeviceAction,
  rotateAttendanceDeviceTokenAction,
} from "@/app/dashboard/attendance-devices/actions"
import { attendanceDeviceKeys, attendanceDevicesQueryOptions } from "@/lib/queries/attendance-devices"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useNow } from "@/hooks/use-now"
import { useConfirm } from "@/components/providers/confirm-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { ListToolbar } from "@/components/ui/list-toolbar"
import { AttendanceDeviceFormDialog } from "@/components/attendance-device-form-dialog"
import { DeviceTokenDialog } from "@/components/device-token-dialog"
import { PunchImportDialog } from "@/components/punch-import-dialog"
import { formatDate } from "@/lib/format-date"

/**
 * Relative "last seen", because the absolute timestamp isn't the question
 * anyone is asking. The characteristic failure of this whole feature is
 * SILENCE — a device that stopped reporting throws no error and looks
 * identical to a quiet one — so "3 days ago" in red is the single most
 * useful thing this table can show.
 */
function LastSeenCell({ at, now }: { at: string | null; now: number | null }) {
  if (!at) {
    return <span className="text-muted-foreground">Never</span>
  }
  // Pre-mount (and during SSR) show the absolute date, which is stable and
  // still informative, rather than a placeholder that shifts on hydration.
  if (now === null) {
    return <span className="text-xs">{formatDate(at)}</span>
  }
  const ms = now - new Date(at).getTime()
  const hours = ms / 3_600_000
  const label =
    hours < 1
      ? `${Math.max(1, Math.round(ms / 60_000))}m ago`
      : hours < 48
        ? `${Math.round(hours)}h ago`
        : `${Math.round(hours / 24)}d ago`
  // 24h is the threshold rather than something tighter because a device is
  // legitimately silent overnight, at weekends, and on holidays.
  const stale = hours >= 24
  return (
    <span className={stale ? "font-medium text-destructive" : undefined}>
      {label}
      {stale && " ⚠"}
    </span>
  )
}

const PROVIDER_LABELS: Record<AttendanceDevice["providerKey"], string> = {
  csv_generic: "File import",
  essl_etimetracklite: "eTimeTrackLite",
  essl_adms: "eSSL (push)",
  zkteco_agent: "Agent (pull)",
}

export function AttendanceDevicesTable({
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
  canImport,
}: {
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canImport: boolean
}) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const queryClient = useQueryClient()
  const confirm = useConfirm()

  const [formState, setFormState] = React.useState<
    { mode: "create" } | { mode: "edit"; device: AttendanceDevice } | null
  >(null)
  const [importOpen, setImportOpen] = React.useState(false)
  // Holds the one-time plaintext token after a create or rotate. There is no
  // way to retrieve it later, so it lives in local state until dismissed.
  const [issuedToken, setIssuedToken] = React.useState<{ device: AttendanceDevice; token: string } | null>(
    null
  )

  const { data: devices = [], isPending, isFetching, isError, error } = useQuery(
    attendanceDevicesQueryOptions(companyId)
  )
  // One clock shared by every row, so all the relative labels agree with each
  // other and there's a single interval rather than one per cell.
  const now = useNow()

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: attendanceDeviceKeys.all })

  const rotateMutation = useMutation({
    mutationFn: (device: AttendanceDevice) => rotateAttendanceDeviceTokenAction(device.id, companyId),
  })
  const deactivateMutation = useMutation({
    mutationFn: (device: AttendanceDevice) => deactivateAttendanceDeviceAction(device.id, companyId),
  })

  const handleRotate = React.useCallback(
    async (device: AttendanceDevice) => {
      const confirmed = await confirm({
        title: `Issue a new token for ${device.name}?`,
        description:
          "The current token stops working immediately. You'll need to update the device with the new one before it can report again.",
        confirmLabel: "Issue new token",
      })
      if (!confirmed) return
      const result = await rotateMutation.mutateAsync(device)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      setIssuedToken({ device: result.device, token: result.token })
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rotateMutation, confirm, companyId]
  )

  const handleDeactivate = React.useCallback(
    async (device: AttendanceDevice) => {
      const confirmed = await confirm({
        title: `Deactivate ${device.name}?`,
        description:
          "It stops being able to send punches straight away. Punches it already sent are kept — they're the record behind past attendance — so this hides the device rather than deleting its history.",
        confirmLabel: "Deactivate",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deactivateMutation.mutateAsync(device)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${device.name} deactivated`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deactivateMutation, confirm, companyId]
  )

  const columns = React.useMemo<ColumnDef<AttendanceDevice>[]>(
    () => [
      {
        id: "device",
        header: "Device",
        cell: ({ row }) => (
          <div className="flex min-w-0 flex-col">
            <span className="font-medium">
              {row.original.name}
              {!row.original.isActive && (
                <Badge variant="secondary" className="ml-2">
                  Inactive
                </Badge>
              )}
            </span>
            <span className="text-xs text-muted-foreground">
              {row.original.serialNumber ?? "No serial"}
            </span>
          </div>
        ),
      },
      {
        id: "providerKey",
        header: "Type",
        cell: ({ row }) => (
          <Badge variant="outline">{PROVIDER_LABELS[row.original.providerKey]}</Badge>
        ),
      },
      {
        id: "lastSeenAt",
        header: "Last seen",
        cell: ({ row }) => <LastSeenCell at={row.original.lastSeenAt} now={now} />,
      },
      {
        id: "lastPunchAt",
        header: "Last punch",
        cell: ({ row }) => <LastSeenCell at={row.original.lastPunchAt} now={now} />,
      },
      {
        id: "clockDriftSeconds",
        header: "Clock drift",
        cell: ({ row }) => {
          const drift = row.original.clockDriftSeconds
          if (drift === null) return <span className="text-muted-foreground">—</span>
          const abs = Math.abs(drift)
          // 5 minutes: below that is ordinary network/processing lag; above it,
          // the device's own clock is wrong and punctual employees start being
          // recorded as late.
          const bad = abs >= 300
          return (
            <span className={bad ? "font-medium text-destructive" : undefined}>
              {drift > 0 ? "+" : ""}
              {Math.round(drift / 60)}m{bad && " ⚠"}
            </span>
          )
        },
      },
      {
        id: "inOutStrategy",
        header: "Pairing",
        cell: ({ row }) => (
          <span className="text-xs">
            {row.original.inOutStrategy === "derive" ? "By time" : "Device flag"}
          </span>
        ),
      },
      {
        id: "actions",
        meta: { headerClassName: "w-px" },
        cell: ({ row }) => {
          const device = row.original
          if (!canEdit && !canDelete) return null
          return (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Open menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {canEdit && (
                  <>
                    <DropdownMenuItem onClick={() => setFormState({ mode: "edit", device })}>
                      Edit settings
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => void handleRotate(device)}>
                      Issue new token
                    </DropdownMenuItem>
                  </>
                )}
                {canDelete && device.isActive && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => void handleDeactivate(device)}>
                      Deactivate
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
    ],
    [canEdit, canDelete, handleRotate, handleDeactivate, now]
  )

  const table = useReactTable({
    data: devices,
    columns,
    getRowId: (device) => device.id,
    getCoreRowModel: getCoreRowModel(),
  })

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load devices: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar
        action={
          <>
            {canImport && (
              <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
                <UploadIcon data-icon="inline-start" />
                Import punches
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={() => setFormState({ mode: "create" })}>
                <PlusIcon data-icon="inline-start" />
                Add Device
              </Button>
            )}
          </>
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No devices registered yet. Add one, or import a punch file to get started."
        mobileCard={{
          // The name+serial cell is the whole headline; type is the next thing
          // you scan when several devices are registered.
          title: "device",
          subtitle: "providerKey",
          actions: "actions",
        }}
      />

      {formState && (
        <AttendanceDeviceFormDialog
          mode={formState.mode}
          device={formState.mode === "edit" ? formState.device : undefined}
          companyId={companyId}
          onIssued={(device, token) => setIssuedToken({ device, token })}
          onOpenChange={(open) => {
            if (!open) setFormState(null)
          }}
        />
      )}

      {importOpen && (
        <PunchImportDialog
          companyId={companyId}
          devices={devices.filter((d) => d.isActive)}
          onOpenChange={setImportOpen}
        />
      )}

      {issuedToken && (
        <DeviceTokenDialog
          device={issuedToken.device}
          token={issuedToken.token}
          onOpenChange={(open) => {
            if (!open) setIssuedToken(null)
          }}
        />
      )}
    </div>
  )
}
