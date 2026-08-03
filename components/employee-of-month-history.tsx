"use client"

import * as React from "react"
import { keepPreviousData, useQuery } from "@tanstack/react-query"
import { AwardIcon, PlusIcon } from "lucide-react"

import { employeeOfMonthListQueryOptions } from "@/lib/queries/employee-of-month"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { EmployeeOfMonthPublishDialog } from "@/components/employee-of-month-publish-dialog"
import { Button } from "@/components/ui/button"

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

export function EmployeeOfMonthHistory({
  initialCompanyId,
  canPublish,
}: {
  initialCompanyId?: string
  canPublish: boolean
}) {
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [page, setPage] = React.useState(1)

  const companyId = useActiveCompanyId(initialCompanyId)

  const { data, isPending, isFetching } = useQuery({
    ...employeeOfMonthListQueryOptions({ companyId, page, limit: 12 }),
    placeholderData: keepPreviousData,
  })

  // The list endpoint only returns raw employeeIds (see employee-of-month.mongoose.ts) —
  // resolve them to display names the same way employee-group-form-dialog.tsx
  // resolves pre-existing member ids: one bulk membership lookup, matched by id.
  const { data: membershipsData } = useQuery({
    ...membershipsListQueryOptions({ companyId, limit: 100 }),
    enabled: (data?.items.length ?? 0) > 0,
  })
  const nameByEmployeeId = new Map(
    (membershipsData?.items ?? []).map((m) => [m.employeeId, m.employeeName])
  )

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const limit = data?.limit ?? 12
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Past winners, most recent first.</p>
        {canPublish && (
          <Button size="sm" onClick={() => setDialogOpen(true)}>
            <PlusIcon data-icon="inline-start" />
            Publish Employee of the Month
          </Button>
        )}
      </div>

      <div
        className={`grid gap-3 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${
          isFetching && !isPending ? "opacity-60" : ""
        }`}
      >
        {isPending ? (
          <p className="col-span-full py-12 text-center text-sm text-muted-foreground">Loading…</p>
        ) : items.length === 0 ? (
          <p className="col-span-full py-12 text-center text-sm text-muted-foreground">
            No winners published yet.
          </p>
        ) : (
          items.map((entry) => (
            <div key={entry.id} className="flex flex-col gap-2 rounded-lg border p-4">
              <div className="flex items-center gap-2 text-muted-foreground">
                <AwardIcon className="size-4" />
                <span className="text-xs font-medium uppercase tracking-wide">
                  {MONTH_NAMES[entry.month - 1]} {entry.year}
                </span>
              </div>
              <p className="font-medium">{nameByEmployeeId.get(entry.employeeId) ?? "Unknown employee"}</p>
              <p className="text-sm text-muted-foreground">{entry.citation}</p>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Page {data?.page ?? page} of {totalPages} ({total} total)
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>

      {dialogOpen && (
        <EmployeeOfMonthPublishDialog companyId={companyId} onOpenChange={setDialogOpen} />
      )}
    </div>
  )
}
