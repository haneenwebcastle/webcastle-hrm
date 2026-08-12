"use client"

import { DownloadIcon } from "lucide-react"

import type { PayrollRunStatus } from "@/lib/api"
import { Button } from "@/components/ui/button"

interface PayrollRunExportTabProps {
  runId: string
  status: PayrollRunStatus
  companyId?: string
  canExport: boolean
}

export function PayrollRunExportTab({ runId, status, companyId, canExport }: PayrollRunExportTabProps) {
  // Matches the backend's assertExportable rule (payroll-register.service.ts) —
  // the register needs at least "calculated" numbers to export, "draft" 409s.
  const disabled = status === "draft" || !canExport

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <div>
        <p className="text-sm font-medium">Payroll Register</p>
        <p className="text-sm text-muted-foreground">
          A CSV export of every line item in this run, one row per employee.
        </p>
      </div>
      {status === "draft" && (
        <p className="text-sm text-muted-foreground">
          Calculate this run before exporting its register.
        </p>
      )}
      <Button
        className="self-start"
        disabled={disabled}
        // Rendered as an <a>, not a real <button> — see payroll-run-payslips-tab.tsx's
        // download button for why nativeButton={false} is required here.
        nativeButton={false}
        render={<a href={`/api/payroll-runs/${runId}/register${companyId ? `?companyId=${companyId}` : ""}`} />}
      >
        <DownloadIcon data-icon="inline-start" />
        Download Register (CSV)
      </Button>
    </div>
  )
}
