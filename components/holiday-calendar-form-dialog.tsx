"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { HolidayCalendar } from "@/lib/api"
import {
  createHolidayCalendarAction,
  updateHolidayCalendarAction,
} from "@/app/dashboard/holiday-calendars/actions"
import { holidayCalendarKeys } from "@/lib/queries/holiday-calendars"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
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

interface HolidayCalendarFormDialogProps {
  mode: "create" | "edit"
  holidayCalendar?: HolidayCalendar
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function HolidayCalendarFormDialog({
  mode,
  holidayCalendar,
  companyId,
  onOpenChange,
}: HolidayCalendarFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(holidayCalendar?.name ?? "")
  const [description, setDescription] = React.useState(holidayCalendar?.description ?? "")
  const [isDefault, setIsDefault] = React.useState(holidayCalendar?.isDefault ?? false)
  const [isActive, setIsActive] = React.useState(holidayCalendar?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; isDefault?: boolean }) =>
      createHolidayCalendarAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string
      isDefault?: boolean
      isActive?: boolean
    }) => updateHolidayCalendarAction(holidayCalendar?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    setFieldError(null)

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      isDefault,
    }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync({ ...payload, isActive })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(
      mode === "create"
        ? `${result.holidayCalendar.name} created`
        : `${result.holidayCalendar.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: holidayCalendarKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "create" ? "Add Holiday Calendar" : `Edit ${holidayCalendar?.name}`}
          </DialogTitle>
          <DialogDescription>
            e.g. India Public Holidays, US Federal Holidays — assign departments to one from the
            Department form.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="holiday-calendar-name">Name</Label>
            <Input
              id="holiday-calendar-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="holiday-calendar-description">Description (optional)</Label>
            <Textarea
              id="holiday-calendar-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="holiday-calendar-default"
              checked={isDefault}
              onCheckedChange={(checked) => setIsDefault(checked === true)}
            />
            <Label htmlFor="holiday-calendar-default" className="font-normal">
              Set as the default calendar for this company
            </Label>
          </div>
          {mode === "edit" && (
            <div className="flex flex-col gap-3">
              <Label>Status</Label>
              <Select
                value={isActive ? "active" : "inactive"}
                onValueChange={(value) => setIsActive(value === "active")}
                items={[
                  { label: "Active", value: "active" },
                  { label: "Inactive", value: "inactive" },
                ]}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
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
