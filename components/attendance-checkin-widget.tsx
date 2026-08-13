"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { LogInIcon, LogOutIcon } from "lucide-react"

import { checkInAction, checkOutAction } from "@/app/dashboard/attendance/actions"
import { attendanceKeys, todayAttendanceQueryOptions } from "@/lib/queries/attendance"
import { attendanceReasonOptionsQueryOptions } from "@/lib/queries/attendance-reasons"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { noMembershipAttendanceMessage } from "@/lib/attendance-errors"
import { AttendanceStatusBadge } from "@/components/attendance-status-badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const NO_REASON = "__none__"

function formatTime(iso: string | null): string {
  if (!iso) return "—"
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
}

/**
 * Today's check-in/out status + action buttons — the self-service surface
 * every employee sees, not gated by any permission (see
 * attendance.routes.ts's header comment: check-in/out only ever act on the
 * caller's own membership).
 */
export function AttendanceCheckinWidget({ initialCompanyId }: { initialCompanyId?: string }) {
  const queryClient = useQueryClient()
  const companyId = useActiveCompanyId(initialCompanyId)
  const [reasonId, setReasonId] = React.useState<string>(NO_REASON)

  const { data: today, isPending, isError, error } = useQuery(todayAttendanceQueryOptions(companyId))
  const { data: reasonOptions } = useQuery(attendanceReasonOptionsQueryOptions(companyId))

  const noMembershipMessage = isError ? noMembershipAttendanceMessage(error) : null

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: attendanceKeys.all })
  }

  const checkInMutation = useMutation({
    mutationFn: (data: { reasonId?: string }) => checkInAction(data, companyId),
  })
  const checkOutMutation = useMutation({
    mutationFn: (data: { reasonId?: string }) => checkOutAction(data, companyId),
  })

  const selectedReasonId = reasonId === NO_REASON ? undefined : reasonId

  const handleCheckIn = async () => {
    const result = await checkInMutation.mutateAsync({ reasonId: selectedReasonId })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Checked in")
    setReasonId(NO_REASON)
    await invalidateAll()
  }

  const handleCheckOut = async () => {
    const result = await checkOutMutation.mutateAsync({ reasonId: selectedReasonId })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Checked out")
    setReasonId(NO_REASON)
    await invalidateAll()
  }

  const isCheckedIn = !!today?.checkInAt && !today?.checkOutAt
  // A completed checkIn/checkOut pair only actually blocks a *new* check-in
  // when attendance.multiple_punches_per_day_enabled is off — see
  // attendance.service.ts's getTodayAttendance for where canCheckInAgain
  // comes from. Used to be purely `!!checkInAt && !!checkOutAt`, which hid
  // the Check In button even with that setting on, making an enabled
  // setting look like it wasn't working.
  const isComplete = !!today?.checkInAt && !!today?.checkOutAt && !today?.canCheckInAgain
  const isBusy = checkInMutation.isPending || checkOutMutation.isPending

  return (
    <Card size="sm" className="h-full">
      <CardHeader>
        <CardTitle>Today&apos;s Attendance</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {noMembershipMessage ? (
          <p className="text-sm text-muted-foreground">{noMembershipMessage}</p>
        ) : isError ? (
          <p className="text-sm text-destructive">
            Failed to load today&apos;s attendance: {error instanceof Error ? error.message : "Unknown error"}
          </p>
        ) : (
          <>
            {isPending ? (
              <p className="text-sm text-muted-foreground">Loading…</p>
            ) : (
              <div className="flex flex-col gap-1">
                {today ? <AttendanceStatusBadge status={today.status} /> : (
                  <span className="text-sm text-muted-foreground">Not checked in yet</span>
                )}
                <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                  <span>In: {formatTime(today?.checkInAt ?? null)}</span>
                  <span>Out: {formatTime(today?.checkOutAt ?? null)}</span>
                </div>
              </div>
            )}

            {!isComplete && (
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">Reason (optional)</Label>
                <Select
                  value={reasonId}
                  onValueChange={(value) => setReasonId(value ?? NO_REASON)}
                  items={[
                    { label: "None", value: NO_REASON },
                    ...(reasonOptions ?? []).map((r) => ({ label: r.name, value: r.id })),
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NO_REASON}>None</SelectItem>
                    {(reasonOptions ?? []).map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="flex gap-2">
              {!isCheckedIn && !isComplete && (
                <Button size="sm" onClick={() => void handleCheckIn()} disabled={isBusy}>
                  <LogInIcon data-icon="inline-start" />
                  Check In
                </Button>
              )}
              {isCheckedIn && (
                <Button size="sm" onClick={() => void handleCheckOut()} disabled={isBusy} variant="outline">
                  <LogOutIcon data-icon="inline-start" />
                  Check Out
                </Button>
              )}
              {isComplete && <p className="text-sm text-muted-foreground">Day complete.</p>}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}
