"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { CompanyMembershipWithEmployee, UpdateEmployeeInput } from "@/lib/api"
import { revealEmployeeBankDetailsAction, updateEmployeeAction } from "@/app/dashboard/employees/actions"
import { membershipKeys } from "@/lib/queries/company-memberships"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

// Mirrors employee.schema.ts's local `bankAccountNumber` / `bankCode`.
const BANK_ACCOUNT_REGEX = /^[A-Za-z0-9]{6,34}$/
const BANK_CODE_REGEX = /^[A-Za-z0-9]{4,11}$/

/**
 * Bank details (SRS FR-5.8, task #16) — its own single-topic sheet, same
 * "one focused Sheet per topic" convention as employee-org-sheet.tsx and
 * employee-documents-sheet.tsx, rather than folded into the general Edit
 * Profile sheet: this data is encrypted at rest and every reveal is
 * audit-logged server-side (see employee.service.ts's revealBankDetails),
 * which is deliberately kept separate and slower/more visible than editing
 * an address or phone number.
 *
 * Default view shows the masked fields already present on the membership.
 * "Edit" reveals a form that writes full values via updateEmployee (PATCH
 * /employees/:id, gated on employees.edit — same permission this sheet's
 * trigger is gated on). "Reveal Full Details" is a clearly separate, more
 * deliberate action: it calls POST /employees/:id/bank-details/reveal
 * directly through a plain async handler (no useQuery/useMutation wrapping
 * the *read* — only local `revealState`), so the decrypted values are never
 * written into the TanStack Query cache, where devtools or a later
 * `invalidateQueries` could otherwise keep them around longer than this
 * sheet's own open session. They live only in this component's state and
 * disappear the moment the sheet unmounts.
 */
export function EmployeeBankDetailsSheet({
  membership,
  companyId,
  canEdit,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  companyId?: string
  canEdit: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [isEditing, setIsEditing] = React.useState(false)

  const [bankName, setBankName] = React.useState(membership.employeeBankName ?? "")
  const [bankBranch, setBankBranch] = React.useState(membership.employeeBankBranch ?? "")
  const [bankCountry, setBankCountry] = React.useState(membership.employeeBankCountry ?? "")
  const [bankState, setBankState] = React.useState(membership.employeeBankState ?? "")
  const [bankCity, setBankCity] = React.useState(membership.employeeBankCity ?? "")
  // Never prefilled from the membership — the API never returns the
  // decrypted value on a normal read, only the masked Last4 shown below.
  // Left blank means "leave the stored value unchanged" on save.
  const [bankAccountNumber, setBankAccountNumber] = React.useState("")
  const [bankCode1, setBankCode1] = React.useState("")
  const [bankCode2, setBankCode2] = React.useState("")
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  // Deliberately plain component state, not query/mutation state that
  // TanStack Query would retain in its caches — see this file's header
  // comment.
  const [revealState, setRevealState] = React.useState<{
    status: "idle" | "revealing"
    values: { bankAccountNumber: string | null; bankCode1: string | null; bankCode2: string | null } | null
  }>({ status: "idle", values: null })

  const updateMutation = useMutation({
    mutationFn: (data: UpdateEmployeeInput) => updateEmployeeAction(membership.employeeId, data),
  })

  const handleReveal = async () => {
    setRevealState((prev) => ({ ...prev, status: "revealing" }))
    const result = await revealEmployeeBankDetailsAction(membership.employeeId, companyId)
    if ("error" in result) {
      toast.error(result.error)
      setRevealState({ status: "idle", values: null })
      return
    }
    setRevealState({ status: "idle", values: result.details })
  }

  const validate = (): string | null => {
    if (bankAccountNumber && !BANK_ACCOUNT_REGEX.test(bankAccountNumber)) {
      return "Account number: 6-34 letters/digits"
    }
    if (bankCode1 && !BANK_CODE_REGEX.test(bankCode1)) {
      return "Bank code 1: 4-11 letters/digits"
    }
    if (bankCode2 && !BANK_CODE_REGEX.test(bankCode2)) {
      return "Bank code 2: 4-11 letters/digits"
    }
    return null
  }

  const handleSave = async () => {
    const invalid = validate()
    if (invalid) {
      setFieldError(invalid)
      return
    }
    setFieldError(null)

    const data: UpdateEmployeeInput = {
      ...(bankName && { bankName }),
      ...(bankBranch && { bankBranch }),
      ...(bankCountry && { bankCountry }),
      ...(bankState && { bankState }),
      ...(bankCity && { bankCity }),
      ...(bankAccountNumber && { bankAccountNumber }),
      ...(bankCode1 && { bankCode1 }),
      ...(bankCode2 && { bankCode2 }),
    }

    const result = await updateMutation.mutateAsync(data)
    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Updated ${membership.employeeName}'s bank details`)
    setBankAccountNumber("")
    setBankCode1("")
    setBankCode2("")
    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    setIsEditing(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Bank Details — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            Encrypted at rest. Account number and bank codes are masked by default; revealing them writes
            a durable audit log entry.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          {!isEditing ? (
            <div className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Bank name</p>
                  <p>{membership.employeeBankName ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Branch</p>
                  <p>{membership.employeeBankBranch ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Country</p>
                  <p>{membership.employeeBankCountry ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">State</p>
                  <p>{membership.employeeBankState ?? "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">City</p>
                  <p>{membership.employeeBankCity ?? "—"}</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t pt-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Account number</p>
                  <p className="font-mono">
                    {revealState.values?.bankAccountNumber ??
                      (membership.employeeBankAccountNumberLast4
                        ? `•••• ${membership.employeeBankAccountNumberLast4}`
                        : "—")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Bank code 1</p>
                  <p className="font-mono">
                    {revealState.values?.bankCode1 ??
                      (membership.employeeBankCode1Last4 ? `•••• ${membership.employeeBankCode1Last4}` : "—")}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Bank code 2</p>
                  <p className="font-mono">
                    {revealState.values?.bankCode2 ??
                      (membership.employeeBankCode2Last4 ? `•••• ${membership.employeeBankCode2Last4}` : "—")}
                  </p>
                </div>
              </div>

              {!revealState.values && (
                <div className="flex flex-col gap-1 border-t pt-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start border-amber-500 text-amber-700 hover:bg-amber-50 hover:text-amber-800"
                    onClick={() => void handleReveal()}
                    disabled={revealState.status === "revealing"}
                  >
                    {revealState.status === "revealing" ? "Revealing…" : "Reveal Full Details"}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    This decrypts and displays the full account number and bank codes, and writes a durable
                    audit log entry every time it&apos;s used.
                  </p>
                </div>
              )}

              {canEdit && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="self-start"
                  onClick={() => setIsEditing(true)}
                >
                  Edit
                </Button>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bank-name">Bank name</Label>
                  <Input id="bank-name" maxLength={150} value={bankName} onChange={(e) => setBankName(e.target.value)} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bank-branch">Branch</Label>
                  <Input
                    id="bank-branch"
                    maxLength={150}
                    value={bankBranch}
                    onChange={(e) => setBankBranch(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bank-country">Country</Label>
                  <Input
                    id="bank-country"
                    maxLength={100}
                    value={bankCountry}
                    onChange={(e) => setBankCountry(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bank-state">State</Label>
                  <Input id="bank-state" maxLength={100} value={bankState} onChange={(e) => setBankState(e.target.value)} />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bank-city">City</Label>
                  <Input id="bank-city" maxLength={100} value={bankCity} onChange={(e) => setBankCity(e.target.value)} />
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="bank-account">Account number</Label>
                <Input
                  id="bank-account"
                  maxLength={34}
                  placeholder={
                    membership.employeeBankAccountNumberLast4
                      ? `•••• ${membership.employeeBankAccountNumberLast4} — enter to replace`
                      : "Not set — enter to add"
                  }
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bank-code1">Bank code 1</Label>
                  <Input
                    id="bank-code1"
                    maxLength={11}
                    placeholder={
                      membership.employeeBankCode1Last4
                        ? `•••• ${membership.employeeBankCode1Last4} — enter to replace`
                        : "Not set — enter to add"
                    }
                    value={bankCode1}
                    onChange={(e) => setBankCode1(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="bank-code2">Bank code 2</Label>
                  <Input
                    id="bank-code2"
                    maxLength={11}
                    placeholder={
                      membership.employeeBankCode2Last4
                        ? `•••• ${membership.employeeBankCode2Last4} — enter to replace`
                        : "Not set — enter to add"
                    }
                    value={bankCode2}
                    onChange={(e) => setBankCode2(e.target.value)}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Leave a field blank to keep its current value. Account number and bank codes are stored
                encrypted — there&apos;s no need to reveal them first before replacing them.
              </p>
              {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
              <div className="flex gap-2 self-start">
                <Button type="button" size="sm" onClick={() => void handleSave()} disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? "Saving…" : "Save"}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setIsEditing(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
