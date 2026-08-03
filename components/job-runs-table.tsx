"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"

import type { JobRun, JobRunStatus } from "@/lib/api"
import { jobRunsListQueryOptions } from "@/lib/queries/job-runs"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { JobStatusBadge } from "@/components/job-status-badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

const STATUS_OPTIONS: { value: JobRunStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "queued", label: "Queued" },
  { value: "active", label: "Active" },
  { value: "completed", label: "Completed" },
  { value: "failed", label: "Failed" },
]

/** Read-only by design — see job-run.routes.ts's doc comment: jobs are enqueued by the system, never through this API. Mirrors audit-log-viewer.tsx's shape (same "expand a row for the JSON detail" pattern). */
export function JobRunsTable({
  initialPage,
  companyId: initialCompanyId,
}: {
  initialPage: number
  // Cookie-derived, only meaningful for a Super Admin actor — see
  // app/dashboard/jobs/page.tsx. A non-superadmin's own company is applied
  // server-side regardless. Used only until the Zustand store rehydrates
  // (see the `companyId` derivation below) — once it has, switching
  // companies in the sidebar updates this table's query instantly instead
  // of requiring a reload, same pattern as employees-table.tsx.
  companyId?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [expandedId, setExpandedId] = React.useState<string | null>(null)
  const companyId = useActiveCompanyId(initialCompanyId)

  const page = Number(searchParams.get("page") ?? String(initialPage))
  const status = (searchParams.get("status") as JobRunStatus | null) ?? undefined

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...jobRunsListQueryOptions({ page, limit: 20, companyId, status }),
    placeholderData: keepPreviousData,
  })

  const pushParams = (next: { page?: number; status?: string }) => {
    const params = new URLSearchParams(searchParams.toString())
    if (next.page !== undefined) params.set("page", String(next.page))
    if (next.status !== undefined) {
      if (next.status === "all") params.delete("status")
      else params.set("status", next.status)
      params.delete("page")
    }
    router.push(`/dashboard/jobs?${params.toString()}`)
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load job runs: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <Select
          value={status ?? "all"}
          onValueChange={(value) => pushParams({ status: value as string })}
        >
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div
        className={`overflow-hidden rounded-lg border transition-opacity ${
          isFetching && !isPending ? "opacity-60" : ""
        }`}
      >
        <Table>
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead>When</TableHead>
              <TableHead>Queue</TableHead>
              <TableHead>Job</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Attempts</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : items.length ? (
              items.map((run) => (
                <JobRunRow
                  key={run.id}
                  run={run}
                  expanded={expandedId === run.id}
                  onToggle={() => setExpandedId((cur) => (cur === run.id ? null : run.id))}
                />
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center">
                  No job runs found.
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
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => pushParams({ page: page - 1 })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => pushParams({ page: page + 1 })}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}

function JobRunRow({
  run,
  expanded,
  onToggle,
}: {
  run: JobRun
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle}>
        <TableCell className="whitespace-nowrap text-muted-foreground">
          {new Date(run.createdAt).toLocaleString()}
        </TableCell>
        <TableCell>{run.queueName}</TableCell>
        <TableCell>{run.jobName}</TableCell>
        <TableCell>
          <JobStatusBadge status={run.status} />
        </TableCell>
        <TableCell className="text-muted-foreground">{run.attemptsMade}</TableCell>
        <TableCell className="text-muted-foreground">{expanded ? "Hide" : "Details"}</TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={6} className="bg-muted/30">
            <div className="grid gap-4 py-2 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Data</p>
                <pre className="scrollbar-thin max-h-64 overflow-auto rounded-md bg-background p-2 text-xs">
                  {JSON.stringify(run.data, null, 2) ?? "null"}
                </pre>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">
                  {run.status === "failed" ? "Error" : "Result"}
                </p>
                <pre className="scrollbar-thin max-h-64 overflow-auto rounded-md bg-background p-2 text-xs">
                  {run.status === "failed" ? (run.error ?? "null") : JSON.stringify(run.result, null, 2)}
                </pre>
              </div>
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  )
}
