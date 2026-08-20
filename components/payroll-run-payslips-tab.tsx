"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { DownloadIcon } from "lucide-react"

import type { PayrollRunStatus, PayslipListEntry } from "@/lib/api"
import { formatMinorUnits } from "@/lib/format-money"
import { payslipsListQueryOptions } from "@/lib/queries/payroll-runs"
import { Button } from "@/components/ui/button"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"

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

  const columns = React.useMemo<ColumnDef<PayslipListEntry>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => <span className="font-medium">{row.original.employeeName}</span>,
      },
      {
        id: "netPay",
        // String header, right-alignment on the cell — the card needs the "Net
        // Pay" label, and only a string header becomes one.
        header: "Net Pay",
        cell: ({ row }) => (
          <div className="text-right">{formatMinorUnits(row.original.netPayMinorUnits)}</div>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => (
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
                href={`/api/payroll-runs/${runId}/payslips/${row.original.membershipId}${
                  companyId ? `?companyId=${companyId}` : ""
                }`}
              />
            }
          >
            <DownloadIcon data-icon="inline-start" />
            Download PDF
          </Button>
        ),
      },
    ],
    [runId, companyId]
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: payslips,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  // Kept below the hooks: an early return above them would change the hook
  // call order between the released and not-yet-released states.
  if (status !== "released") {
    return (
      <p className="p-4 text-sm text-muted-foreground">
        Payslips are available once this run is released.
      </p>
    )
  }

  return (
    // No toolbar and no pagination on this tab — the endpoint returns every
    // payslip for the run in one unpaged array.
    <ResponsiveDataTable
      table={table}
      columns={columns}
      isPending={isPending}
      emptyMessage="No payslips found."
      mobileCard={{
        // Two data columns only, so the employee is the headline and net pay is
        // the single labelled meta row; the download button pins top-right.
        title: "employee",
        actions: "actions",
      }}
    />
  )
}
