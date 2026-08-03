"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useQuery } from "@tanstack/react-query"

import type { EmailLog, EmailLogStatus } from "@/lib/api"
import { emailLogListQueryOptions } from "@/lib/queries/email-log"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { EmailLogStatusBadge } from "@/components/email-log-status-badge"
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

const STATUS_OPTIONS: { value: EmailLogStatus | "all"; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "sent", label: "Sent" },
  { value: "failed", label: "Failed" },
  { value: "bounced", label: "Bounced" },
]

/** FR-9.6's send log viewer — mirrors job-runs-table.tsx's shape (paginated table, expand a row for detail). Read-only: rows are written internally by whatever actually sent the email. */
export function EmailLogTable({
  initialPage,
  companyId: initialCompanyId,
}: {
  initialPage: number
  // Cookie-derived — see email-log/page.tsx. Used only until the Zustand
  // store rehydrates (see `companyId` below), same live-switch pattern as
  // employees-table.tsx / job-runs-table.tsx / audit-log-viewer.tsx.
  companyId?: string
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [expandedId, setExpandedId] = React.useState<string | null>(null)
  const companyId = useActiveCompanyId(initialCompanyId)

  const page = Number(searchParams.get("page") ?? String(initialPage))
  const status = (searchParams.get("status") as EmailLogStatus | null) ?? undefined

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...emailLogListQueryOptions({ page, limit: 20, companyId, status }),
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
    router.push(`/dashboard/email-log?${params.toString()}`)
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load email log: {error instanceof Error ? error.message : "Unknown error"}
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
        <Select value={status ?? "all"} onValueChange={(value) => pushParams({ status: value as string })}>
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
              <TableHead>To</TableHead>
              <TableHead>Subject</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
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
              items.map((log) => (
                <EmailLogRow
                  key={log.id}
                  log={log}
                  expanded={expandedId === log.id}
                  onToggle={() => setExpandedId((cur) => (cur === log.id ? null : log.id))}
                />
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={6} className="h-24 text-center">
                  No emails sent yet.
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
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => pushParams({ page: page - 1 })}>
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

function EmailLogRow({
  log,
  expanded,
  onToggle,
}: {
  log: EmailLog
  expanded: boolean
  onToggle: () => void
}) {
  return (
    <>
      <TableRow className="cursor-pointer" onClick={onToggle}>
        <TableCell className="whitespace-nowrap text-muted-foreground">
          {new Date(log.createdAt).toLocaleString()}
        </TableCell>
        <TableCell className="max-w-56 truncate">{log.to.join(", ")}</TableCell>
        <TableCell className="max-w-72 truncate">{log.subject}</TableCell>
        <TableCell className="text-muted-foreground">{log.templateType ?? "Ad-hoc"}</TableCell>
        <TableCell>
          <EmailLogStatusBadge status={log.status} />
        </TableCell>
        <TableCell className="text-muted-foreground">{expanded ? "Hide" : "Details"}</TableCell>
      </TableRow>
      {expanded && (
        <TableRow>
          <TableCell colSpan={6} className="bg-muted/30">
            <div className="grid gap-4 py-2 md:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Recipients</p>
                <p className="text-xs">To: {log.to.join(", ") || "—"}</p>
                {log.cc.length > 0 && <p className="text-xs">CC: {log.cc.join(", ")}</p>}
                {log.bcc.length > 0 && <p className="text-xs">BCC: {log.bcc.join(", ")}</p>}
                {log.messageId && <p className="mt-1 text-xs text-muted-foreground">Message ID: {log.messageId}</p>}
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Error</p>
                <pre className="scrollbar-thin max-h-40 overflow-auto rounded-md bg-background p-2 text-xs">
                  {log.error ?? "—"}
                </pre>
              </div>
            </div>
          </TableCell>
        </TableRow>
      )}
    </>
  )
}
