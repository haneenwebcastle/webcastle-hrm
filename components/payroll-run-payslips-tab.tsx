"use client"

import { useQuery } from "@tanstack/react-query"
import { DownloadIcon } from "lucide-react"

import type { PayrollRunStatus } from "@/lib/api"
import { formatMinorUnits } from "@/lib/format-money"
import { payslipsListQueryOptions } from "@/lib/queries/payroll-runs"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

interface PayrollRunPayslipsTabProps {
  runId: string
  status: PayrollRunStatus
  companyId?: string
}

export function PayrollRunPayslipsTab({ runId, status, companyId }: PayrollRunPayslipsTabProps) {
  // The backend 409s listPayslips for any status other than "released" — the
  // query is only enabled once that's true, both to skip a guaranteed-failing
  // request and to show a friendlier empty-state message instead of an error.
  const { data: payslips = [], isPending } = useQuery({
    ...payslipsListQueryOptions(runId, companyId),
    enabled: status === "released",
  })

  if (status !== "released") {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Payslips are available once this run is released.
      </p>
    )
  }

  return (
    <div className="overflow-hidden rounded-lg border">
      <Table>
        <TableHeader className="bg-muted">
          <TableRow>
            <TableHead>Employee</TableHead>
            <TableHead>Net Pay</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {isPending ? (
            <TableRow>
              <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                Loading…
              </TableCell>
            </TableRow>
          ) : payslips.length === 0 ? (
            <TableRow>
              <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                No payslips found.
              </TableCell>
            </TableRow>
          ) : (
            payslips.map((payslip) => (
              <TableRow key={payslip.membershipId}>
                <TableCell className="font-medium">{payslip.employeeName}</TableCell>
                <TableCell>{formatMinorUnits(payslip.netPayMinorUnits)}</TableCell>
                <TableCell>
                  <Button
                    variant="outline"
                    size="sm"
                    // Rendered as an <a>, not a real <button> — nativeButton
                    // defaults to true in Base UI's Button primitive, which
                    // warns ("expected a native <button>...") whenever the
                    // rendered element isn't one. See employee-documents-
                    // sheet.tsx's download button for the same fix.
                    nativeButton={false}
                    render={
                      <a
                        href={`/api/payroll-runs/${runId}/payslips/${payslip.membershipId}${
                          companyId ? `?companyId=${companyId}` : ""
                        }`}
                      />
                    }
                  >
                    <DownloadIcon data-icon="inline-start" />
                    Download PDF
                  </Button>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  )
}
