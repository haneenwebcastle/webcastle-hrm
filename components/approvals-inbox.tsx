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
  const [decidingRequest, setDecidingRequest] =
    React.useState<ApprovalRequestEntry | null>(null)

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
          <PendingApprovalsPanel onDecide={setDecidingRequest} />
        </TabsContent>
        <TabsContent value="mine" className="pt-4">
          <MyApprovalRequestsPanel />
        </TabsContent>
      </Tabs>

      {decidingRequest && (
        <DecideApprovalDialog
          request={decidingRequest}
          onOpenChange={(open) => !open && setDecidingRequest(null)}
        />
      )}
    </div>
  )
}

function PendingApprovalsPanel({
  onDecide,
}: {
  onDecide: (request: ApprovalRequestEntry) => void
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
                  {humanizeEntityType(request.entityType)}
                </span>
                <ApprovalStatusBadge status={request.status} />
              </div>
              {formatLeaveDates(request) && (
                <span className="text-sm font-medium">{formatLeaveDates(request)}</span>
              )}
              <p className="text-sm text-muted-foreground">{request.reason}</p>
              <span className="text-xs text-muted-foreground">
                Requested {new Date(request.createdAt).toLocaleString()}
              </span>
            </div>
            <Button size="sm" onClick={() => onDecide(request)}>
              Decide
            </Button>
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
                    {humanizeEntityType(request.entityType)}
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
  onOpenChange,
}: {
  request: ApprovalRequestEntry
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [note, setNote] = React.useState("")

  const decideMutation = useMutation<
    ApprovalActionResult | RegularizationActionResult | LeaveApplicationActionResult,
    Error,
    "approved" | "rejected"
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
    mutationFn: (decision: "approved" | "rejected") => {
      if (request.entityType === "AttendanceRegularization") {
        return decideRegularizationRequestAction(request.entityId, {
          decision,
          note: note.trim() || undefined,
        })
      }
      if (request.entityType === "LeaveApplication") {
        return decideLeaveApplicationAction(request.entityId, {
          decision,
          note: note.trim() || undefined,
        })
      }
      return decideApprovalRequestAction(request.id, {
        decision,
        note: note.trim() || undefined,
      })
    },
  })

  const handleDecide = async (decision: "approved" | "rejected") => {
    const result = await decideMutation.mutateAsync(decision)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(
      decision === "approved" ? "Request approved" : "Request rejected"
    )
    await queryClient.invalidateQueries({ queryKey: approvalKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{humanizeEntityType(request.entityType)}</DialogTitle>
          {formatLeaveDates(request) && (
            <p className="text-sm font-medium">{formatLeaveDates(request)}</p>
          )}
          <DialogDescription>{request.reason}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 px-6 pb-6">
          <Label htmlFor="approval-note">Note (optional)</Label>
          <Textarea
            id="approval-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Visible to the requester once you decide"
          />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            variant="destructive"
            onClick={() => void handleDecide("rejected")}
            disabled={decideMutation.isPending}
          >
            Reject
          </Button>
          <Button
            onClick={() => void handleDecide("approved")}
            disabled={decideMutation.isPending}
          >
            Approve
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
