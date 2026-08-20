"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { PlusIcon } from "lucide-react"

import type { PayrollRun, PayrollRunStatus } from "@/lib/api"
import { formatMinorUnits } from "@/lib/format-money"
import { payrollRunsListQueryOptions } from "@/lib/queries/payroll-runs"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { PayrollRunStatusBadge } from "@/components/payroll-run-status-badge"
import { PayrollRunCreateDialog } from "@/components/payroll-run-create-dialog"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ListToolbar } from "@/components/ui/list-toolbar"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"

const STATUS_FILTER_OPTIONS: { label: string; value: string }[] = [
  { label: "All statuses", value: "all" },
  { label: "Draft", value: "draft" },
  { label: "Calculated", value: "calculated" },
  { label: "Approved", value: "approved" },
  { label: "Released", value: "released" },
]

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

// "YYYY-MM" -> "August 2026" — no existing utility in this codebase handles
// this conversion (format-money.ts is money-only), so a small local helper
// is the simplest fix rather than reaching for a date library for one line.
function formatYearMonth(yearMonth: string): string {
  const [year, month] = yearMonth.split("-")
  const monthIndex = Number(month) - 1
  if (!year || Number.isNaN(monthIndex) || monthIndex < 0 || monthIndex > 11) return yearMonth
  return `${MONTH_NAMES[monthIndex]} ${year}`
}

function sumLineItems(run: PayrollRun) {
  return run.lineItems.reduce(
    (acc, item) => ({
      gross: acc.gross + item.grossEarningsMinorUnits,
      deductions: acc.deductions + item.totalDeductionsMinorUnits,
      net: acc.net + item.netPayMinorUnits,
    }),
    { gross: 0, deductions: 0, net: 0 }
  )
}

interface PayrollRunsTableProps {
  initialStatus: string
  initialCompanyId?: string
  canCreate: boolean
}

export function PayrollRunsTable({ initialStatus, initialCompanyId, canCreate }: PayrollRunsTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [showCreateDialog, setShowCreateDialog] = React.useState(false)

  const companyId = useActiveCompanyId(initialCompanyId)

  const urlStatus = searchParams.get("status") ?? initialStatus
  const status =
    urlStatus && urlStatus !== "all" ? (urlStatus as PayrollRunStatus) : undefined
  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { status, companyId, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...payrollRunsListQueryOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.status === listParams.status
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/payroll-runs?${next.toString()}`)
  }

  const handleStatusFilterChange = (value: string | undefined) => {
    pushParams({ status: value, page: undefined })
  }

  const columns = React.useMemo<ColumnDef<PayrollRun>[]>(
    () => [
      {
        id: "period",
        header: "Period",
        cell: ({ row }) => <span className="font-medium">{formatYearMonth(row.original.yearMonth)}</span>,
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => <PayrollRunStatusBadge status={row.original.status} />,
      },
      {
        id: "employees",
        header: "Employees",
        cell: ({ row }) =>
          row.original.lineItems.length > 0 ? row.original.lineItems.length : "—",
      },
      // The three money columns keep plain *string* headers and carry their
      // right-alignment on the cell instead. ResponsiveDataTable can only turn
      // a string header into a mobile card label (a function header is dropped
      // — see headerLabelById), and an unlabelled currency figure in a card is
      // unreadable, so the label wins and the alignment moves down a level.
      {
        id: "gross",
        header: "Gross",
        cell: ({ row }) => {
          const { gross } = sumLineItems(row.original)
          return (
            <div className="text-right">
              {row.original.lineItems.length > 0 ? formatMinorUnits(gross) : "—"}
            </div>
          )
        },
      },
      {
        id: "deductions",
        header: "Deductions",
        cell: ({ row }) => {
          const { deductions } = sumLineItems(row.original)
          return (
            <div className="text-right">
              {row.original.lineItems.length > 0 ? formatMinorUnits(deductions) : "—"}
            </div>
          )
        },
      },
      {
        id: "net",
        header: "Net",
        cell: ({ row }) => {
          const { net } = sumLineItems(row.original)
          return (
            <div className="text-right">
              {row.original.lineItems.length > 0 ? formatMinorUnits(net) : "—"}
            </div>
          )
        },
      },
      {
        id: "createdAt",
        header: "Created",
        cell: ({ row }) => new Date(row.original.createdAt).toLocaleDateString(),
      },
      {
        id: "actions",
        cell: ({ row }) => (
          <Button variant="outline" size="sm" render={<Link href={`/dashboard/payroll-runs/${row.original.id}`} />}>
            View
          </Button>
        ),
      },
    ],
    []
  )

  const items = data?.items ?? []
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load payroll runs: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* No SearchInput on this screen — payroll runs are identified by period,
          so status is the only narrowing control. */}
      <ListToolbar
        action={
          canCreate && (
            <Button size="sm" onClick={() => setShowCreateDialog(true)}>
              <PlusIcon data-icon="inline-start" />
              Create Payroll Run
            </Button>
          )
        }
        activeFilterCount={status ? 1 : 0}
        onClearFilters={() => handleStatusFilterChange(undefined)}
        filters={
          <Select
            value={status ?? "all"}
            onValueChange={(value) => handleStatusFilterChange(!value || value === "all" ? undefined : value)}
            items={STATUS_FILTER_OPTIONS}
          >
            <SelectTrigger className="w-[180px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_FILTER_OPTIONS.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No payroll runs found."
        mobileCard={{
          // A run is recognised by its period ("August 2026"), not by any of
          // its three money totals — those are the payload, not the identity.
          title: "period",
          // Status is what you scan for next (draft vs released decides whether
          // the figures below are even final), so it earns the subtitle slot.
          subtitle: "status",
          actions: "actions",
          // Gross / Deductions / Net stay as meta rows: three currency figures
          // side by side in a 375px card would each get ~80px and truncate,
          // whereas label:value gives every one of them a full line. Employees
          // and Created ride along in the same list.
          meta: ["employees", "gross", "deductions", "net", "createdAt"],
        }}
      />

      {/* `page` here is the URL param rather than `data?.page`, so Previous /
          Next stay in step with the URL that drives the query even while a
          page transition is still in flight. */}
      <TablePagination
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={(p) => pushParams({ page: String(p) })}
      />

      {showCreateDialog && (
        <PayrollRunCreateDialog companyId={companyId} onOpenChange={setShowCreateDialog} />
      )}
    </div>
  )
}
