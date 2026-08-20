"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { TrashIcon } from "lucide-react"

import type { CompanyMembershipWithEmployee, SalaryAnchorBase } from "@/lib/api"
import {
  createEmployeeSalaryAssignmentAction,
  deleteEmployeeSalaryAssignmentAction,
} from "@/app/dashboard/employees/actions"
import {
  employeeSalaryAssignmentKeys,
  employeeSalaryAssignmentsListQueryOptions,
} from "@/lib/queries/employee-salary-assignments"
import { salaryStructureOptionsQueryOptions } from "@/lib/queries/salary-structures"
import { formatMinorUnits } from "@/lib/format-money"
import { useConfirm } from "@/components/providers/confirm-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const ANCHOR_BASE_OPTIONS: { value: SalaryAnchorBase; label: string }[] = [
  { value: "grossEarnings", label: "Gross Earnings" },
  { value: "basic", label: "Basic" },
  { value: "ctc", label: "CTC" },
]

const ANCHOR_BASE_LABELS: Record<SalaryAnchorBase, string> = Object.fromEntries(
  ANCHOR_BASE_OPTIONS.map((o) => [o.value, o.label])
) as Record<SalaryAnchorBase, string>

const toIsoDate = (d: Date): string => d.toISOString().slice(0, 10)

/**
 * Salary assignment history + "assign a new one" form (Phase 7, task #16) —
 * membership-scoped, one open (effectiveTo: null) assignment at a time.
 * Creating a new assignment auto-closes the previous open one server-side;
 * deleting the open one reopens its predecessor — see
 * employee-salary-assignment.service.ts. Older, already-closed rows aren't
 * deletable through this UI: that's not an operation the backend supports in
 * a sensible way (it would leave a gap or require re-deriving the
 * predecessor chain), so no delete affordance is shown for them.
 */
export function EmployeeSalarySheet({
  membership,
  companyId,
  canManage,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  companyId?: string
  canManage: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()

  const [salaryStructureId, setSalaryStructureId] = React.useState<string | undefined>(undefined)
  const [anchorBase, setAnchorBase] = React.useState<SalaryAnchorBase>("grossEarnings")
  const [amountRupees, setAmountRupees] = React.useState("")
  const [effectiveFrom, setEffectiveFrom] = React.useState(toIsoDate(new Date()))
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: assignments = [], isLoading } = useQuery(
    employeeSalaryAssignmentsListQueryOptions(membership.id, companyId)
  )
  const { data: structureOptions = [] } = useQuery(salaryStructureOptionsQueryOptions(companyId))
  const structureById = React.useMemo(
    () => new Map(structureOptions.map((s) => [s.id, s])),
    [structureOptions]
  )

  const sortedAssignments = React.useMemo(
    () =>
      [...assignments].sort(
        (a, b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime()
      ),
    [assignments]
  )

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: employeeSalaryAssignmentKeys.list(membership.id, companyId),
    })

  const createMutation = useMutation({
    mutationFn: (data: {
      membershipId: string
      salaryStructureId: string
      anchorBase: SalaryAnchorBase
      anchorAmountMinorUnits: number
      effectiveFrom: string
    }) => createEmployeeSalaryAssignmentAction(data, companyId),
  })
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteEmployeeSalaryAssignmentAction(id, companyId),
  })

  const handleCreate = async () => {
    setFieldError(null)
    if (!salaryStructureId) {
      setFieldError("Select a salary structure")
      return
    }
    const amount = Number(amountRupees)
    if (!amountRupees || Number.isNaN(amount) || amount <= 0) {
      setFieldError("Enter a valid amount")
      return
    }
    if (!effectiveFrom) {
      setFieldError("Select an effective-from date")
      return
    }

    const result = await createMutation.mutateAsync({
      membershipId: membership.id,
      salaryStructureId,
      anchorBase,
      // The user types rupees; the backend stores minor units (paise) — see
      // lib/format-money.ts's header comment. Math.round guards against
      // floating point noise (e.g. 19999.995 -> 1999999 vs 2000000).
      anchorAmountMinorUnits: Math.round(amount * 100),
      effectiveFrom,
    })

    if ("error" in result) {
      if (result.statusCode === 409) {
        toast.error("This date is before the currently active assignment — choose a later date.")
      } else {
        toast.error(result.error)
      }
      return
    }

    toast.success(`New salary assignment saved for ${membership.employeeName}`)
    setSalaryStructureId(undefined)
    setAmountRupees("")
    await invalidate()
  }

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: "Delete this salary assignment?",
      description:
        "This reopens the employee's previous salary assignment, if one exists. This can't be undone.",
      confirmLabel: "Delete",
      variant: "destructive",
    })
    if (!confirmed) return

    const result = await deleteMutation.mutateAsync(id)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Salary assignment deleted")
    await invalidate()
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Salary Assignment — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            Assignment history and current salary structure for this employee at this company.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          {canManage && (
            <div className="flex flex-col gap-3 rounded-lg border p-3">
              <span className="text-sm font-medium">New assignment</span>
              <div className="flex flex-col gap-2">
                <Label>Salary structure</Label>
                <Select
                  value={salaryStructureId}
                  onValueChange={(value) => setSalaryStructureId(value ?? undefined)}
                  items={structureOptions.map((s) => ({ label: s.name, value: s.id }))}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select a salary structure" />
                  </SelectTrigger>
                  <SelectContent>
                    {structureOptions.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Label>Anchor base</Label>
                  <Select
                    value={anchorBase}
                    onValueChange={(value) => setAnchorBase(value as SalaryAnchorBase)}
                    items={ANCHOR_BASE_OPTIONS}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {ANCHOR_BASE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-2">
                  <Label>Amount (₹)</Label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={amountRupees}
                    onChange={(e) => setAmountRupees(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label>Effective from</Label>
                <Input
                  type="date"
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                />
              </div>
              {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
              <Button
                type="button"
                size="sm"
                className="self-start"
                onClick={() => void handleCreate()}
                disabled={createMutation.isPending}
              >
                {createMutation.isPending ? "Saving…" : "Save assignment"}
              </Button>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <span className="text-sm font-medium">History</span>
            {isLoading && <p className="text-sm text-muted-foreground">Loading assignments…</p>}
            {!isLoading && sortedAssignments.length === 0 && (
              <p className="text-sm text-muted-foreground">No salary assignments yet.</p>
            )}
            {sortedAssignments.map((a) => {
              const isOpen = a.effectiveTo === null
              return (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
                >
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {structureById.get(a.salaryStructureId)?.name ?? "Unknown structure"}
                      </span>
                      {isOpen && (
                        <Badge variant="default" className="bg-green-600 text-white hover:bg-green-600">
                          Ongoing
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {ANCHOR_BASE_LABELS[a.anchorBase]} · {formatMinorUnits(a.anchorAmountMinorUnits)}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {a.effectiveFrom.slice(0, 10)} to {isOpen ? "Ongoing" : a.effectiveTo!.slice(0, 10)}
                    </span>
                  </div>
                  {canManage && isOpen && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-destructive"
                      onClick={() => void handleDelete(a.id)}
                      disabled={deleteMutation.isPending}
                    >
                      <TrashIcon />
                      <span className="sr-only">Delete</span>
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
