"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"

import type { AuditLogEntry } from "@/lib/api"
import { auditLogListQueryOptions } from "@/lib/queries/audit-log"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

/** Read-only by design — see audit-log.routes.ts's doc comment: no write endpoint exists for this collection at all. */
export function AuditLogViewer({
  initialPage,
  companyId: initialCompanyId,
}: {
  initialPage: number
  // Cookie-derived, only meaningful for (and required by the API for) a
  // Super Admin actor — see audit-log/page.tsx. A non-superadmin's own
  // company is applied server-side regardless. Used only until the Zustand
  // store rehydrates (see `companyId` below) — same live-switch pattern as
  // employees-table.tsx / job-runs-table.tsx.
  companyId?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [expandedId, setExpandedId] = React.useState<string | null>(null)
  const companyId = useActiveCompanyId(initialCompanyId)

  const page = Number(searchParams.get("page") ?? String(initialPage))
  const { data, isPending, isFetching, isError, error } = useQuery({
    ...auditLogListQueryOptions({ page, limit: 20, companyId }),
    placeholderData: keepPreviousData,
  })

  const pushPage = (nextPage: number) => {
    const next = new URLSearchParams(searchParams.toString())
    next.set("page", String(nextPage))
    router.push(`/dashboard/audit-log?${next.toString()}`)
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load audit log: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex flex-col gap-4">
      <div
        className={`overflow-hidden rounded-lg border transition-opacity ${
          isFetching && !isPending ? "opacity-60" : ""
        }`}
      >
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : items.length ? (
              items.map((entry) => (
                <AuditLogRow
                  key={entry.id}
                  entry={entry}
                  expanded={expandedId === entry.id}
                  onToggle={() => setExpandedId((cur) => (cur === entry.id ? null : entry.id))}
                />
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={5} className="h-24 text-center">
                  No audit log entries found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Page {data?.page ?? page} of {totalPages} ({total} total)
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => pushPage(page - 1)}>
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => pushPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}

// "YYYY-MM" -> "August 2026" — same conversion as payroll-runs-table.tsx's
// formatYearMonth (no shared date-format utility exists yet), used below for
// PayrollRun audit entries, which have no name-like field of their own.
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

/**
 * Every recordAudit() call site across the app stores whatever `before`/
 * `after` payload it had on hand — those shapes differ per entity type
 * (WorkType has `name`, Setting/EmailTemplate are keyed by a human `key`
 * string, EmployeeDocument has `originalFileName`, PayrollRunAdjustment has
 * `label`, EmployeeSalaryAssignment has `employeeName`, etc.), but a handful
 * of field names cover the overwhelming majority of them. Reading
 * generically off `after`/`before` here means every entity type gets a
 * readable label for free — new modules don't need a matching change in
 * this component the way they would if this were a per-entityType switch
 * statement — while the raw entityId (the actual, unambiguous foreign key)
 * is still always shown alongside it, never replaced.
 */
const getEntityLabel = (entry: AuditLogEntry): string | null => {
  const payload = (entry.after ?? entry.before) as Record<string, unknown> | null | undefined
  if (!payload || typeof payload !== "object") return null
  const candidate =
    payload.name ??
    payload.key ??
    payload.slug ??
    payload.originalFileName ??
    payload.email ??
    payload.label ??
    payload.employeeName;
  if (typeof candidate === "string" && candidate.length > 0) return candidate
  // PayrollRun's identifying attribute is its pay period, not a name — format
  // it the same human-readable way the rest of the payroll UI does.
  if (typeof payload.yearMonth === "string" && payload.yearMonth.length > 0) {
    return formatYearMonth(payload.yearMonth)
  }
  return null
}

function AuditLogRow({
  entry,
  expanded,
  onToggle,
}: {
  entry: AuditLogEntry
  expanded: boolean
  onToggle: () => void
}) {
  const label = getEntityLabel(entry)
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle}>
        <TableCell className="whitespace-nowrap text-muted-foreground">
          {new Date(entry.createdAt).toLocaleString()}
        </TableCell>
        <TableCell>
          <div className="flex flex-col">
            <span>{entry.actorSnapshot.name}</span>
            <span className="text-xs text-muted-foreground">{entry.actorSnapshot.email}</span>
          </div>
        </TableCell>
        <TableCell>
          <Badge variant="outline">{entry.action}</Badge>
        </TableCell>
        <TableCell title={entry.entityId ?? undefined}>
          {entry.entityType}
          {label && <span className="text-muted-foreground"> · {label}</span>}
          {!label && entry.entityId && <span className="text-muted-foreground"> · {entry.entityId}</span>}
        </TableCell>
        <TableCell className="text-muted-foreground">{expanded ? "Hide" : "Details"}</TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={5} className="bg-muted/30">
            <div className="grid gap-4 py-2 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Before</p>
                <pre className="scrollbar-thin max-h-64 overflow-auto rounded-md bg-background p-2 text-xs">
                  {JSON.stringify(entry.before, null, 2) ?? "null"}
                </pre>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">After</p>
                <pre className="scrollbar-thin max-h-64 overflow-auto rounded-md bg-background p-2 text-xs">
                  {JSON.stringify(entry.after, null, 2) ?? "null"}
                </pre>
              </div>
              {entry.metadata && (
                <div className="md:col-span-2">
                  <p className="mb-1 text-xs font-medium text-muted-foreground">Metadata</p>
                  <pre className="scrollbar-thin max-h-40 overflow-auto rounded-md bg-background p-2 text-xs">
                    {JSON.stringify(entry.metadata, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  )
}
