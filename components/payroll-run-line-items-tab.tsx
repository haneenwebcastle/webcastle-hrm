"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
  type Row,
} from "@tanstack/react-table"

import type { PayrollRun, PayrollRunLineItem } from "@/lib/api"
import { formatMinorUnits } from "@/lib/format-money"
import { allMembershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { Button } from "@/components/ui/button"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"

interface PayrollRunLineItemsTabProps {
  run: PayrollRun
  companyId?: string
}

/**
 * Line items only carry `membershipId` — resolving that to a display name
 * reuses the existing company-memberships list (its `id` field IS the
 * membershipId every payroll/attendance/salary endpoint already keys off)
 * rather than adding a new backend lookup just for this. Uses
 * allMembershipsListQueryOptions (pages through the backend's 100-row max
 * `limit` rather than one large request) since this run's line items can
 * reference any active-or-since-offboarded membership in the company,
 * regardless of company size.
 */
export function PayrollRunLineItemsTab({ run, companyId }: PayrollRunLineItemsTabProps) {
  const { data: memberships, isPending: membershipsPending } = useQuery(
    allMembershipsListQueryOptions({ companyId })
  )

  const nameByMembershipId = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const membership of memberships ?? []) {
      map.set(membership.id, membership.employeeName)
    }
    return map
  }, [memberships])

  const [expandedId, setExpandedId] = React.useState<string | null>(null)

  const resolveName = React.useCallback(
    (membershipId: string) => {
      if (membershipsPending) return "…"
      return nameByMembershipId.get(membershipId) ?? membershipId
    },
    [membershipsPending, nameByMembershipId]
  )

  const toggleExpanded = React.useCallback((membershipId: string) => {
    setExpandedId((current) => (current === membershipId ? null : membershipId))
  }, [])

  const columns = React.useMemo<ColumnDef<PayrollRunLineItem>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => (
          <span className="font-medium">{resolveName(row.original.membershipId)}</span>
        ),
      },
      // Money columns keep plain *string* headers and carry their
      // right-alignment on the cell: ResponsiveDataTable only promotes a string
      // header to a mobile card label, and three unlabelled currency figures
      // stacked in a card would be indistinguishable from each other.
      {
        id: "gross",
        header: "Gross",
        cell: ({ row }) => (
          <div className="text-right">{formatMinorUnits(row.original.grossEarningsMinorUnits)}</div>
        ),
      },
      {
        id: "totalDeductions",
        header: "Total Deductions",
        cell: ({ row }) => (
          <div className="text-right">
            {formatMinorUnits(row.original.totalDeductionsMinorUnits)}
          </div>
        ),
      },
      {
        id: "netPay",
        header: "Net Pay",
        cell: ({ row }) => (
          <div className="text-right">{formatMinorUnits(row.original.netPayMinorUnits)}</div>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) => {
              // The whole row (and, on mobile, the whole card) is also a
              // toggle via onRowClick below. Without stopping propagation the
              // click would run this handler and then the row's, toggling
              // twice and leaving the breakdown exactly as it was.
              event.stopPropagation()
              toggleExpanded(row.original.membershipId)
            }}
          >
            {expandedId === row.original.membershipId ? "Hide breakdown" : "View breakdown"}
          </Button>
        ),
      },
    ],
    [resolveName, toggleExpanded, expandedId]
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: run.lineItems,
    columns,
    getCoreRowModel: getCoreRowModel(),
    // The existing expand state is keyed by membershipId (it was also the
    // row `key` before this became a TanStack table), and
    // ResponsiveDataTable's `expandedRowIds` is keyed by TanStack row id —
    // which defaults to the row index. Making row id === membershipId lets
    // the one piece of state drive both without a translation step.
    getRowId: (lineItem) => lineItem.membershipId,
  })

  // The primitive takes a Set even though only one row can be open at a time,
  // so a single-entry set is the whole mapping.
  const expandedRowIds = React.useMemo(
    () => new Set(expandedId ? [expandedId] : []),
    [expandedId]
  )

  const renderExpanded = React.useCallback((row: Row<PayrollRunLineItem>) => {
    const item = row.original
    return (
      // ResponsiveDataTable supplies the surrounding padding and background
      // (a colSpan cell on desktop, a bordered section inside the card on
      // mobile), so this is just the earnings/deductions split.
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Earnings</p>
          <ul className="flex flex-col gap-1">
            {item.earnings.map((line, index) => (
              <li key={`${line.componentId}-${index}`} className="flex justify-between text-sm">
                <span>{line.name}</span>
                <span className="tabular-nums">{formatMinorUnits(line.amountMinorUnits)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Deductions</p>
          <ul className="flex flex-col gap-1">
            {item.deductions.map((line, index) => (
              <li key={`${line.componentId}-${index}`} className="flex justify-between text-sm">
                <span>{line.name}</span>
                <span className="tabular-nums">{formatMinorUnits(line.amountMinorUnits)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    )
  }, [])

  return (
    <div className="flex flex-col gap-4">
      {/* No toolbar and no pagination: line items arrive embedded in the `run`
          prop, so there is nothing to search, filter or page through. */}
      <ResponsiveDataTable
        table={table}
        columns={columns}
        emptyMessage={
          run.status === "draft" ? "This run hasn't been calculated yet." : "No line items."
        }
        renderExpanded={renderExpanded}
        expandedRowIds={expandedRowIds}
        onRowClick={(row) => toggleExpanded(row.original.membershipId)}
        mobileCard={{
          // An employee's name is what identifies their line; the three money
          // figures are the payload and read far better as label:value rows
          // than as three ~80px columns squeezed into a 375px card.
          title: "employee",
          actions: "actions",
        }}
      />

      {run.skippedMemberships.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
          <p className="text-sm font-medium">Skipped Employees</p>
          <ul className="flex flex-col gap-1">
            {run.skippedMemberships.map((skipped) => (
              <li key={skipped.membershipId} className="text-sm text-muted-foreground">
                {resolveName(skipped.membershipId)} — {skipped.reason}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
