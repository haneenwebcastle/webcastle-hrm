"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { ClassifiedMappingRow, EnrollmentImportResult, MappingRowStatus } from "@/lib/api"
import { importEnrollmentMappingsAction } from "@/app/dashboard/attendance-devices/actions"
import { attendanceDeviceKeys } from "@/lib/queries/attendance-devices"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * Bulk-maps enrollment IDs to employees from a file exported out of the client's
 * existing punch software.
 *
 * Strictly preview-then-apply. This is the one screen in the feature that
 * decides, in bulk, whose payslip a punch lands on — so the operator sees exactly
 * what will happen to every row before anything is written, and only rows that
 * matched a single active employee unambiguously are applied. The same file is
 * re-uploaded to apply; the server re-derives the matching rather than trusting
 * anything this component sends back.
 */
const STATUS_LABELS: Record<MappingRowStatus, string> = {
  ready: "Will be mapped",
  already_mapped: "Already mapped",
  conflict: "Needs attention",
  ambiguous: "Ambiguous",
  not_found: "Not found",
  inactive: "Inactive employee",
}

const STATUS_TONE: Record<MappingRowStatus, "good" | "muted" | "bad"> = {
  ready: "good",
  already_mapped: "muted",
  conflict: "bad",
  ambiguous: "bad",
  not_found: "bad",
  inactive: "bad",
}

export function EnrollmentImportDialog({
  companyId,
  onOpenChange,
}: {
  companyId?: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [file, setFile] = React.useState<File | null>(null)
  const [preview, setPreview] = React.useState<EnrollmentImportResult | null>(null)
  const [applied, setApplied] = React.useState<EnrollmentImportResult | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const run = useMutation({
    mutationFn: async (dryRun: boolean) => {
      const form = new FormData()
      form.append("file", file!)
      form.append("dryRun", dryRun ? "true" : "false")
      if (companyId) form.append("companyId", companyId)
      return importEnrollmentMappingsAction(form)
    },
  })

  const handlePreview = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!file) {
      setError("Choose the mapping file exported from your punch software")
      return
    }
    const response = await run.mutateAsync(true)
    if ("error" in response) {
      setError(response.error)
      return
    }
    setPreview(response.result)
  }

  const handleApply = async () => {
    setError(null)
    const response = await run.mutateAsync(false)
    if ("error" in response) {
      setError(response.error)
      return
    }
    setApplied(response.result)
    await queryClient.invalidateQueries({ queryKey: attendanceDeviceKeys.all })
    toast.success(
      response.result.requeuedPunches > 0
        ? `Mapped ${response.result.applied} employee(s) and applied ${response.result.requeuedPunches} waiting punch(es).`
        : `Mapped ${response.result.applied} employee(s).`
    )
  }

  const shown = applied ?? preview

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Bulk-map enrollment IDs</DialogTitle>
          <DialogDescription>
            Upload the employee list from your punch software. Nothing is saved until you review the
            preview and confirm.
          </DialogDescription>
        </DialogHeader>

        {shown ? (
          <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6">
            {applied && (
              <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">
                Mapped <strong>{applied.applied}</strong> employee(s).
                {applied.requeuedPunches > 0 && (
                  <>
                    {" "}
                    <strong>{applied.requeuedPunches}</strong> punch(es) that were waiting have been
                    applied to their attendance.
                  </>
                )}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {(Object.keys(STATUS_LABELS) as MappingRowStatus[])
                .filter((status) => shown.summary[status] > 0)
                .map((status) => (
                  <Badge
                    key={status}
                    variant={
                      STATUS_TONE[status] === "good"
                        ? "default"
                        : STATUS_TONE[status] === "bad"
                          ? "destructive"
                          : "secondary"
                    }
                  >
                    {STATUS_LABELS[status]}: {shown.summary[status]}
                  </Badge>
                ))}
            </div>

            {shown.matchBy && (
              <p className="text-xs text-muted-foreground">
                Employees were matched by{" "}
                <strong>
                  {shown.matchBy === "email"
                    ? "email"
                    : shown.matchBy === "employeeCode"
                      ? "employee code"
                      : "name"}
                </strong>
                {shown.matchBy === "name" &&
                  " — names aren't unique, so anything ambiguous is listed below rather than guessed."}
              </p>
            )}

            <RowList rows={shown.rows} />

            {shown.parseIssues.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Rows that couldn&apos;t be read
                </span>
                <ul className="max-h-32 overflow-y-auto rounded-lg border text-xs">
                  {shown.parseIssues.map((issue, index) => (
                    <li key={`${issue.line}-${index}`} className="border-b px-3 py-1.5 last:border-b-0">
                      <span className="text-muted-foreground">Line {issue.line}:</span> {issue.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        ) : (
          <form
            onSubmit={(e) => void handlePreview(e)}
            className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6"
          >
            <div className="flex flex-col gap-3">
              <Label htmlFor="mapping-file">Employee list</Label>
              <Input
                id="mapping-file"
                type="file"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                Needs a column for the enrollment / device ID, plus one to identify the employee —
                email, employee code, or name. Email or code is safest; names can be duplicated.
              </p>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
          </form>
        )}

        <DialogFooter>
          {applied ? (
            <DialogClose render={<Button />}>Done</DialogClose>
          ) : preview ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setPreview(null)
                  setFile(null)
                }}
              >
                Choose another file
              </Button>
              <Button
                onClick={() => void handleApply()}
                disabled={run.isPending || preview.summary.ready === 0}
              >
                {run.isPending
                  ? "Applying…"
                  : preview.summary.ready === 0
                    ? "Nothing to apply"
                    : `Map ${preview.summary.ready} employee(s)`}
              </Button>
            </>
          ) : (
            <>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button onClick={(e) => void handlePreview(e)} disabled={run.isPending}>
                {run.isPending ? "Checking…" : "Preview"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/**
 * Problem rows first, then everything else. An operator's job here is to deal
 * with the exceptions — burying twelve conflicts under two hundred successful
 * matches is how they get missed.
 */
function RowList({ rows }: { rows: ClassifiedMappingRow[] }) {
  const sorted = React.useMemo(() => {
    const priority: Record<MappingRowStatus, number> = {
      conflict: 0,
      ambiguous: 1,
      not_found: 2,
      inactive: 3,
      ready: 4,
      already_mapped: 5,
    }
    return [...rows].sort((a, b) => priority[a.status] - priority[b.status] || a.line - b.line)
  }, [rows])

  return (
    <ul className="max-h-72 divide-y overflow-y-auto rounded-lg border text-sm">
      {sorted.map((row) => (
        <li key={`${row.line}-${row.enrollmentId}`} className="flex items-start gap-3 px-3 py-2">
          <span className="w-16 shrink-0 font-medium tabular-nums">{row.enrollmentId}</span>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="truncate">{row.matchedName ?? row.identifier}</span>
            <span className="text-xs text-muted-foreground">{row.detail}</span>
          </div>
          <Badge
            variant={
              STATUS_TONE[row.status] === "good"
                ? "default"
                : STATUS_TONE[row.status] === "bad"
                  ? "destructive"
                  : "secondary"
            }
            className="shrink-0"
          >
            {STATUS_LABELS[row.status]}
          </Badge>
        </li>
      ))}
    </ul>
  )
}
