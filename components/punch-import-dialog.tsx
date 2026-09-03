"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AttendanceDevice, PunchImportResult } from "@/lib/api"
import { importPunchFileAction } from "@/app/dashboard/attendance-devices/actions"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

/**
 * Uploads a punch export from any vendor's software.
 *
 * Deliberately shows a detailed RESULT rather than a bare "success" toast. The
 * counts are the only way an operator can tell a healthy re-import (mostly
 * duplicates, which is expected and harmless) from a real problem (everything
 * unmapped, meaning nobody's enrollment ids are registered) — and getting that
 * wrong silently is how punches sit unmatched until payroll.
 */
export function PunchImportDialog({
  companyId,
  devices,
  onOpenChange,
}: {
  companyId?: string
  devices: AttendanceDevice[]
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [deviceId, setDeviceId] = React.useState(devices[0]?.id ?? "")
  const [dayFirst, setDayFirst] = React.useState(true)
  const [companyFilter, setCompanyFilter] = React.useState("")
  const [file, setFile] = React.useState<File | null>(null)
  const [error, setError] = React.useState<string | null>(null)
  const [result, setResult] = React.useState<PunchImportResult | null>(null)

  // The two format questions below only apply to some providers, and asking
  // them anyway invites a wrong answer. eTimeTrackLite writes month-name dates
  // (31-Jul-2026), which are unambiguous, so day-first/month-first is
  // meaningless for it; conversely it's the only provider whose export can span
  // several companies, so it's the only one that needs the company field.
  const provider = devices.find((d) => d.id === deviceId)?.providerKey
  const isETimeTrackLite = provider === "essl_etimetracklite"

  const mutation = useMutation({
    mutationFn: async () => {
      // FormData rather than passing the File directly: a File isn't a
      // serialisable Server Action argument, and base64-encoding a 25MB log to
      // work around that would be slower and memory-hostile.
      const form = new FormData()
      form.append("file", file!)
      form.append("deviceId", deviceId)
      if (companyId) form.append("companyId", companyId)
      form.append("dayFirstDates", dayFirst ? "true" : "false")
      if (companyFilter.trim()) form.append("companyFilter", companyFilter.trim())
      return importPunchFileAction(form)
    },
  })

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!deviceId) {
      setError("Choose which device this file came from")
      return
    }
    if (!file) {
      setError("Choose a punch log file")
      return
    }
    const response = await mutation.mutateAsync()
    if ("error" in response) {
      setError(response.error)
      return
    }
    setResult(response.result)
    await queryClient.invalidateQueries({ queryKey: attendanceDeviceKeys.all })
    if (response.result.unmapped > 0) {
      toast.warning(
        `${response.result.unmapped} punch(es) couldn't be matched to an employee — see the review queue`
      )
    } else {
      toast.success(`${response.result.accepted} punch(es) imported`)
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Import punches</DialogTitle>
          <DialogDescription>
            Upload the raw attendance log exported from your device software. Re-importing the same
            file is safe — duplicates are ignored.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6">
            <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Row label="Rows read" value={result.received} />
              <Row label="Imported" value={result.accepted} tone={result.accepted > 0 ? "good" : undefined} />
              <Row label="Already had" value={result.duplicate} />
              {/* Shown separately from "Already had", and warned on. Conflating
                  the two hid real data loss: a bug was discarding 87% of an
                  import as double-taps, all reported under the one number an
                  operator is trained to ignore. */}
              <Row
                label="Merged double-taps"
                value={result.debounced}
                tone={result.debounced > result.accepted ? "warn" : undefined}
              />
              <Row
                label="Need mapping"
                value={result.unmapped}
                tone={result.unmapped > 0 ? "warn" : undefined}
              />
              <Row
                label="Couldn't read"
                value={result.rejected}
                tone={result.rejected > 0 ? "warn" : undefined}
              />
              <Row label="Attendance days updated" value={result.attendanceRowsTouched} />
            </dl>

            {result.unmapped > 0 && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm">
                Some punches are from enrollment IDs this system doesn&apos;t recognise yet. Open the
                <strong> Review queue</strong> tab to say who they belong to — their attendance will
                be filled in automatically once you do.
              </p>
            )}

            {result.issues.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-muted-foreground">
                  Rows that couldn&apos;t be read
                  {result.issueCount > result.issues.length && ` (first ${result.issues.length} of ${result.issueCount})`}
                </span>
                <ul className="max-h-40 overflow-y-auto rounded-lg border text-xs">
                  {result.issues.map((issue, index) => (
                    <li key={`${issue.line}-${index}`} className="border-b px-3 py-1.5 last:border-b-0">
                      <span className="text-muted-foreground">Line {issue.line}:</span> {issue.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6"
          >
            <div className="flex flex-col gap-3">
              <Label>Device</Label>
              <Select
                value={deviceId}
                onValueChange={(value) => setDeviceId(value ?? "")}
                items={devices.map((d) => ({ label: d.name, value: d.id }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Choose a device" />
                </SelectTrigger>
                <SelectContent>
                  {devices.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {devices.length === 0 && (
                <p className="text-xs text-destructive">
                  Add a device first — punches have to be attributed to one.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3">
              <Label htmlFor="punch-file">Punch log file</Label>
              <Input
                id="punch-file"
                type="file"
                // No accept filter: vendor exports are .csv/.txt/.dat/.xls and
                // browsers report their MIME types inconsistently, so filtering
                // would hide legitimate files. The parser validates instead.
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              <p className="text-xs text-muted-foreground">
                {isETimeTrackLite
                  ? "The \"Attendance Logs\" export from eTimeTrackLite, with a PunchRecords column."
                  : "CSV, TSV, TXT or DAT. Export the raw log, not a summary report."}
              </p>
            </div>

            {isETimeTrackLite && (
              <div className="flex flex-col gap-3">
                <Label htmlFor="punch-company">Company in the file</Label>
                <Input
                  id="punch-company"
                  value={companyFilter}
                  placeholder="e.g. WC"
                  onChange={(e) => setCompanyFilter(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">
                  Only needed if the export covers more than one company. Leave blank to import
                  everything — if the file does turn out to span several, the import stops and tells
                  you which values it found, rather than guessing whose punches these are.
                </p>
              </div>
            )}

            {!isETimeTrackLite && (
            <div className="flex flex-col gap-3">
              <Label>Date format in the file</Label>
              <Select
                value={dayFirst ? "day" : "month"}
                onValueChange={(value) => setDayFirst(value !== "month")}
                items={[
                  { label: "Day first — 20/08/2026", value: "day" },
                  { label: "Month first — 08/20/2026", value: "month" },
                ]}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="day">Day first — 20/08/2026</SelectItem>
                  <SelectItem value="month">Month first — 08/20/2026</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Only matters for dates like 05/08/2026, which is valid either way. Dates that can
                only be read one way are detected automatically.
              </p>
            </div>
            )}

            {error && <p className="text-sm text-destructive">{error}</p>}
          </form>
        )}

        <DialogFooter>
          {result ? (
            <DialogClose render={<Button />}>Done</DialogClose>
          ) : (
            <>
              <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
              <Button
                onClick={(e) => void handleSubmit(e)}
                disabled={mutation.isPending || devices.length === 0}
              >
                {mutation.isPending ? "Importing…" : "Import"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Row({ label, value, tone }: { label: string; value: number; tone?: "good" | "warn" }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>
        {tone ? (
          <Badge variant={tone === "warn" ? "destructive" : "default"}>{value}</Badge>
        ) : (
          <span className="text-sm font-medium tabular-nums">{value}</span>
        )}
      </dd>
    </div>
  )
}
