"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Holiday } from "@/lib/api"
import { createHolidayAction, updateHolidayAction } from "@/app/dashboard/holiday-calendars/actions"
import { holidayKeys } from "@/lib/queries/holidays"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface HolidayFormDialogProps {
  mode: "create" | "edit"
  holiday?: Holiday
  holidayCalendarId: string
  /** Required for a Super Admin actor to create a holiday (see holidays-table.tsx's identical companyId fix) — unused for "edit", which resolves the company from the existing holiday's own record. */
  companyId?: string
  /** Pre-fills the date field when creating from a specific calendar cell (see holidays-table.tsx's calendar view) — ignored in "edit" mode, which always uses the existing holiday's own date. */
  defaultDate?: string
  onOpenChange: (open: boolean) => void
}

const toDateInputValue = (iso: string) => iso.slice(0, 10)

export function HolidayFormDialog({
  mode,
  holiday,
  holidayCalendarId,
  companyId,
  defaultDate,
  onOpenChange,
}: HolidayFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(holiday?.name ?? "")
  const [date, setDate] = React.useState(holiday ? toDateInputValue(holiday.date) : defaultDate ?? "")
  const [isOptional, setIsOptional] = React.useState(holiday?.isOptional ?? false)
  const [isActive, setIsActive] = React.useState(holiday?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: { holidayCalendarId: string; name: string; date: string; isOptional?: boolean }) =>
      createHolidayAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: { name?: string; date?: string; isOptional?: boolean; isActive?: boolean }) =>
      updateHolidayAction(holiday?.id ?? "", holidayCalendarId, data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (!date) {
      setFieldError("Date is required")
      return
    }
    setFieldError(null)

    const result =
      mode === "create"
        ? await createMutation.mutateAsync({
            holidayCalendarId,
            name: name.trim(),
            date,
            isOptional,
          })
        : await updateMutation.mutateAsync({
            name: name.trim(),
            date,
            isOptional,
            isActive,
          })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? `${result.holiday.name} added` : `${result.holiday.name} updated`)
    await queryClient.invalidateQueries({ queryKey: holidayKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Holiday" : `Edit ${holiday?.name}`}</DialogTitle>
          <DialogDescription>A single dated entry on this holiday calendar.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="holiday-name">Name</Label>
            <Input id="holiday-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="holiday-date">Date</Label>
            <Input
              id="holiday-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="holiday-optional"
              checked={isOptional}
              onCheckedChange={(checked) => setIsOptional(checked === true)}
            />
            <Label htmlFor="holiday-optional" className="font-normal">
              Optional/restricted holiday (employees choose whether to take it)
            </Label>
          </div>
          {mode === "edit" && (
            <div className="flex items-center gap-2">
              <Checkbox
                id="holiday-active"
                checked={isActive}
                onCheckedChange={(checked) => setIsActive(checked === true)}
              />
              <Label htmlFor="holiday-active" className="font-normal">
                Active
              </Label>
            </div>
          )}
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
