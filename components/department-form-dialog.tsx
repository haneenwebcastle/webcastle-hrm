"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Department } from "@/lib/api"
import { createDepartmentAction, updateDepartmentAction } from "@/app/dashboard/departments/actions"
import { departmentKeys, departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { holidayCalendarOptionsQueryOptions } from "@/lib/queries/holiday-calendars"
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

interface DepartmentFormDialogProps {
  mode: "create" | "edit"
  department?: Department
  // Pre-selected parent when creating via "Add sub-department" on a
  // specific node — ignored in edit mode (the department's own current
  // parentId is what's shown instead).
  initialParentId?: string | null
  companyId?: string
  onOpenChange: (open: boolean) => void
}

export function DepartmentFormDialog({
  mode,
  department,
  initialParentId,
  companyId,
  onOpenChange,
}: DepartmentFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(department?.name ?? "")
  const [code, setCode] = React.useState(department?.code ?? "")
  const [description, setDescription] = React.useState(department?.description ?? "")
  const [parentId, setParentId] = React.useState<string | null>(
    mode === "edit" ? (department?.parentId ?? null) : (initialParentId ?? null)
  )
  const [isActive, setIsActive] = React.useState(department?.isActive ?? true)
  const [headEmployeeId, setHeadEmployeeId] = React.useState<string | null>(department?.headEmployeeId ?? null)
  const [holidayCalendarId, setHolidayCalendarId] = React.useState<string | null>(
    department?.holidayCalendarId ?? null
  )
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: options = [] } = useQuery(departmentOptionsQueryOptions(companyId))
  const { data: holidayCalendarOptions = [] } = useQuery(holidayCalendarOptionsQueryOptions(companyId))
  // A department can't become its own parent, and (enforced again
  // server-side, this is just a friendlier picker) can't be moved under one
  // of its own descendants — the option list is flat with precomputed
  // "Parent > Child" paths, so descendants are simply every option whose
  // path starts with "<this department's own path> > ".
  const ownPath = mode === "edit" && department ? options.find((o) => o.id === department.id)?.path : undefined
  const selectableOptions =
    mode === "edit" && department
      ? options.filter((o) => o.id !== department.id && !(ownPath && o.path.startsWith(`${ownPath} > `)))
      : options

  // Same "server-searched combobox" pattern as employee-org-sheet.tsx's
  // reporting-manager picker, but resolving to an Employee id (not a
  // CompanyMembership id) — Department.headEmployeeId is an Employee
  // pointer, since a company head shouldn't stop being "the head" if their
  // CompanyMembership row ever gets recreated (see
  // department.mongoose.ts's field comment).
  const [selectedHead, setSelectedHead] = React.useState<{ id: string; label: string } | null>(null)
  const [headQuery, setHeadQuery] = React.useState("")
  const debouncedHeadQuery = useDebouncedValue(headQuery, 300)

  // Seed the current head's display name once, in edit mode — the
  // department doc itself only stores headEmployeeId, no joined name, so a
  // one-off lookup by employeeId is needed (unlike reporting manager, which
  // rides along on the membership's own already-joined fields).
  const { data: currentHeadData } = useQuery({
    ...membershipsListQueryOptions({ companyId, employeeId: department?.headEmployeeId ?? undefined, limit: 1 }),
    enabled: mode === "edit" && !!department?.headEmployeeId,
  })
  React.useEffect(() => {
    const match = currentHeadData?.items[0]
    if (match && !selectedHead) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedHead({ id: match.employeeId, label: match.employeeName })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentHeadData])

  const { data: headSearchData, isFetching: isSearchingHeads } = useQuery({
    ...membershipsListQueryOptions({ companyId, search: debouncedHeadQuery, limit: 20 }),
    enabled: debouncedHeadQuery.trim().length >= 2,
  })
  const headOptions = (headSearchData?.items ?? []).map((m) => ({ id: m.employeeId, label: m.employeeName }))

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string
      code?: string
      description?: string
      parentId?: string | null
      headEmployeeId?: string | null
      holidayCalendarId?: string | null
    }) => createDepartmentAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      code?: string
      description?: string
      parentId?: string | null
      headEmployeeId?: string | null
      holidayCalendarId?: string | null
      isActive?: boolean
    }) => updateDepartmentAction(department?.id ?? "", data),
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
      code: code.trim() || undefined,
      description: description.trim() || undefined,
      parentId,
      headEmployeeId,
      holidayCalendarId,
    }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync({ ...payload, isActive })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? `${result.department.name} created` : `${result.department.name} updated`)
    await queryClient.invalidateQueries({ queryKey: departmentKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Department" : `Edit ${department?.name}`}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Departments can be nested under a parent to build an org structure."
              : "Renaming or moving this department doesn't affect its employees."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="department-name">Name</Label>
            <Input id="department-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="department-code">Code (optional)</Label>
            <Input
              id="department-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="e.g. ENG, HR-01"
              maxLength={20}
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="department-description">Description (optional)</Label>
            <Textarea
              id="department-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Parent department (optional)</Label>
            <Select
              value={parentId ?? "none"}
              onValueChange={(value) => setParentId(value === "none" ? null : value)}
              items={[
                { label: "No parent (top-level)", value: "none" },
                ...selectableOptions.map((o) => ({ label: o.path, value: o.id })),
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No parent (top-level)</SelectItem>
                {selectableOptions.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-3">
            <Label>Department head (optional)</Label>
            <Combobox
              items={headOptions}
              filter={null}
              value={selectedHead}
              onValueChange={(item) => {
                setSelectedHead(item)
                setHeadEmployeeId(item?.id ?? null)
              }}
              onInputValueChange={(value) => setHeadQuery(value)}
              itemToStringLabel={(item) => item?.label ?? ""}
              isItemEqualToValue={(a, b) => a?.id === b?.id}
            >
              <ComboboxInputGroup>
                <ComboboxInput placeholder="Search employees by name…" />
                <ComboboxClear />
              </ComboboxInputGroup>
              <ComboboxContent>
                {isSearchingHeads ? (
                  <ComboboxLoading />
                ) : headQuery.trim().length < 2 ? (
                  <p className="p-3 text-center text-sm text-muted-foreground">
                    Type at least 2 characters to search
                  </p>
                ) : (
                  <ComboboxEmpty>No matching employees found</ComboboxEmpty>
                )}
                {headOptions.map((item) => (
                  <ComboboxItem key={item.id} value={item}>
                    {item.label}
                  </ComboboxItem>
                ))}
              </ComboboxContent>
            </Combobox>
            {selectedHead && (
              <button
                type="button"
                className="self-start text-xs text-muted-foreground underline-offset-2 hover:underline"
                onClick={() => {
                  setSelectedHead(null)
                  setHeadEmployeeId(null)
                }}
              >
                Clear department head
              </button>
            )}
            <p className="text-xs text-muted-foreground">
              Resolves the &quot;department head&quot; approval step (e.g. for leave applications) for
              employees in this department. Leave empty to fall back to the nearest parent
              department that has one set.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <Label>Holiday calendar (optional)</Label>
            <Select
              value={holidayCalendarId ?? "none"}
              onValueChange={(value) => setHolidayCalendarId(value === "none" ? null : value)}
              items={[
                { label: "Use company default", value: "none" },
                ...holidayCalendarOptions.map((o) => ({ label: o.name, value: o.id })),
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Use company default</SelectItem>
                {holidayCalendarOptions.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.name}
                    {o.isDefault ? " (default)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
