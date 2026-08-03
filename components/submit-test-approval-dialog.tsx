"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import { submitApprovalRequestAction } from "@/app/dashboard/approvals/actions"
import { approvalKeys } from "@/lib/queries/approvals"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxLoading,
} from "@/components/ui/combobox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/**
 * Hand-test entry point for the generic approval primitive (see
 * approval.service.ts) — there is no real feature module yet (Leave,
 * Attendance Regularization — see roadmap Phase 5/6) that calls
 * submitApprovalRequest itself, so without this dialog the only way to
 * generate a real row to test the inbox/notification bell against would be
 * curl/Postman. Intentionally temporary: once a real producer exists, this
 * dialog (and its "Submit test request" trigger in approvals-inbox.tsx)
 * should be deleted, the same way trigger-automated-communications-button.tsx
 * was removed once the birthday/anniversary job was confirmed working.
 */
export function SubmitTestApprovalDialog({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  const queryClient = useQueryClient()
  const companyId = useActiveCompanyId()

  const [entityType, setEntityType] = React.useState("test_request")
  const [entityId, setEntityId] = React.useState(() => `test-${Date.now()}`)
  const [reason, setReason] = React.useState("")
  const [selectedApprover, setSelectedApprover] = React.useState<{ id: string; label: string } | null>(null)
  const [approverQuery, setApproverQuery] = React.useState("")
  const debouncedApproverQuery = useDebouncedValue(approverQuery, 300)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: approverSearchData, isFetching: isSearchingApprovers } = useQuery({
    ...membershipsListQueryOptions({ companyId, search: debouncedApproverQuery, limit: 20 }),
    enabled: debouncedApproverQuery.trim().length >= 2,
  })
  const approverOptions = (approverSearchData?.items ?? []).map((m) => ({
    id: m.employeeId,
    label: m.employeeName,
  }))

  const submitMutation = useMutation({
    mutationFn: (data: { entityType: string; entityId: string; approverEmployeeId: string; reason: string }) =>
      submitApprovalRequestAction(data, companyId),
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedApprover) {
      setFieldError("Choose an approver")
      return
    }
    if (reason.trim().length === 0) {
      setFieldError("Add a reason")
      return
    }
    setFieldError(null)

    const result = await submitMutation.mutateAsync({
      entityType: entityType.trim() || "test_request",
      entityId: entityId.trim(),
      approverEmployeeId: selectedApprover.id,
      reason: reason.trim(),
    })
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`Sent to ${selectedApprover.label} — check the notification bell and their inbox`)
    await queryClient.invalidateQueries({ queryKey: approvalKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Submit a test approval request</DialogTitle>
          <DialogDescription>
            Temporary — for manually verifying the approval inbox and notification bell before a real
            module (Leave, etc.) produces these.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label>Approver</Label>
            <Combobox
              items={approverOptions}
              filter={null}
              value={selectedApprover}
              onValueChange={(item) => setSelectedApprover(item)}
              onInputValueChange={(value) => setApproverQuery(value)}
              itemToStringLabel={(item) => item?.label ?? ""}
              isItemEqualToValue={(a, b) => a?.id === b?.id}
            >
              <ComboboxInputGroup>
                <ComboboxInput placeholder="Search coworkers by name…" />
                <ComboboxClear />
              </ComboboxInputGroup>
              <ComboboxContent>
                {isSearchingApprovers ? (
                  <ComboboxLoading />
                ) : approverQuery.trim().length < 2 ? (
                  <p className="p-3 text-center text-sm text-muted-foreground">
                    Type at least 2 characters to search
                  </p>
                ) : (
                  <ComboboxEmpty>No matching coworkers found</ComboboxEmpty>
                )}
                {approverOptions.map((item) => (
                  <ComboboxItem key={item.id} value={item}>
                    {item.label}
                  </ComboboxItem>
                ))}
              </ComboboxContent>
            </Combobox>
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="test-approval-entity-type">Entity type</Label>
            <Input
              id="test-approval-entity-type"
              value={entityType}
              onChange={(e) => setEntityType(e.target.value)}
              placeholder="e.g. test_request"
            />
            <p className="text-xs text-muted-foreground">
              Free text — a real module would pass its own type here (e.g. <code>leave_request</code>).
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="test-approval-reason">Reason</Label>
            <Textarea
              id="test-approval-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Shown to the approver in their inbox"
            />
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={submitMutation.isPending}>
            {submitMutation.isPending ? "Submitting…" : "Submit"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
