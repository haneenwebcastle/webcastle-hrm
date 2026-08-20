"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { publishEmployeeOfMonthAction } from "@/app/dashboard/employee-of-month/actions"
import { employeeOfMonthKeys } from "@/lib/queries/employee-of-month"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { Button } from "@/components/ui/button"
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

const MONTH_OPTIONS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
].map((label, index) => ({ label, value: String(index + 1) }))

const now = new Date()

export function EmployeeOfMonthPublishDialog({
  companyId,
  onOpenChange,
}: {
  companyId?: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [selectedEmployee, setSelectedEmployee] = React.useState<{ id: string; label: string } | null>(null)
  const [employeeQuery, setEmployeeQuery] = React.useState("")
  const debouncedEmployeeQuery = useDebouncedValue(employeeQuery, 300)
  const [month, setMonth] = React.useState(String(now.getMonth() + 1))
  const [year, setYear] = React.useState(String(now.getFullYear()))
  const [citation, setCitation] = React.useState("")
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: employeeSearchData, isFetching: isSearchingEmployees } = useQuery({
    ...membershipsListQueryOptions({ companyId, search: debouncedEmployeeQuery, limit: 20 }),
    enabled: debouncedEmployeeQuery.trim().length >= 2,
  })
  const employeeOptions = (employeeSearchData?.items ?? []).map((m) => ({
    id: m.employeeId,
    label: m.employeeName,
  }))

  const publishMutation = useMutation({
    mutationFn: (data: { employeeId: string; month: number; year: number; citation: string }) =>
      publishEmployeeOfMonthAction(data, companyId),
  })

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedEmployee) {
      setFieldError("Choose an employee")
      return
    }
    if (citation.trim().length === 0) {
      setFieldError("Add a short citation explaining why")
      return
    }
    setFieldError(null)

    const result = await publishMutation.mutateAsync({
      employeeId: selectedEmployee.id,
      month: Number(month),
      year: Number(year),
      citation: citation.trim(),
    })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`${selectedEmployee.label} published as Employee of the Month`)
    await queryClient.invalidateQueries({ queryKey: employeeOfMonthKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Publish Employee of the Month</DialogTitle>
          <DialogDescription>
            Announces the award and emails the whole company automatically.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handlePublish(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label>Employee</Label>
            <Combobox
              items={employeeOptions}
              filter={null}
              value={selectedEmployee}
              onValueChange={(item) => setSelectedEmployee(item)}
              onInputValueChange={(value) => setEmployeeQuery(value)}
              itemToStringLabel={(item) => item?.label ?? ""}
              isItemEqualToValue={(a, b) => a?.id === b?.id}
            >
              <ComboboxInputGroup>
                <ComboboxInput placeholder="Search employees by name…" />
                <ComboboxClear />
              </ComboboxInputGroup>
              <ComboboxContent>
                {isSearchingEmployees ? (
                  <ComboboxLoading />
                ) : employeeQuery.trim().length < 2 ? (
                  <p className="p-3 text-center text-sm text-muted-foreground">
                    Type at least 2 characters to search
                  </p>
                ) : (
                  <ComboboxEmpty>No matching employees found</ComboboxEmpty>
                )}
                {employeeOptions.map((item) => (
                  <ComboboxItem key={item.id} value={item}>
                    {item.label}
                  </ComboboxItem>
                ))}
              </ComboboxContent>
            </Combobox>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex flex-col gap-3">
              <Label>Month</Label>
              <Select value={month} onValueChange={(value) => value && setMonth(value)} items={MONTH_OPTIONS}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MONTH_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="eom-year">Year</Label>
              <Input
                id="eom-year"
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                min={2000}
                max={2100}
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="eom-citation">Citation</Label>
            <Textarea
              id="eom-citation"
              className="min-h-28"
              value={citation}
              onChange={(e) => setCitation(e.target.value)}
              placeholder="A sentence or two on why they earned it this month"
            />
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handlePublish(e)} disabled={publishMutation.isPending}>
            {publishMutation.isPending ? "Publishing…" : "Publish"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
