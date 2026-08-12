"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { PlusIcon, TrashIcon } from "lucide-react"

import type { SalaryStructure, SalaryStructureComponentInput } from "@/lib/api"
import {
  createSalaryStructureAction,
  updateSalaryStructureAction,
} from "@/app/dashboard/salary-structures/actions"
import { salaryStructureKeys } from "@/lib/queries/salary-structures"
import { salaryComponentsListQueryOptions } from "@/lib/queries/salary-components"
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

interface SalaryStructureFormDialogProps {
  mode: "create" | "edit"
  salaryStructure?: SalaryStructure
  companyId?: string
  onOpenChange: (open: boolean) => void
}

// One row per selected salary component — mirrors
// SalaryStructureComponentInput plus a locally-carried `name` purely for
// display (the picker resolves it once, on selection; the backend never
// needs it back). `key` is a client-only React list key, stable across
// re-renders even if the same salaryComponentId is briefly duplicated
// mid-edit — using salaryComponentId itself as the key would collide for an
// empty (`""`) newly-added row.
interface ComponentRow {
  key: string
  salaryComponentId: string
  name: string
  value: string
  isBasicComponent: boolean
  includeInPfWage: boolean
}

let rowKeySeq = 0
function nextRowKey(): string {
  rowKeySeq += 1
  return `row-${rowKeySeq}`
}

export function SalaryStructureFormDialog({
  mode,
  salaryStructure,
  companyId,
  onOpenChange,
}: SalaryStructureFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(salaryStructure?.name ?? "")
  const [description, setDescription] = React.useState(salaryStructure?.description ?? "")
  const [isActive, setIsActive] = React.useState(salaryStructure?.isActive ?? true)
  const [rows, setRows] = React.useState<ComponentRow[]>(() =>
    (salaryStructure?.components ?? []).map((c) => ({
      key: nextRowKey(),
      salaryComponentId: c.salaryComponentId,
      name: c.name,
      value: String(c.value),
      isBasicComponent: c.isBasicComponent,
      includeInPfWage: c.includeInPfWage,
    }))
  )
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  // Salary structures in this system are built only from earning components
  // — deduction/statutory components are rejected by the backend if added
  // here (see salary-structure.service.ts's validation), so the picker only
  // ever offers `type: "earning"` ones. Fetching the full component list
  // (not the bare id/name options endpoint) because each row also needs to
  // know the component's `name` for display — the options endpoint already
  // returns that, but this list is what's filtered by type server-side.
  const { data: earningComponentsData } = useQuery(
    salaryComponentsListQueryOptions({ companyId, type: "earning", limit: 100 })
  )
  const earningComponents = earningComponentsData?.items ?? []

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; components: SalaryStructureComponentInput[] }) =>
      createSalaryStructureAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string
      components?: SalaryStructureComponentInput[]
      isActive?: boolean
    }) => updateSalaryStructureAction(salaryStructure?.id ?? "", data, companyId),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const totalPercentage = rows.reduce((sum, row) => sum + (Number(row.value) || 0), 0)

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      { key: nextRowKey(), salaryComponentId: "", name: "", value: "", isBasicComponent: false, includeInPfWage: false },
    ])
  }

  const removeRow = (key: string) => {
    setRows((prev) => prev.filter((row) => row.key !== key))
  }

  const updateRow = (key: string, updates: Partial<ComponentRow>) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...updates } : row)))
  }

  // "Basic component" behaves like a radio button across all rows — checking
  // it on one row unchecks it everywhere else, since exactly one component
  // (at most, per the backend's own refine — this form requires exactly one
  // before submit) can be flagged Basic. "Include in PF wage" has no such
  // exclusivity, handled by the plain per-row Checkbox below instead.
  const setBasicComponent = (key: string) => {
    setRows((prev) => prev.map((row) => ({ ...row, isBasicComponent: row.key === key })))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (rows.length === 0) {
      setFieldError("Add at least one component")
      return
    }
    if (rows.some((row) => !row.salaryComponentId)) {
      setFieldError("Every row needs a selected component")
      return
    }
    if (rows.some((row) => !row.value.trim() || Number.isNaN(Number(row.value)) || Number(row.value) < 0)) {
      setFieldError("Every row needs a valid non-negative percentage value")
      return
    }
    const basicCount = rows.filter((row) => row.isBasicComponent).length
    if (basicCount !== 1) {
      setFieldError("Exactly one component must be flagged as the Basic component")
      return
    }
    setFieldError(null)

    const components: SalaryStructureComponentInput[] = rows.map((row) => ({
      salaryComponentId: row.salaryComponentId,
      value: Number(row.value),
      isBasicComponent: row.isBasicComponent,
      includeInPfWage: row.includeInPfWage,
    }))

    const result =
      mode === "create"
        ? await createMutation.mutateAsync({
            name: name.trim(),
            description: description.trim() || undefined,
            components,
          })
        : await updateMutation.mutateAsync({
            name: name.trim(),
            description: description.trim() || undefined,
            components,
            isActive,
          })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(
      mode === "create" ? `${result.salaryStructure.name} created` : `${result.salaryStructure.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: salaryStructureKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Salary Structure" : `Edit ${salaryStructure?.name}`}</DialogTitle>
          <DialogDescription>
            A named template composed of earning components — saving always resends the complete
            component list, not just what changed.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="salary-structure-name">Name</Label>
            <Input
              id="salary-structure-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="salary-structure-description">Description (optional)</Label>
            <Textarea
              id="salary-structure-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <Label>Components</Label>
              <span className={`text-xs ${totalPercentage === 100 ? "text-muted-foreground" : "text-amber-600"}`}>
                Total: {totalPercentage}%{totalPercentage !== 100 ? " (expected 100%)" : ""}
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {rows.map((row) => {
                // A component already picked on another row shouldn't be
                // offered again — but this row's own current selection must
                // stay in the list even if it isn't (still) type "earning"
                // in the latest fetch, or the trigger would render blank.
                const usedElsewhere = new Set(
                  rows.filter((r) => r.key !== row.key).map((r) => r.salaryComponentId)
                )
                const selectableComponents = earningComponents.filter(
                  (c) => c.id === row.salaryComponentId || !usedElsewhere.has(c.id)
                )
                return (
                  <div key={row.key} className="flex flex-col gap-2 rounded-md border p-3">
                    <div className="flex items-center gap-2">
                      <Select
                        value={row.salaryComponentId || undefined}
                        onValueChange={(value) => {
                          const picked = earningComponents.find((c) => c.id === value)
                          updateRow(row.key, { salaryComponentId: value ?? "", name: picked?.name ?? row.name })
                        }}
                        items={selectableComponents.map((c) => ({ label: c.name, value: c.id }))}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select a component…" />
                        </SelectTrigger>
                        <SelectContent>
                          {selectableComponents.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground"
                        onClick={() => removeRow(row.key)}
                      >
                        <TrashIcon />
                        <span className="sr-only">Remove component</span>
                      </Button>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <div className="flex items-center gap-2">
                        <Label htmlFor={`${row.key}-value`} className="font-normal whitespace-nowrap">
                          Value (%)
                        </Label>
                        <Input
                          id={`${row.key}-value`}
                          type="number"
                          min={0}
                          step="0.01"
                          className="w-28"
                          value={row.value}
                          onChange={(e) => updateRow(row.key, { value: e.target.value })}
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={`${row.key}-basic`}
                          checked={row.isBasicComponent}
                          onCheckedChange={(checked) => {
                            if (checked === true) setBasicComponent(row.key)
                            else updateRow(row.key, { isBasicComponent: false })
                          }}
                        />
                        <Label htmlFor={`${row.key}-basic`} className="font-normal">
                          Basic component
                        </Label>
                      </div>
                      <div className="flex items-center gap-2">
                        <Checkbox
                          id={`${row.key}-pf`}
                          checked={row.includeInPfWage}
                          onCheckedChange={(checked) =>
                            updateRow(row.key, { includeInPfWage: checked === true })
                          }
                        />
                        <Label htmlFor={`${row.key}-pf`} className="font-normal">
                          Include in PF wage
                        </Label>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <Button type="button" variant="outline" size="sm" className="self-start" onClick={addRow}>
              <PlusIcon data-icon="inline-start" />
              Add component
            </Button>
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
