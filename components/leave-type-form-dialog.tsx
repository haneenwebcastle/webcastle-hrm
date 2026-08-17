"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
  LeaveAccrualFrequency,
  LeaveGenderEligibility,
  LeaveType,
  LeaveTypeFormData,
  LeaveUnitGranularity,
} from "@/lib/api"
import { createLeaveTypeAction, updateLeaveTypeAction } from "@/app/dashboard/leave-types/actions"
import { leaveTypeKeys } from "@/lib/queries/leave-types"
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

interface LeaveTypeFormDialogProps {
  mode: "create" | "edit"
  leaveType?: LeaveType
  companyId?: string
  onOpenChange: (open: boolean) => void
}

const ACCRUAL_OPTIONS: { label: string; value: LeaveAccrualFrequency }[] = [
  { label: "None (fixed pool, granted once per year)", value: "none" },
  { label: "Monthly accrual", value: "monthly" },
  { label: "Yearly accrual", value: "yearly" },
]

const GENDER_OPTIONS: { label: string; value: LeaveGenderEligibility }[] = [
  { label: "All employees", value: "all" },
  { label: "Male only", value: "male" },
  { label: "Female only", value: "female" },
]

const GRANULARITY_OPTIONS: { label: string; value: LeaveUnitGranularity }[] = [
  { label: "Full day", value: "full_day" },
  { label: "Half day", value: "half_day" },
  { label: "Hourly", value: "hourly" },
]

export function LeaveTypeFormDialog({ mode, leaveType, companyId, onOpenChange }: LeaveTypeFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(leaveType?.name ?? "")
  const [code, setCode] = React.useState(leaveType?.code ?? "")
  const [description, setDescription] = React.useState(leaveType?.description ?? "")
  const [isPaid, setIsPaid] = React.useState(leaveType?.isPaid ?? true)
  const [accrualFrequency, setAccrualFrequency] = React.useState<LeaveAccrualFrequency>(
    leaveType?.accrualFrequency ?? "none"
  )
  const [accrualAmountPerPeriod, setAccrualAmountPerPeriod] = React.useState(
    String(leaveType?.accrualAmountPerPeriod ?? 0)
  )
  const [annualEntitlement, setAnnualEntitlement] = React.useState(
    String(leaveType?.annualEntitlement ?? 0)
  )
  const [carryForwardCap, setCarryForwardCap] = React.useState(String(leaveType?.carryForwardCap ?? 0))
  const [monthlyUsageCap, setMonthlyUsageCap] = React.useState(String(leaveType?.monthlyUsageCap ?? 0))
  const [allowEncashment, setAllowEncashment] = React.useState(leaveType?.allowEncashment ?? false)
  const [maxEncashmentDays, setMaxEncashmentDays] = React.useState(
    leaveType?.maxEncashmentDays != null ? String(leaveType.maxEncashmentDays) : ""
  )
  const [genderEligibility, setGenderEligibility] = React.useState<LeaveGenderEligibility>(
    leaveType?.genderEligibility ?? "all"
  )
  const [minTenureMonths, setMinTenureMonths] = React.useState(String(leaveType?.minTenureMonths ?? 0))
  const [noticePeriodDays, setNoticePeriodDays] = React.useState(String(leaveType?.noticePeriodDays ?? 0))
  const [unitGranularity, setUnitGranularity] = React.useState<LeaveUnitGranularity>(
    leaveType?.unitGranularity ?? "half_day"
  )
  const [requiresApproval, setRequiresApproval] = React.useState(leaveType?.requiresApproval ?? true)
  const [isCompOff, setIsCompOff] = React.useState(leaveType?.isCompOff ?? false)
  const [isActive, setIsActive] = React.useState(leaveType?.isActive ?? true)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: LeaveTypeFormData) => createLeaveTypeAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: Partial<LeaveTypeFormData> & { isActive?: boolean }) =>
      updateLeaveTypeAction(leaveType?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    setFieldError(null)

    const payload: LeaveTypeFormData = {
      name: name.trim(),
      code: code.trim() || undefined,
      description: description.trim() || undefined,
      isPaid,
      accrualFrequency,
      accrualAmountPerPeriod: Number(accrualAmountPerPeriod) || 0,
      annualEntitlement: Number(annualEntitlement) || 0,
      carryForwardCap: Number(carryForwardCap) || 0,
      monthlyUsageCap: Number(monthlyUsageCap) || 0,
      allowEncashment,
      maxEncashmentDays: allowEncashment && maxEncashmentDays ? Number(maxEncashmentDays) : null,
      genderEligibility,
      minTenureMonths: Number(minTenureMonths) || 0,
      noticePeriodDays: Number(noticePeriodDays) || 0,
      unitGranularity,
      requiresApproval,
      isCompOff,
    }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync({ ...payload, isActive })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? `${result.leaveType.name} created` : `${result.leaveType.name} updated`)
    await queryClient.invalidateQueries({ queryKey: leaveTypeKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Leave Type" : `Edit ${leaveType?.name}`}</DialogTitle>
          <DialogDescription>e.g. Casual Leave, Sick Leave, Earned Leave.</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-type-name">Name</Label>
              <Input id="leave-type-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-type-code">Short code (optional)</Label>
              <Input
                id="leave-type-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="e.g. CL"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="leave-type-description">Description (optional)</Label>
            <Textarea
              id="leave-type-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Label>Accrual</Label>
              <Select
                value={accrualFrequency}
                onValueChange={(value) => setAccrualFrequency(value as LeaveAccrualFrequency)}
                items={ACCRUAL_OPTIONS}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ACCRUAL_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {accrualFrequency !== "none" && (
              <div className="flex flex-col gap-3">
                <Label htmlFor="leave-type-accrual-amount">Days credited per {accrualFrequency === "monthly" ? "month" : "year"}</Label>
                <Input
                  id="leave-type-accrual-amount"
                  type="number"
                  min={0}
                  step={0.5}
                  value={accrualAmountPerPeriod}
                  onChange={(e) => setAccrualAmountPerPeriod(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-type-annual-entitlement" className="whitespace-nowrap">
                Annual entitlement (days)
              </Label>
              <Input
                id="leave-type-annual-entitlement"
                type="number"
                min={0}
                step={0.5}
                value={annualEntitlement}
                onChange={(e) => setAnnualEntitlement(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-type-carry-forward" className="whitespace-nowrap">
                Carry-forward cap (days)
              </Label>
              <Input
                id="leave-type-carry-forward"
                type="number"
                min={0}
                step={0.5}
                value={carryForwardCap}
                onChange={(e) => setCarryForwardCap(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-type-min-tenure" className="whitespace-nowrap">
                Min. tenure (months)
              </Label>
              <Input
                id="leave-type-min-tenure"
                type="number"
                min={0}
                value={minTenureMonths}
                onChange={(e) => setMinTenureMonths(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-type-notice-period" className="whitespace-nowrap">
                Notice period (days)
              </Label>
              <Input
                id="leave-type-notice-period"
                type="number"
                min={0}
                value={noticePeriodDays}
                onChange={(e) => setNoticePeriodDays(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label htmlFor="leave-type-monthly-cap" className="whitespace-nowrap">
                Monthly usage cap (days)
              </Label>
              <Input
                id="leave-type-monthly-cap"
                type="number"
                min={0}
                step={0.5}
                value={monthlyUsageCap}
                onChange={(e) => setMonthlyUsageCap(e.target.value)}
                placeholder="0 = no cap"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Label>Gender eligibility</Label>
              <Select
                value={genderEligibility}
                onValueChange={(value) => setGenderEligibility(value as LeaveGenderEligibility)}
                items={GENDER_OPTIONS}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GENDER_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-3">
              <Label>Smallest unit</Label>
              <Select
                value={unitGranularity}
                onValueChange={(value) => setUnitGranularity(value as LeaveUnitGranularity)}
                items={GRANULARITY_OPTIONS}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GRANULARITY_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Checkbox id="leave-type-paid" checked={isPaid} onCheckedChange={(c) => setIsPaid(c === true)} />
              <Label htmlFor="leave-type-paid" className="font-normal">
                This is a paid leave type
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="leave-type-requires-approval"
                checked={requiresApproval}
                onCheckedChange={(c) => setRequiresApproval(c === true)}
              />
              <Label htmlFor="leave-type-requires-approval" className="font-normal">
                Applications require approval
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="leave-type-allow-encashment"
                checked={allowEncashment}
                onCheckedChange={(c) => setAllowEncashment(c === true)}
              />
              <Label htmlFor="leave-type-allow-encashment" className="font-normal">
                Allow encashment
              </Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="leave-type-is-comp-off"
                checked={isCompOff}
                onCheckedChange={(c) => setIsCompOff(c === true)}
              />
              <Label htmlFor="leave-type-is-comp-off" className="font-normal">
                This is the compensatory leave (comp-off) type — only one per company; setting this clears the flag
                from any other leave type
              </Label>
            </div>
            {allowEncashment && (
              <div className="flex flex-col gap-3 pl-6">
                <Label htmlFor="leave-type-max-encashment">Max encashable days</Label>
                <Input
                  id="leave-type-max-encashment"
                  type="number"
                  min={0}
                  step={0.5}
                  className="max-w-40"
                  value={maxEncashmentDays}
                  onChange={(e) => setMaxEncashmentDays(e.target.value)}
                />
              </div>
            )}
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
