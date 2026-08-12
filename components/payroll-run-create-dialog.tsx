"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { createPayrollRunAction } from "@/app/dashboard/payroll-runs/actions"
import { payrollRunKeys } from "@/lib/queries/payroll-runs"
import { Button } from "@/components/ui/button"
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

function currentYearMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`
}

interface PayrollRunCreateDialogProps {
  companyId?: string
  onOpenChange: (open: boolean) => void
}

/**
 * A brand-new draft run is only ever useful once it has a period, so
 * success navigates straight to its detail page (`/dashboard/payroll-runs/[id]`)
 * instead of just closing back to the list — an empty draft row isn't
 * actionable from the list view alone.
 */
export function PayrollRunCreateDialog({ companyId, onOpenChange }: PayrollRunCreateDialogProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth())
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (data: { yearMonth: string }) => createPayrollRunAction(data, companyId),
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!/^\d{4}-\d{2}$/.test(yearMonth)) {
      setFieldError("Choose a valid period")
      return
    }
    setFieldError(null)

    const result = await createMutation.mutateAsync({ yearMonth })
    if ("error" in result) {
      // The backend 409s when a run for that period already exists in any
      // status — surface that distinctly from a generic failure so the user
      // knows to go find the existing run instead of retrying.
      if (result.statusCode === 409) {
        toast.error(`A payroll run for ${yearMonth} already exists.`)
      } else {
        toast.error(result.error)
      }
      return
    }

    toast.success(`Payroll run for ${yearMonth} created`)
    await queryClient.invalidateQueries({ queryKey: payrollRunKeys.all })
    onOpenChange(false)
    router.push(`/dashboard/payroll-runs/${result.payrollRun.id}`)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create Payroll Run</DialogTitle>
          <DialogDescription>
            Starts a new draft run for the chosen period. You&apos;ll calculate and review it before
            approving or releasing.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="payroll-run-period">Period</Label>
            <Input
              id="payroll-run-period"
              type="month"
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
              required
            />
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={createMutation.isPending}>
            {createMutation.isPending ? "Creating…" : "Create"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
