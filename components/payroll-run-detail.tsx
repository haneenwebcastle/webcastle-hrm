"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  approvePayrollRunAction,
  calculatePayrollRunAction,
  deletePayrollRunAction,
  releasePayrollRunAction,
  revertPayrollRunAction,
} from "@/app/dashboard/payroll-runs/actions"
import { formatMinorUnits } from "@/lib/format-money"
import { payrollRunKeys, payrollRunQueryOptions } from "@/lib/queries/payroll-runs"
import { useConfirm } from "@/components/providers/confirm-provider"
import { PayrollRunStatusBadge } from "@/components/payroll-run-status-badge"
import { PayrollRunLineItemsTab } from "@/components/payroll-run-line-items-tab"
import { PayrollRunPayslipsTab } from "@/components/payroll-run-payslips-tab"
import { PayrollRunAdjustmentsTab } from "@/components/payroll-run-adjustments-tab"
import { PayrollRunExportTab } from "@/components/payroll-run-export-tab"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

function formatYearMonth(yearMonth: string): string {
  const [year, month] = yearMonth.split("-")
  const monthIndex = Number(month) - 1
  if (!year || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) return yearMonth
  return `${MONTH_NAMES[monthIndex]} ${year}`
}

interface PayrollRunDetailProps {
  runId: string
  initialCompanyId?: string
  canMutate: boolean
  canApprove: boolean
  canReject: boolean
  canExport: boolean
}

export function PayrollRunDetail({
  runId,
  initialCompanyId,
  canMutate,
  canApprove,
  canReject,
  canExport,
}: PayrollRunDetailProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const companyId = initialCompanyId

  const { data: run, isPending, isError, error } = useQuery(payrollRunQueryOptions(runId, companyId))

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: payrollRunKeys.detail(runId, companyId) })

  const calculateMutation = useMutation({
    mutationFn: () => calculatePayrollRunAction(runId, companyId),
  })
  const approveMutation = useMutation({
    mutationFn: () => approvePayrollRunAction(runId, companyId),
  })
  const revertMutation = useMutation({
    mutationFn: () => revertPayrollRunAction(runId, companyId),
  })
  const releaseMutation = useMutation({
    mutationFn: () => releasePayrollRunAction(runId, companyId),
  })
  const deleteMutation = useMutation({
    mutationFn: () => deletePayrollRunAction(runId, companyId),
  })

  const runLifecycleAction = async (
    mutation: typeof calculateMutation | typeof approveMutation | typeof revertMutation | typeof releaseMutation,
    successMessage: string
  ) => {
    const result = await mutation.mutateAsync()
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(successMessage)
    await invalidate()
  }

  const handleDelete = async () => {
    if (!run) return
    const confirmed = await confirm({
      title: `Delete this draft payroll run?`,
      description: "This can't be undone. Only draft runs can be deleted.",
      confirmLabel: "Delete",
      variant: "destructive",
    })
    if (!confirmed) return
    const result = await deleteMutation.mutateAsync()
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Payroll run deleted")
    router.push("/dashboard/payroll-runs")
  }

  if (isPending) {
    return <p className="text-sm text-muted-foreground">Loading…</p>
  }

  if (isError || !run) {
    return (
      <p className="text-sm text-destructive">
        Failed to load payroll run: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const totals = run.lineItems.reduce(
    (acc, item) => ({
      gross: acc.gross + item.grossEarningsMinorUnits,
      deductions: acc.deductions + item.totalDeductionsMinorUnits,
      net: acc.net + item.netPayMinorUnits,
    }),
    { gross: 0, deductions: 0, net: 0 }
  )

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold">{formatYearMonth(run.yearMonth)}</h2>
              <PayrollRunStatusBadge status={run.status} />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {run.status === "draft" && canMutate && (
                <Button
                  size="sm"
                  disabled={calculateMutation.isPending}
                  onClick={() => void runLifecycleAction(calculateMutation, "Payroll run calculated")}
                >
                  {calculateMutation.isPending ? "Calculating…" : "Calculate"}
                </Button>
              )}
              {run.status === "calculated" && (
                <>
                  {canMutate && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={calculateMutation.isPending}
                      onClick={() => void runLifecycleAction(calculateMutation, "Payroll run recalculated")}
                    >
                      {calculateMutation.isPending ? "Recalculating…" : "Recalculate"}
                    </Button>
                  )}
                  {canApprove && (
                    <Button
                      size="sm"
                      disabled={approveMutation.isPending}
                      onClick={() => void runLifecycleAction(approveMutation, "Payroll run approved")}
                    >
                      {approveMutation.isPending ? "Approving…" : "Approve"}
                    </Button>
                  )}
                </>
              )}
              {run.status === "approved" && (
                <>
                  {canReject && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={revertMutation.isPending}
                      onClick={() => void runLifecycleAction(revertMutation, "Payroll run reverted to calculated")}
                    >
                      {revertMutation.isPending ? "Reverting…" : "Revert to Calculated"}
                    </Button>
                  )}
                  {canApprove && (
                    <Button
                      size="sm"
                      disabled={releaseMutation.isPending}
                      onClick={() => void runLifecycleAction(releaseMutation, "Payroll run released")}
                    >
                      {releaseMutation.isPending ? "Releasing…" : "Release"}
                    </Button>
                  )}
                </>
              )}
              {run.status === "draft" && canMutate && (
                <Button
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  disabled={deleteMutation.isPending}
                  onClick={() => void handleDelete()}
                >
                  Delete
                </Button>
              )}
            </div>
          </div>
          {run.status === "released" && (
            <p className="text-sm text-muted-foreground">This payroll run is finalized.</p>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Gross Earnings</p>
              <p className="text-lg font-semibold tabular-nums">
                {run.lineItems.length > 0 ? formatMinorUnits(totals.gross) : "—"}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Total Deductions</p>
              <p className="text-lg font-semibold tabular-nums">
                {run.lineItems.length > 0 ? formatMinorUnits(totals.deductions) : "—"}
              </p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-xs text-muted-foreground">Net Pay</p>
              <p className="text-lg font-semibold tabular-nums">
                {run.lineItems.length > 0 ? formatMinorUnits(totals.net) : "—"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="line-items">
        <TabsList>
          <TabsTrigger value="line-items">Line Items</TabsTrigger>
          <TabsTrigger value="payslips">Payslips</TabsTrigger>
          <TabsTrigger value="adjustments">Adjustments</TabsTrigger>
          <TabsTrigger value="export">Export</TabsTrigger>
        </TabsList>
        <TabsContent value="line-items">
          <PayrollRunLineItemsTab run={run} companyId={companyId} />
        </TabsContent>
        <TabsContent value="payslips">
          <PayrollRunPayslipsTab runId={runId} status={run.status} companyId={companyId} />
        </TabsContent>
        <TabsContent value="adjustments">
          <PayrollRunAdjustmentsTab
            yearMonth={run.yearMonth}
            status={run.status}
            companyId={companyId}
            canMutate={canMutate}
          />
        </TabsContent>
        <TabsContent value="export">
          <PayrollRunExportTab runId={runId} status={run.status} companyId={companyId} canExport={canExport} />
        </TabsContent>
      </Tabs>
    </div>
  )
}
