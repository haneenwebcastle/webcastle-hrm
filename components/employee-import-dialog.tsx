"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { EmployeeImportResult, EmployeeRowStatus } from "@/lib/api"
import { importEmployeesAction } from "@/app/dashboard/employees/actions"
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
 * Bulk employee onboarding from an HR roster file.
 *
 * Strictly preview-then-apply, for a stronger reason than the enrollment
 * mapping's: this creates LOGINS for real people, and it can't be cleanly
 * undone once attendance or payroll references the row. The operator sees every
 * row's outcome before anything is written, and only unambiguous rows are
 * applied. The same file is re-uploaded to apply — the server re-derives the
 * classification rather than trusting anything this component sends back, so a
 * row the preview rejected can't be smuggled into the write.
 */

const STATUS_LABELS: Record<EmployeeRowStatus, string> = {
  ready: "Will be created",
  already_exists: "Already has an account",
  invalid_email: "Bad email",
  duplicate_email_in_file: "Duplicate in file",
  duplicate_code_in_file: "Duplicate code in file",
  code_taken: "Code already used",
  unknown_department: "Unknown department",
}

const STATUS_TONE: Record<EmployeeRowStatus, "good" | "muted" | "bad"> = {
  ready: "good",
  already_exists: "muted",
  invalid_email: "bad",
  duplicate_email_in_file: "bad",
  duplicate_code_in_file: "bad",
  code_taken: "bad",
  unknown_department: "bad",
}

/** Summary keys in the same order as STATUS_LABELS, so the badges read predictably. */
const SUMMARY_KEYS: Record<EmployeeRowStatus, keyof EmployeeImportResult["summary"]> = {
  ready: "ready",
  already_exists: "alreadyExists",
  invalid_email: "invalidEmail",
  duplicate_email_in_file: "duplicateEmailInFile",
  duplicate_code_in_file: "duplicateCodeInFile",
  code_taken: "codeTaken",
  unknown_department: "unknownDepartment",
}

export function EmployeeImportDialog({
  companyId,
  onOpenChange,
}: {
  companyId?: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [file, setFile] = React.useState<File | null>(null)
  const [preview, setPreview] = React.useState<EmployeeImportResult | null>(null)
  const [applied, setApplied] = React.useState<EmployeeImportResult | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  const run = useMutation({
    mutationFn: async (dryRun: boolean) => {
      // FormData rather than passing the File directly: a File isn't a
      // serialisable Server Action argument.
      const form = new FormData()
      form.append("file", file!)
      form.append("dryRun", dryRun ? "true" : "false")
      if (companyId) form.append("companyId", companyId)
      return importEmployeesAction(form)
    },
  })

  const handlePreview = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!file) {
      setError("Choose the roster file")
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
    // Everything, not a targeted key: creating employees changes the directory,
    // the org chart, department head counts and every employee picker in the app.
    await queryClient.invalidateQueries()
    const created = response.result.created ?? 0
    const failed = response.result.failed?.length ?? 0
    if (failed > 0) {
      toast.warning(`Created ${created} employee(s), ${failed} failed — see the list.`)
    } else {
      toast.success(`Created ${created} employee(s).`)
    }
  }

  const shown = applied ?? preview
  const readyCount = shown?.summary.ready ?? 0

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Import employees</DialogTitle>
          <DialogDescription>
            Upload a roster with each person&apos;s name and email. Nothing is saved until you
            review the preview and confirm.
          </DialogDescription>
        </DialogHeader>

        {shown ? (
          <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6">
            {applied && (
              <p className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3 text-sm">
                Created <strong>{applied.created ?? 0}</strong> employee(s). They sign in with
                Google using the email address in this file.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              {(Object.keys(STATUS_LABELS) as EmployeeRowStatus[])
                .filter((status) => shown.summary[SUMMARY_KEYS[status]] > 0)
                .map((status) => (
                  <Badge
                    key={status}
                    variant={STATUS_TONE[status] === "bad" ? "destructive" : "default"}
                  >
                    {STATUS_LABELS[status]}: {shown.summary[SUMMARY_KEYS[status]]}
                  </Badge>
                ))}
            </div>

            {/* Stated plainly, because a roster missing these columns imports
                people with no employee code — which then silently fails to
                match the biometric device's punches later. */}
            {!shown.columnsFound.employeeCode && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
                This file has no <strong>employee code</strong> column. Everyone will be created
                without one, so punches from your attendance device won&apos;t match them until you
                add the codes.
              </p>
            )}

            {shown.issueCount > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Rows that couldn&apos;t be read
                  {shown.issueCount > shown.issues.length &&
                    ` (first ${shown.issues.length} of ${shown.issueCount})`}
                </span>
                <ul className="max-h-32 overflow-y-auto rounded-lg border text-xs">
                  {shown.issues.map((issue, index) => (
                    <li key={`${issue.line}-${index}`} className="border-b px-3 py-1.5 last:border-b-0">
                      <span className="text-muted-foreground">Line {issue.line}:</span>{" "}
                      {issue.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(applied?.failed?.length ?? 0) > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-destructive">
                  Failed while saving — safe to re-run this file, already-created rows are skipped
                </span>
                <ul className="max-h-32 overflow-y-auto rounded-lg border text-xs">
                  {applied?.failed?.map((f, index) => (
                    <li key={`${f.line}-${index}`} className="border-b px-3 py-1.5 last:border-b-0">
                      <span className="text-muted-foreground">Line {f.line}:</span> {f.email} —{" "}
                      {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                {shown.rowCount > shown.rows.length
                  ? `Rows needing attention first (showing ${shown.rows.length} of ${shown.rowCount})`
                  : `All ${shown.rowCount} row(s)`}
              </span>
              <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border">
                {shown.rows.map((row) => (
                  <li key={row.line} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-medium">{row.name}</span>
                      <span className="truncate text-xs text-muted-foreground">
                        {row.email}
                        {row.employeeCode && ` · ${row.employeeCode}`}
                        {row.departmentName && ` · ${row.departmentName}`}
                      </span>
                      {row.detail && (
                        <span className="text-xs text-muted-foreground">{row.detail}</span>
                      )}
                    </div>
                    <Badge
                      variant={STATUS_TONE[row.status] === "bad" ? "destructive" : "default"}
                    >
                      {STATUS_LABELS[row.status]}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        ) : (
          <form
            onSubmit={(e) => void handlePreview(e)}
            className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6"
          >
            <div className="flex flex-col gap-3">
              <Label htmlFor="roster-file">Roster file</Label>
              <Input
                id="roster-file"
                type="file"
                // No accept filter: HR exports arrive as .csv/.txt/.xls and
                // browsers report their MIME types inconsistently, so filtering
                // would hide legitimate files. The parser validates instead.
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                Needs a <strong>name</strong> column and an <strong>email</strong> column. Employee
                code, department and joining date are used if present. Column names and order
                don&apos;t matter.
              </p>
            </div>

            <p className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-xs">
              The email must be the person&apos;s real Google account — that&apos;s what they sign
              in with. An employee created with a guessed address can&apos;t log in.
            </p>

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
              <Button onClick={() => void handleApply()} disabled={run.isPending || readyCount === 0}>
                {run.isPending ? "Creating…" : `Create ${readyCount} employee(s)`}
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
