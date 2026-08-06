"use client"

import * as React from "react"
import { useMutation, useQuery } from "@tanstack/react-query"
import { toast } from "sonner"

import { sendAdHocMailAction } from "@/app/dashboard/mail/actions"
import type { RecipientScopeType } from "@/lib/api"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { employeeGroupOptionsQueryOptions } from "@/lib/queries/employee-groups"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { Badge } from "@/components/ui/badge"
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

const SCOPE_OPTIONS: { value: RecipientScopeType; label: string; description: string }[] = [
  { value: "employee", label: "Specific employees", description: "Pick one or more people directly" },
  { value: "department", label: "Department(s)", description: "Everyone in the selected department(s), including sub-departments" },
  { value: "employee_group", label: "Employee group", description: "Everyone in the selected group(s)" },
  { value: "company", label: "Everyone at this company", description: "Every currently active employee" },
]

export function ComposeMailDialog({
  companyId,
  onOpenChange,
}: {
  companyId?: string
  onOpenChange: (open: boolean) => void
}) {
  const [scopeType, setScopeType] = React.useState<RecipientScopeType>("employee")
  const [selectedEmployees, setSelectedEmployees] = React.useState<{ id: string; label: string }[]>([])
  const [selectedDepartmentIds, setSelectedDepartmentIds] = React.useState<string[]>([])
  const [selectedGroupIds, setSelectedGroupIds] = React.useState<string[]>([])
  const [employeeQuery, setEmployeeQuery] = React.useState("")
  const debouncedEmployeeQuery = useDebouncedValue(employeeQuery, 300)
  const [subject, setSubject] = React.useState("")
  const [bodyHtml, setBodyHtml] = React.useState("")
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: departmentOptions = [] } = useQuery({
    ...departmentOptionsQueryOptions(companyId),
    enabled: scopeType === "department",
  })
  const { data: groupOptions = [] } = useQuery({
    ...employeeGroupOptionsQueryOptions(companyId),
    enabled: scopeType === "employee_group",
  })
  const { data: employeeSearchData, isFetching: isSearchingEmployees } = useQuery({
    ...membershipsListQueryOptions({ companyId, search: debouncedEmployeeQuery, limit: 20 }),
    enabled: scopeType === "employee" && debouncedEmployeeQuery.trim().length >= 2,
  })
  const selectedEmployeeIds = new Set(selectedEmployees.map((e) => e.id))
  const employeeSearchResults = (employeeSearchData?.items ?? [])
    .filter((m) => !selectedEmployeeIds.has(m.employeeId))
    .map((m) => ({ id: m.employeeId, label: m.employeeName }))

  const toggleDepartment = (id: string) =>
    setSelectedDepartmentIds((prev) => (prev.includes(id) ? prev.filter((d) => d !== id) : [...prev, id]))
  const toggleGroup = (id: string) =>
    setSelectedGroupIds((prev) => (prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id]))

  const sendMutation = useMutation({
    mutationFn: (data: { scope: { type: RecipientScopeType; ids?: string[] }; subject: string; bodyHtml: string }) =>
      sendAdHocMailAction(data, companyId),
  })

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (subject.trim().length === 0) {
      setFieldError("Subject is required")
      return
    }
    if (bodyHtml.trim().length === 0) {
      setFieldError("Message body is required")
      return
    }
    const ids =
      scopeType === "employee"
        ? selectedEmployees.map((e) => e.id)
        : scopeType === "department"
          ? selectedDepartmentIds
          : scopeType === "employee_group"
            ? selectedGroupIds
            : undefined
    if (scopeType !== "company" && (!ids || ids.length === 0)) {
      setFieldError("Select at least one recipient for this scope")
      return
    }
    setFieldError(null)

    const result = await sendMutation.mutateAsync({
      scope: { type: scopeType, ids },
      subject: subject.trim(),
      bodyHtml: bodyHtml.trim(),
    })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`Queued for ${result.result.recipientCount} recipient(s)`)
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Compose Mail</DialogTitle>
          <DialogDescription>
            Sends immediately once queued — check Email Send Log for delivery status per recipient.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSend(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label>Send to</Label>
            <Select
              value={scopeType}
              onValueChange={(value) => {
                setScopeType(value as RecipientScopeType)
                setFieldError(null)
              }}
              items={SCOPE_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SCOPE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {SCOPE_OPTIONS.find((o) => o.value === scopeType)?.description}
            </p>
          </div>

          {scopeType === "employee" && (
            <div className="flex flex-col gap-3">
              <Label>Employees</Label>
              <Combobox
                items={employeeSearchResults}
                filter={null}
                value={null as { id: string; label: string } | null}
                onValueChange={(item) => {
                  if (item) {
                    setSelectedEmployees((prev) => [...prev, item])
                    setEmployeeQuery("")
                  }
                }}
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
                  {employeeSearchResults.map((item) => (
                    <ComboboxItem key={item.id} value={item}>
                      {item.label}
                    </ComboboxItem>
                  ))}
                </ComboboxContent>
              </Combobox>
              {selectedEmployees.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selectedEmployees.map((employee) => (
                    <Badge key={employee.id} variant="secondary" className="gap-1">
                      {employee.label}
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedEmployees((prev) => prev.filter((e) => e.id !== employee.id))
                        }
                        aria-label={`Remove ${employee.label}`}
                      >
                        ×
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          )}

          {scopeType === "department" && (
            <div className="flex flex-col gap-2">
              <Label>Departments</Label>
              {departmentOptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No departments found.</p>
              ) : (
                <div className="scrollbar-thin flex max-h-40 flex-col gap-2 overflow-y-auto rounded-lg border p-2">
                  {departmentOptions.map((option) => (
                    <label key={option.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={selectedDepartmentIds.includes(option.id)}
                        onCheckedChange={() => toggleDepartment(option.id)}
                      />
                      {option.path}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          {scopeType === "employee_group" && (
            <div className="flex flex-col gap-2">
              <Label>Employee groups</Label>
              {groupOptions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No employee groups yet — create one under Employee Groups first.
                </p>
              ) : (
                <div className="scrollbar-thin flex max-h-40 flex-col gap-2 overflow-y-auto rounded-lg border p-2">
                  {groupOptions.map((option) => (
                    <label key={option.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={selectedGroupIds.includes(option.id)}
                        onCheckedChange={() => toggleGroup(option.id)}
                      />
                      {option.name}
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <Label htmlFor="compose-mail-subject">Subject</Label>
            <Input
              id="compose-mail-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Office closed for the holiday"
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="compose-mail-body">Message</Label>
            <Textarea
              id="compose-mail-body"
              className="min-h-40"
              value={bodyHtml}
              onChange={(e) => setBodyHtml(e.target.value)}
              placeholder="HTML is supported. Use {{employeeName}} to personalize each copy."
            />
            <p className="text-xs text-muted-foreground">
              Supports basic HTML tags. <code>{"{{employeeName}}"}</code> is replaced with each recipient&apos;s
              own name.
            </p>
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSend(e)} disabled={sendMutation.isPending}>
            {sendMutation.isPending ? "Sending…" : "Send"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
