"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { SalaryComponent, SalaryComponentPercentageOf, SalaryComponentType } from "@/lib/api"
import {
  createSalaryComponentAction,
  updateSalaryComponentAction,
} from "@/app/dashboard/salary-components/actions"
import { salaryComponentKeys } from "@/lib/queries/salary-components"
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

interface SalaryComponentFormDialogProps {
  mode: "create" | "edit"
  salaryComponent?: SalaryComponent
  companyId?: string
  onOpenChange: (open: boolean) => void
}

const PERCENTAGE_OF_OPTIONS: { label: string; value: SalaryComponentPercentageOf }[] = [
  { label: "Gross Earnings", value: "grossEarnings" },
  { label: "Basic", value: "basic" },
  { label: "CTC", value: "ctc" },
]

/**
 * Statutory (EPF/ESIC/PT/LWF) and formula components are system-seeded / not
 * yet functional respectively — this form only ever lets a user create a
 * "percentage" component (see the task's product note on why "formula"
 * doesn't do anything yet and statutory rows come from the backend seed).
 * calculationType is therefore fixed to "percentage" for create, and not
 * editable at all for edit (isSystem rows can't reach this dialog — see
 * salary-components-table.tsx's disabled Edit action).
 */
export function SalaryComponentFormDialog({
  mode,
  salaryComponent,
  companyId,
  onOpenChange,
}: SalaryComponentFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(salaryComponent?.name ?? "")
  const [code, setCode] = React.useState(salaryComponent?.code ?? "")
  const [type, setType] = React.useState<SalaryComponentType>(salaryComponent?.type ?? "earning")
  const [percentageOf, setPercentageOf] = React.useState<SalaryComponentPercentageOf>(
    salaryComponent?.percentageOf ?? "grossEarnings"
  )
  const [taxable, setTaxable] = React.useState(salaryComponent?.taxable ?? false)
  const [isActive, setIsActive] = React.useState(salaryComponent?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: {
      name: string
      code: string
      type: SalaryComponentType
      calculationType: "percentage"
      percentageOf: SalaryComponentPercentageOf
      taxable: boolean
    }) => createSalaryComponentAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: { name?: string; taxable?: boolean; isActive?: boolean }) =>
      updateSalaryComponentAction(salaryComponent?.id ?? "", data, companyId),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (mode === "create" && code.trim().length < 1) {
      setFieldError("Code is required")
      return
    }
    setFieldError(null)

    const result =
      mode === "create"
        ? await createMutation.mutateAsync({
            name: name.trim(),
            code: code.trim(),
            type,
            calculationType: "percentage",
            percentageOf,
            taxable,
          })
        : await updateMutation.mutateAsync({ name: name.trim(), taxable, isActive })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(
      mode === "create" ? `${result.salaryComponent.name} created` : `${result.salaryComponent.name} updated`
    )
    await queryClient.invalidateQueries({ queryKey: salaryComponentKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Salary Component" : `Edit ${salaryComponent?.name}`}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "A percentage-based earning or deduction line item usable in salary structures."
              : "Code, type, and calculation method can't be changed once a component exists — create a new one instead if those need to differ."}
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="salary-component-name">Name</Label>
            <Input id="salary-component-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="salary-component-code">Code</Label>
            <Input
              id="salary-component-code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="e.g. HRA, SPECIAL_ALLOWANCE"
              maxLength={20}
              disabled={mode === "edit"}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Type</Label>
            <Select
              value={type}
              onValueChange={(value) => setType(value as SalaryComponentType)}
              disabled={mode === "edit"}
              items={[
                { label: "Earning", value: "earning" },
                { label: "Deduction", value: "deduction" },
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="earning">Earning</SelectItem>
                <SelectItem value="deduction">Deduction</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-3">
            <Label>Calculation type</Label>
            <Input value="Percentage" disabled readOnly />
            <p className="text-xs text-muted-foreground">
              Statutory and formula-based components are managed separately and can&apos;t be created here.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <Label>Percentage of</Label>
            <Select
              value={percentageOf}
              onValueChange={(value) => setPercentageOf(value as SalaryComponentPercentageOf)}
              disabled={mode === "edit"}
              items={PERCENTAGE_OF_OPTIONS}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERCENTAGE_OF_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              id="salary-component-taxable"
              checked={taxable}
              onCheckedChange={(checked) => setTaxable(checked === true)}
            />
            <Label htmlFor="salary-component-taxable" className="font-normal">
              Taxable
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
