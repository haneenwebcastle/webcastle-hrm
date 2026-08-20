"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { ChevronLeftIcon, ChevronRightIcon, TrashIcon } from "lucide-react"

import type { CompanyMembershipWithEmployee, ShiftAssignmentKind, WorkTypeAssignmentKind } from "@/lib/api"
import {
  createShiftAssignmentAction,
  createShiftScheduleExceptionAction,
  createWorkTypeAssignmentAction,
  deleteShiftAssignmentAction,
  deleteWorkTypeAssignmentAction,
} from "@/app/dashboard/employees/actions"
import { employeeShiftOptionsQueryOptions } from "@/lib/queries/employee-shifts"
import { rotatingShiftOptionsQueryOptions } from "@/lib/queries/rotating-shifts"
import { workTypeOptionsQueryOptions } from "@/lib/queries/work-types"
import { rotatingWorkTypeOptionsQueryOptions } from "@/lib/queries/rotating-work-types"
import {
  employeeScheduleQueryOptions,
  shiftAssignmentsQueryOptions,
  shiftScheduleKeys,
  workTypeAssignmentsQueryOptions,
} from "@/lib/queries/shift-schedule"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { ShiftScheduleCalendar } from "@/components/shift-schedule-calendar"

const toIsoDate = (d: Date): string => d.toISOString().slice(0, 10)

/**
 * Phase 4 (task #166/#167/#168) — the one place to both assign a shift/
 * rotation to an employee (effective-dated, task #167) and see what the
 * schedule-derivation engine (task #166) actually produces for them month by
 * month. Combines what the roadmap names as two separate components
 * (assign-shift-dialog.tsx + shift-schedule-calendar.tsx) into a single
 * sheet, the same way employee-org-sheet.tsx bundles several related
 * membership facts into one dialog rather than one sheet per field.
 */
export function EmployeeShiftSheet({
  membership,
  companyId,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  companyId?: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const today = React.useMemo(() => new Date(), [])
  const [viewedYear, setViewedYear] = React.useState(today.getUTCFullYear())
  const [viewedMonth, setViewedMonth] = React.useState(today.getUTCMonth()) // 0-11

  const [kind, setKind] = React.useState<ShiftAssignmentKind>("shift")
  const [shiftId, setShiftId] = React.useState<string | undefined>(undefined)
  const [rotatingShiftId, setRotatingShiftId] = React.useState<string | undefined>(undefined)
  const [anchorDate, setAnchorDate] = React.useState(toIsoDate(today))
  const [effectiveFrom, setEffectiveFrom] = React.useState(toIsoDate(today))

  const [exceptionDate, setExceptionDate] = React.useState(toIsoDate(today))
  const [exceptionIsDayOff, setExceptionIsDayOff] = React.useState(true)
  const [exceptionShiftId, setExceptionShiftId] = React.useState<string | undefined>(undefined)

  const [workTypeKind, setWorkTypeKind] = React.useState<WorkTypeAssignmentKind>("workType")
  const [workTypeId, setWorkTypeId] = React.useState<string | undefined>(undefined)
  const [rotatingWorkTypeId, setRotatingWorkTypeId] = React.useState<string | undefined>(undefined)
  const [workTypeAnchorDate, setWorkTypeAnchorDate] = React.useState(toIsoDate(today))
  const [workTypeEffectiveFrom, setWorkTypeEffectiveFrom] = React.useState(toIsoDate(today))

  const monthStart = React.useMemo(() => toIsoDate(new Date(Date.UTC(viewedYear, viewedMonth, 1))), [viewedYear, viewedMonth])
  const monthEnd = React.useMemo(
    () => toIsoDate(new Date(Date.UTC(viewedYear, viewedMonth + 1, 0))),
    [viewedYear, viewedMonth]
  )

  const { data: shiftOptions = [] } = useQuery(employeeShiftOptionsQueryOptions(companyId))
  const { data: rotationOptions = [] } = useQuery(rotatingShiftOptionsQueryOptions(companyId))
  const { data: assignments = [] } = useQuery(shiftAssignmentsQueryOptions(membership.id, companyId))
  const {
    data: scheduleDays = [],
    isFetching: isScheduleFetching,
  } = useQuery(employeeScheduleQueryOptions(membership.id, monthStart, monthEnd, companyId))
  const { data: workTypeOptions = [] } = useQuery(workTypeOptionsQueryOptions(companyId))
  const { data: rotatingWorkTypeOptions = [] } = useQuery(rotatingWorkTypeOptionsQueryOptions(companyId))
  const { data: workTypeAssignments = [] } = useQuery(workTypeAssignmentsQueryOptions(membership.id, companyId))

  const shiftById = React.useMemo(() => new Map(shiftOptions.map((s) => [s.id, s])), [shiftOptions])
  const rotationById = React.useMemo(() => new Map(rotationOptions.map((r) => [r.id, r])), [rotationOptions])
  const workTypeById = React.useMemo(() => new Map(workTypeOptions.map((w) => [w.id, w])), [workTypeOptions])
  const rotatingWorkTypeById = React.useMemo(
    () => new Map(rotatingWorkTypeOptions.map((r) => [r.id, r])),
    [rotatingWorkTypeOptions]
  )
  const openAssignment = assignments.find((a) => !a.effectiveTo)
  const openWorkTypeAssignment = workTypeAssignments.find((a) => !a.effectiveTo)

  const invalidateSchedule = () => queryClient.invalidateQueries({ queryKey: shiftScheduleKeys.all })

  const assignMutation = useMutation({
    mutationFn: (data: {
      membershipId: string
      kind: ShiftAssignmentKind
      shiftId?: string
      rotatingShiftId?: string
      anchorDate?: string
      effectiveFrom: string
    }) => createShiftAssignmentAction(data, companyId),
  })
  const deleteAssignmentMutation = useMutation({
    mutationFn: (id: string) => deleteShiftAssignmentAction(id),
  })
  const exceptionMutation = useMutation({
    mutationFn: (data: { membershipId: string; date: string; isDayOff?: boolean; overrideShiftId?: string }) =>
      createShiftScheduleExceptionAction(data, companyId),
  })
  const assignWorkTypeMutation = useMutation({
    mutationFn: (data: {
      membershipId: string
      kind: WorkTypeAssignmentKind
      workTypeId?: string
      rotatingWorkTypeId?: string
      anchorDate?: string
      effectiveFrom: string
    }) => createWorkTypeAssignmentAction(data, companyId),
  })
  const deleteWorkTypeAssignmentMutation = useMutation({
    mutationFn: (id: string) => deleteWorkTypeAssignmentAction(id),
  })

  const handleAssign = async () => {
    if (kind === "shift" && !shiftId) {
      toast.error("Select a shift")
      return
    }
    if (kind === "rotation" && !rotatingShiftId) {
      toast.error("Select a rotating shift")
      return
    }
    const result = await assignMutation.mutateAsync({
      membershipId: membership.id,
      kind,
      shiftId: kind === "shift" ? shiftId : undefined,
      rotatingShiftId: kind === "rotation" ? rotatingShiftId : undefined,
      anchorDate: kind === "rotation" ? anchorDate : undefined,
      effectiveFrom,
    })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`${membership.employeeName}'s shift assignment saved`)
    await queryClient.invalidateQueries({ queryKey: shiftScheduleKeys.all })
  }

  const handleRemoveAssignment = async (id: string) => {
    const result = await deleteAssignmentMutation.mutateAsync(id)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Shift assignment removed")
    await invalidateSchedule()
  }

  const handleAssignWorkType = async () => {
    if (workTypeKind === "workType" && !workTypeId) {
      toast.error("Select a work type")
      return
    }
    if (workTypeKind === "rotation" && !rotatingWorkTypeId) {
      toast.error("Select a rotating work type")
      return
    }
    const result = await assignWorkTypeMutation.mutateAsync({
      membershipId: membership.id,
      kind: workTypeKind,
      workTypeId: workTypeKind === "workType" ? workTypeId : undefined,
      rotatingWorkTypeId: workTypeKind === "rotation" ? rotatingWorkTypeId : undefined,
      anchorDate: workTypeKind === "rotation" ? workTypeAnchorDate : undefined,
      effectiveFrom: workTypeEffectiveFrom,
    })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`${membership.employeeName}'s work type assignment saved`)
    await invalidateSchedule()
  }

  const handleRemoveWorkTypeAssignment = async (id: string) => {
    const result = await deleteWorkTypeAssignmentMutation.mutateAsync(id)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Work type assignment removed")
    await invalidateSchedule()
  }

  const handleAddException = async () => {
    if (!exceptionIsDayOff && !exceptionShiftId) {
      toast.error("Pick a shift to override with, or mark the day off")
      return
    }
    const result = await exceptionMutation.mutateAsync({
      membershipId: membership.id,
      date: exceptionDate,
      isDayOff: exceptionIsDayOff,
      overrideShiftId: exceptionIsDayOff ? undefined : exceptionShiftId,
    })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`Exception saved for ${exceptionDate}`)
    await invalidateSchedule()
  }

  const goToMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewedYear, viewedMonth + delta, 1))
    setViewedYear(next.getUTCFullYear())
    setViewedMonth(next.getUTCMonth())
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Shift & Schedule — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            Assign a shift or rotation (effective-dated) and see the derived schedule it produces.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-6 overflow-y-auto px-6 pb-6">
          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Current assignment</span>
              {openAssignment ? (
                <Badge variant="secondary">
                  {openAssignment.kind === "shift"
                    ? (shiftById.get(openAssignment.shiftId ?? "")?.name ?? "Unknown shift")
                    : (rotationById.get(openAssignment.rotatingShiftId ?? "")?.name ?? "Unknown rotation")}
                  {" "}since {openAssignment.effectiveFrom.slice(0, 10)}
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">No shift assigned</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label>Type</Label>
                <Select
                  value={kind}
                  onValueChange={(value) => setKind(value as ShiftAssignmentKind)}
                  items={[
                    { label: "Single shift", value: "shift" },
                    { label: "Rotating shift", value: "rotation" },
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="shift">Single shift</SelectItem>
                    <SelectItem value="rotation">Rotating shift</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label>Effective from</Label>
                <Input type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} />
              </div>
            </div>

            {kind === "shift" ? (
              <div className="flex flex-col gap-2">
                <Label>Shift</Label>
                <Select
                  value={shiftId}
                  onValueChange={(value) => setShiftId(value ?? undefined)}
                  items={shiftOptions.map((s) => ({ label: `${s.name} (${s.startTime}–${s.endTime})`, value: s.id }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a shift" />
                  </SelectTrigger>
                  <SelectContent>
                    {shiftOptions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name} ({s.startTime}–{s.endTime})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Label>Rotation</Label>
                  <Select
                    value={rotatingShiftId}
                    onValueChange={(value) => setRotatingShiftId(value ?? undefined)}
                    items={rotationOptions.map((r) => ({ label: r.name, value: r.id }))}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a rotation" />
                    </SelectTrigger>
                    <SelectContent>
                      {rotationOptions.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-2">
                  <Label>Anchor date</Label>
                  <Input type="date" value={anchorDate} onChange={(e) => setAnchorDate(e.target.value)} />
                </div>
              </div>
            )}

            <Button
              type="button"
              size="sm"
              className="self-start"
              onClick={() => void handleAssign()}
              disabled={assignMutation.isPending}
            >
              {assignMutation.isPending ? "Saving…" : "Save assignment"}
            </Button>

            {assignments.length > 0 && (
              <div className="flex flex-col gap-1 border-t pt-2">
                <span className="text-xs font-medium text-muted-foreground">History</span>
                {assignments.map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-xs">
                    <span>
                      {a.kind === "shift"
                        ? (shiftById.get(a.shiftId ?? "")?.name ?? "Unknown shift")
                        : (rotationById.get(a.rotatingShiftId ?? "")?.name ?? "Unknown rotation")}
                      {" — "}
                      {a.effectiveFrom.slice(0, 10)} to {a.effectiveTo ? a.effectiveTo.slice(0, 10) : "present"}
                    </span>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleRemoveAssignment(a.id)}
                      disabled={deleteAssignmentMutation.isPending}
                    >
                      <TrashIcon className="size-3.5" />
                      <span className="sr-only">Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Current work type</span>
              {openWorkTypeAssignment ? (
                <Badge variant="secondary">
                  {openWorkTypeAssignment.kind === "workType"
                    ? (workTypeById.get(openWorkTypeAssignment.workTypeId ?? "")?.name ?? "Unknown work type")
                    : (rotatingWorkTypeById.get(openWorkTypeAssignment.rotatingWorkTypeId ?? "")?.name ??
                       "Unknown rotation")}
                  {" "}since {openWorkTypeAssignment.effectiveFrom.slice(0, 10)}
                </Badge>
              ) : (
                <span className="text-xs text-muted-foreground">No work type assigned</span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label>Type</Label>
                <Select
                  value={workTypeKind}
                  onValueChange={(value) => setWorkTypeKind(value as WorkTypeAssignmentKind)}
                  items={[
                    { label: "Single work type", value: "workType" },
                    { label: "Rotating work type", value: "rotation" },
                  ]}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="workType">Single work type</SelectItem>
                    <SelectItem value="rotation">Rotating work type</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2">
                <Label>Effective from</Label>
                <Input
                  type="date"
                  value={workTypeEffectiveFrom}
                  onChange={(e) => setWorkTypeEffectiveFrom(e.target.value)}
                />
              </div>
            </div>

            {workTypeKind === "workType" ? (
              <div className="flex flex-col gap-2">
                <Label>Work type</Label>
                <Select
                  value={workTypeId}
                  onValueChange={(value) => setWorkTypeId(value ?? undefined)}
                  items={workTypeOptions.map((w) => ({ label: w.name, value: w.id }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a work type" />
                  </SelectTrigger>
                  <SelectContent>
                    {workTypeOptions.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Label>Rotation</Label>
                  <Select
                    value={rotatingWorkTypeId}
                    onValueChange={(value) => setRotatingWorkTypeId(value ?? undefined)}
                    items={rotatingWorkTypeOptions.map((r) => ({ label: r.name, value: r.id }))}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a rotation" />
                    </SelectTrigger>
                    <SelectContent>
                      {rotatingWorkTypeOptions.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-2">
                  <Label>Anchor date</Label>
                  <Input
                    type="date"
                    value={workTypeAnchorDate}
                    onChange={(e) => setWorkTypeAnchorDate(e.target.value)}
                  />
                </div>
              </div>
            )}

            <Button
              type="button"
              size="sm"
              className="self-start"
              onClick={() => void handleAssignWorkType()}
              disabled={assignWorkTypeMutation.isPending}
            >
              {assignWorkTypeMutation.isPending ? "Saving…" : "Save assignment"}
            </Button>

            {workTypeAssignments.length > 0 && (
              <div className="flex flex-col gap-1 border-t pt-2">
                <span className="text-xs font-medium text-muted-foreground">History</span>
                {workTypeAssignments.map((a) => (
                  <div key={a.id} className="flex items-center justify-between text-xs">
                    <span>
                      {a.kind === "workType"
                        ? (workTypeById.get(a.workTypeId ?? "")?.name ?? "Unknown work type")
                        : (rotatingWorkTypeById.get(a.rotatingWorkTypeId ?? "")?.name ?? "Unknown rotation")}
                      {" — "}
                      {a.effectiveFrom.slice(0, 10)} to {a.effectiveTo ? a.effectiveTo.slice(0, 10) : "present"}
                    </span>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => void handleRemoveWorkTypeAssignment(a.id)}
                      disabled={deleteWorkTypeAssignmentMutation.isPending}
                    >
                      <TrashIcon className="size-3.5" />
                      <span className="sr-only">Remove</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">
                Derived schedule — {new Date(Date.UTC(viewedYear, viewedMonth, 1)).toLocaleString("en-US", { month: "long", year: "numeric", timeZone: "UTC" })}
              </span>
              <div className="flex items-center gap-1">
                <Button type="button" variant="outline" size="icon" className="size-7" onClick={() => goToMonth(-1)}>
                  <ChevronLeftIcon className="size-4" />
                </Button>
                <Button type="button" variant="outline" size="icon" className="size-7" onClick={() => goToMonth(1)}>
                  <ChevronRightIcon className="size-4" />
                </Button>
              </div>
            </div>
            <div className={isScheduleFetching ? "opacity-60 transition-opacity" : ""}>
              <ShiftScheduleCalendar year={viewedYear} month={viewedMonth} days={scheduleDays} />
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-lg border p-3">
            <span className="text-sm font-medium">Add a one-off exception</span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Label>Date</Label>
                <Input type="date" value={exceptionDate} onChange={(e) => setExceptionDate(e.target.value)} />
              </div>
              <div className="flex items-end gap-2 pb-1">
                <Checkbox
                  id="exception-day-off"
                  checked={exceptionIsDayOff}
                  onCheckedChange={(checked) => setExceptionIsDayOff(checked === true)}
                />
                <Label htmlFor="exception-day-off" className="font-normal">
                  Mark day off
                </Label>
              </div>
            </div>
            {!exceptionIsDayOff && (
              <div className="flex flex-col gap-2">
                <Label>Override shift</Label>
                <Select
                  value={exceptionShiftId}
                  onValueChange={(value) => setExceptionShiftId(value ?? undefined)}
                  items={shiftOptions.map((s) => ({ label: s.name, value: s.id }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a shift for this one day" />
                  </SelectTrigger>
                  <SelectContent>
                    {shiftOptions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="self-start"
              onClick={() => void handleAddException()}
              disabled={exceptionMutation.isPending}
            >
              {exceptionMutation.isPending ? "Saving…" : "Save exception"}
            </Button>
          </div>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
