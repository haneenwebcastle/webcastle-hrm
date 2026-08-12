"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import type { PayrollRun, PayrollRunLineItem } from "@/lib/api"
import { formatMinorUnits } from "@/lib/format-money"
import { allMembershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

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

  const resolveName = (membershipId: string) => {
    if (membershipsPending) return "…"
    return nameByMembershipId.get(membershipId) ?? membershipId
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead>Employee</TableHead>
              <TableHead>Gross</TableHead>
              <TableHead>Total Deductions</TableHead>
              <TableHead>Net Pay</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {run.lineItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  {run.status === "draft"
                    ? "This run hasn't been calculated yet."
                    : "No line items."}
                </TableCell>
              </TableRow>
            ) : (
              run.lineItems.map((item) => (
                <LineItemRow
                  key={item.membershipId}
                  item={item}
                  employeeName={resolveName(item.membershipId)}
                  expanded={expandedId === item.membershipId}
                  onToggle={() =>
                    setExpandedId((current) => (current === item.membershipId ? null : item.membershipId))
                  }
                />
              ))
            )}
          </TableBody>
        </Table>
      </div>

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

function LineItemRow({
  item,
  employeeName,
  expanded,
  onToggle,
}: {
  item: PayrollRunLineItem
  employeeName: string
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <>
      <TableRow>
        <TableCell className="font-medium">{employeeName}</TableCell>
        <TableCell>{formatMinorUnits(item.grossEarningsMinorUnits)}</TableCell>
        <TableCell>{formatMinorUnits(item.totalDeductionsMinorUnits)}</TableCell>
        <TableCell>{formatMinorUnits(item.netPayMinorUnits)}</TableCell>
        <TableCell>
          <Button variant="ghost" size="sm" onClick={onToggle}>
            {expanded ? "Hide breakdown" : "View breakdown"}
          </Button>
        </TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={5} className="bg-muted/40">
            <div className="grid grid-cols-1 gap-4 py-2 sm:grid-cols-2">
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
          </TableCell>
        </TableRow>
      )}
    </>
  )
}
