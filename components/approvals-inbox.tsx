"use client"

import * as React from "react"
import { useSearchParams } from "next/navigation"
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { toast } from "sonner"

import {
  cancelApprovalRequestAction,
  decideApprovalRequestAction,
  type ApprovalActionResult,
} from "@/app/dashboard/approvals/actions"
import {
  decideRegularizationRequestAction,
  type RegularizationActionResult,
} from "@/app/dashboard/attendance/actions"
import {
  decideLeaveApplicationAction,
  type LeaveApplicationActionResult,
} from "@/app/dashboard/leave-applications/actions"
import {
  approvalKeys,
  myApprovalRequestsQueryOptions,
  pendingApprovalsQueryOptions,
} from "@/lib/queries/approvals"
import type { ApprovalRequestEntry, ApprovalStatus } from "@/lib/api"
import { ApprovalStatusBadge } from "@/components/approval-status-badge"
import { useConfirm } from "@/components/providers/confirm-provider"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

// "employee_of_month" -> "Employee of month", "leave_request" -> "Leave request".
// A generic fallback for whatever entityType a future producer registers —
// this module has no knowledge of what that string means beyond display.
function humanizeEntityType(entityType: string): string {
  const words = entityType.replace(/_/g, " ")
  return words.charAt(0).toUpperCase() + words.slice(1)
}

// "LeaveApplication" told an approver nothing about what they were actually
// deciding — this shows the real leave type name (Casual, Sick, ...) when
// available (see approval.controller.ts's enrichWithLeaveDates), falling
// back to the generic entity type label for every other producer
// (Attendance Regularization, or a LeaveApplication whose type name somehow
// didn't resolve).
function entityLabel(request: ApprovalRequestEntry): string {
  // Leave type names already read naturally on their own (e.g. "Casual
  // Leave", "Sick Leave") — no need to append anything.
  if (request.entityType === "LeaveApplication" && request.leaveDates) {
    return request.leaveDates.leaveTypeName
  }
  return humanizeEntityType(request.entityType)
}

// Approvers deciding a leave request need to see which dates are being
// asked for without leaving this list — see approval.controller.ts's
// enrichWithLeaveDates (the backend join that populates `leaveDates` only
// for entityType === "LeaveApplication"; every other entity type just
// doesn't have this field, hence the guard).
function formatLeaveDates(request: ApprovalRequestEntry): string | null {
  if (!request.leaveDates) return null
  const { startDate, endDate, dayPortion, totalDays } = request.leaveDates
  const start = new Date(startDate).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
  const end = new Date(endDate).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
  const range = startDate === endDate ? start : `${start} – ${end}`
  const portion = dayPortion === "half" ? "half day" : `${totalDays} day${totalDays === 1 ? "" : "s"}`
  return `${range} (${portion})`
}

const STATUS_FILTER_OPTIONS: {
  value: ApprovalStatus | "all"
  label: string
}[] = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "cancelled", label: "Cancelled" },
]

/**
 * Two tabs: requests waiting on the current employee to decide, and
 * requests the current employee has submitted themselves — the same split
 * as the roadmap's approval-inbox.tsx UI component target. No real producer
 * (Leave, Attendance Regularization) exists yet to generate these
 * server-side (see approval.service.ts's header comment), so this is the
 * generic primitive's own UI, ready for whichever module becomes its first
 * real caller.
 */
export function ApprovalsInbox() {
  // `?tab=mine` lets a notification link straight into "My requests" (an
  // approval decision notification is naturally about something the
  // recipient submitted, not something waiting on them) — see
  // approval.service.ts's REQUESTER_INBOX_LINK. Only read once on mount,
  // same as every other "deep-linkable local tab" in this app; it's an entry
  // point, not a synced-forever URL param, so clicking around afterward
  // doesn't need to keep rewriting the address bar.
  const searchParams = useSearchParams()
  const [tab, setTab] = React.useState<"pending" | "mine">(
    searchParams.get("tab") === "mine" ? "mine" : "pending"
  )
  // Bundles the request together with which decision was already chosen on
  // its card (Reject/Approve are now two separate buttons in the list, not
  // one generic "Decide" that asked again inside the modal) — the modal
  // itself no longer needs to offer both actions, just confirm the one the
  // approver already picked.
  const [decidingRequest, setDecidingRequest] = React.useState<{
    request: ApprovalRequestEntry
    decision: "approved" | "rejected"
  } | null>(null)

  return (
    <div className="flex flex-col gap-4">
      <Tabs value={tab} onValueChange={(v) => setTab(v as "pending" | "mine")}>
        <div className="flex items-center justify-between gap-2">
          <TabsList variant="line">
            <TabsTrigger value="pending">Waiting on me</TabsTrigger>
            <TabsTrigger value="mine">My requests</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="pending" className="pt-4">
          <PendingApprovalsPanel
            onDecide={(request, decision) => setDecidingRequest({ request, decision })}
          />
        </TabsContent>
        <TabsContent value="mine" className="pt-4">
          <MyApprovalRequestsPanel />
        </TabsContent>
      </Tabs>

      {decidingRequest && (
        <DecideApprovalDialog
          request={decidingRequest.request}
          initialDecision={decidingRequest.decision}
          onOpenChange={(open) => !open && setDecidingRequest(null)}
        />
      )}
    </div>
  )
}

function PendingApprovalsPanel({
  onDecide,
}: {
  onDecide: (request: ApprovalRequestEntry, decision: "approved" | "rejected") => void
}) {
  const [page, setPage] = React.useState(1)
  // Same live-companyId fix as notification-bell.tsx/notifications-list.tsx —
  // an approval row always belongs to exactly one company, so switching
  // companies in the header switcher must re-scope this inbox immediately.
  const companyId = useActiveCompanyId()

  const { data, isPending, isFetching } = useQuery({
    ...pendingApprovalsQueryOptions({ page, limit: 20, companyId }),
    placeholderData: keepPreviousData,
  })

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div
      className={`flex flex-col gap-3 transition-opacity ${isFetching && !isPending ? "opacity-60" : ""}`}
    >
      {isPending ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Loading…
        </p>
      ) : items.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          Nothing is waiting on your decision.
        </p>
      ) : (
        items.map((request) => (
          <div
            key={request.id}
            className="flex items-start justify-between gap-4 rounded-lg border p-3"
          >
            <div className="flex flex-1 flex-col gap-1">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">
                  {entityLabel(request)}
                </span>
                <ApprovalStatusBadge status={request.status} />
              </div>
              {formatLeaveDates(request) && (
                <span className="text-sm font-medium">{formatLeaveDates(request)}</span>
              )}
              {request.reason && (
                <p className="text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">Reason: </span>
                  {request.reason}
                </p>
              )}
              <span className="text-xs text-muted-foreground">
                Requested {new Date(request.createdAt).toLocaleString()}
              </span>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => onDecide(request, "rejected")}
              >
                Reject
              </Button>
              <Button size="sm" onClick={() => onDecide(request, "approved")}>
                Approve
              </Button>
            </div>
          </div>
        ))
      )}
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Page {data?.page ?? page} of {totalPages} ({total} total)
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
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
    </div>
  )
}

function MyApprovalRequestsPanel() {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [page, setPage] = React.useState(1)
  const [status, setStatus] = React.useState<ApprovalStatus | "all">("all")
  const companyId = useActiveCompanyId()

  const { data, isPending, isFetching } = useQuery({
    ...myApprovalRequestsQueryOptions({
      status: status === "all" ? undefined : status,
      page,
      limit: 20,
      companyId,
    }),
    placeholderData: keepPreviousData,
  })

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancelApprovalRequestAction(id),
  })

  const handleCancel = async (request: ApprovalRequestEntry) => {
    const confirmed = await confirm({
      title: "Cancel this request?",
      description: "The approver will no longer be able to act on it.",
      confirmLabel: "Cancel request",
      variant: "destructive",
    })
    if (!confirmed) return
    const result = await cancelMutation.mutateAsync(request.id)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Request cancelled")
    await queryClient.invalidateQueries({ queryKey: approvalKeys.all })
  }

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex flex-col gap-3">
      <Select
        value={status}
        onValueChange={(value) => {
          setStatus(value as ApprovalStatus | "all")
          setPage(1)
        }}
      >
        <SelectTrigger className="w-44">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {STATUS_FILTER_OPTIONS.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div
        className={`flex flex-col gap-3 transition-opacity ${isFetching && !isPending ? "opacity-60" : ""}`}
      >
        {isPending ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            Loading…
          </p>
        ) : items.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            You haven&apos;t submitted any requests.
          </p>
        ) : (
          items.map((request) => (
            <div
              key={request.id}
              className="flex items-start justify-between gap-4 rounded-lg border p-3"
            >
              <div className="flex flex-1 flex-col gap-1">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium">
                    {entityLabel(request)}
                  </span>
                  <ApprovalStatusBadge status={request.status} />
                </div>
                {formatLeaveDates(request) && (
                  <span className="text-sm font-medium">{formatLeaveDates(request)}</span>
                )}
                <p className="text-sm text-muted-foreground">
                  {request.reason}
                </p>
                {request.decisionNote && (
                  <p className="text-xs text-muted-foreground">
                    Note: {request.decisionNote}
                  </p>
                )}
                <span className="text-xs text-muted-foreground">
                  Requested {new Date(request.createdAt).toLocaleString()}
                </span>
              </div>
              {request.status === "pending" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCancel(request)}
                >
                  Cancel
                </Button>
              )}
            </div>
          ))
        )}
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
            onClick={() => setPage((p) => p - 1)}
          >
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
    </div>
  )
}

function DecideApprovalDialog({
  request,
  initialDecision,
  onOpenChange,
}: {
  request: ApprovalRequestEntry
  /** Which action the approver already picked on the card (Reject/Approve are separate buttons in the list now) — this dialog confirms that one decision with an optional note, it no longer lets the approver switch decisions after opening it. */
  initialDecision: "approved" | "rejected"
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [note, setNote] = React.useState("")
  const [overrideMonthlyCap, setOverrideMonthlyCap] = React.useState(false)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  // Only ever true for a LeaveApplication whose submission-time check found
  // it would push some month over its leave type's monthlyUsageCap — see
  // apis's approval.controller.ts's enrichWithLeaveDates and
  // leave-application.service.ts's decideLeaveApplication, which rejects an
  // "approved" decision on one of these unless overrideMonthlyCap: true is
  // explicitly passed. Gated on initialDecision too — rejecting never needs
  // the override (see decideLeaveApplication's doc comment: "rejecting
  // isn't bypassing anything"), so the warning has no reason to show at all
  // when the approver already chose Reject on the card.
  const exceedsMonthlyCap =
    initialDecision === "approved" &&
    request.entityType === "LeaveApplication" &&
    request.leaveDates?.exceedsMonthlyCap === true

  const decideMutation = useMutation<
    ApprovalActionResult | RegularizationActionResult | LeaveApplicationActionResult,
    Error,
    void
  >({
    // AttendanceRegularization and LeaveApplication requests must be decided
    // through their own dedicated endpoints, not the generic approval decide
    // — the generic one only flips the ApprovalRequest ledger row's status,
    // while attendance-regularization.service.ts's decideRegularizationRequest
    // and leave-application.service.ts's decideLeaveApplication additionally
    // apply the decision to the underlying Attendance row / post the leave
    // ledger debit (and update their own doc's status field). Deciding
    // through the generic path here would leave the ApprovalRequest showing
    // "approved" while the actual attendance/leave record silently never
    // updates. `request.entityId` (not `request.id`) is that producer's own
    // document id, which is what its dedicated endpoint expects.
    mutationFn: () => {
      if (request.entityType === "AttendanceRegularization") {
        return decideRegularizationRequestAction(request.entityId, {
          decision: initialDecision,
          note: note.trim() || undefined,
        })
      }
      if (request.entityType === "LeaveApplication") {
        return decideLeaveApplicationAction(request.entityId, {
          decision: initialDecision,
          note: note.trim() || undefined,
          overrideMonthlyCap: exceedsMonthlyCap ? overrideMonthlyCap : undefined,
        })
      }
      return decideApprovalRequestAction(request.id, {
        decision: initialDecision,
        note: note.trim() || undefined,
      })
    },
  })

  const handleDecide = async () => {
    // Caught here too, not just via the disabled Confirm button below, in
    // case that ever changes.
    if (exceedsMonthlyCap && !overrideMonthlyCap) {
      setFieldError("Check the box confirming this exception before approving.")
      return
    }
    setFieldError(null)
    const result = await decideMutation.mutateAsync()
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(initialDecision === "approved" ? "Request approved" : "Request rejected")
    await queryClient.invalidateQueries({ queryKey: approvalKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {initialDecision === "approved" ? "Approve" : "Reject"} {entityLabel(request)}
          </DialogTitle>
          {formatLeaveDates(request) && (
            <p className="text-sm font-medium">{formatLeaveDates(request)}</p>
          )}
          {request.reason && <DialogDescription>Reason: {request.reason}</DialogDescription>}
        </DialogHeader>
        <div className="flex flex-col gap-3 px-6 pb-6">
          {exceedsMonthlyCap && (
            // Tinted overlay (amber-500 at low opacity), not an opaque
            // light card — same convention as payroll-run-line-items-tab.tsx
            // and email-templates-grid.tsx's warning banners. The previous
            // hardcoded bg-amber-50/text-amber-900 ignored dark mode
            // entirely, and — worse — the Checkbox's unchecked style is a
            // faint white-tinted box meant to sit on this app's near-black
            // background (see ui/checkbox.tsx's `bg-input/90`, and
            // `--input`'s dark-mode value), so it was rendering literally
            // invisible against that light patch. Tinting instead of
            // replacing the background fixes both at once.
            <div className="flex flex-col gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400">
              <p className="text-sm font-medium">
                This exceeds {request.leaveDates ? "this leave type's" : "the"} monthly usage cap by{" "}
                {request.leaveDates?.monthlyCapExceededByDays} day
                {request.leaveDates?.monthlyCapExceededByDays === 1 ? "" : "s"}.
              </p>
              <div className="flex items-center gap-2">
                <Checkbox
                  id="override-monthly-cap"
                  checked={overrideMonthlyCap}
                  onCheckedChange={(c) => {
                    setOverrideMonthlyCap(c === true)
                    setFieldError(null)
                  }}
                />
                <Label htmlFor="override-monthly-cap" className="font-normal text-amber-700 dark:text-amber-400">
                  Approve as an exception (e.g. emergency/sick)
                </Label>
              </div>
            </div>
          )}
          <Label htmlFor="approval-note">Note (optional)</Label>
          <Textarea
            id="approval-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Visible to the requester once you decide"
          />
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            variant={initialDecision === "rejected" ? "destructive" : "default"}
            onClick={() => void handleDecide()}
            disabled={decideMutation.isPending || (exceedsMonthlyCap && !overrideMonthlyCap)}
          >
            {initialDecision === "approved" ? "Approve" : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
