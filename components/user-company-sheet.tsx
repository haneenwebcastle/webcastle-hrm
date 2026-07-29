"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { User } from "@/lib/api"
import { assignUserCompanyAction } from "@/app/dashboard/users/actions"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { userKeys } from "@/lib/queries/users"
import { Button } from "@/components/ui/button"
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

/**
 * Assigns/clears an *existing* user's company — the counterpart to picking
 * a company at creation time (user-form-sheet.tsx) and to the automatic
 * domain-based assignment a brand-new Google sign-in can get (see
 * apis/src/modules/auth/auth.service.ts's loginWithGoogle). Neither of
 * those covers "this account already exists and needs to move," which is
 * exactly what this sheet is for. Superadmin-only server-side
 * (user.service.ts's setUserCompany) — this component is only ever
 * rendered when `isSuperAdmin` is true (see users-table.tsx).
 */
export function UserCompanySheet({
  user,
  onOpenChange,
}: {
  user: User
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const { data: companiesData } = useQuery(companiesListQueryOptions({ limit: 100 }))
  const companies = companiesData?.items ?? []
  const [companyId, setCompanyId] = React.useState<string | null>(user.companyId)

  const assignMutation = useMutation({
    mutationFn: (newCompanyId: string | null) => assignUserCompanyAction(user.id, newCompanyId),
  })

  const handleSubmit = async () => {
    const result = await assignMutation.mutateAsync(companyId)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(`Company updated for ${user.name}`)
    await queryClient.invalidateQueries({ queryKey: userKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Assign company — {user.name}</DialogTitle>
          <DialogDescription>
            If this user&apos;s current role only applies to a different company, it will be
            cleared automatically.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-3 overflow-y-auto px-6 pb-6">
          <Select
            value={companyId ?? "none"}
            onValueChange={(value) => setCompanyId(value === "none" ? null : value)}
            // Base UI's Select only resolves the trigger's displayed label
            // from a SelectItem that's actually been mounted — which
            // doesn't happen until the popup is opened at least once. This
            // sheet opens with a *pre-existing* selection already set (the
            // user's current company), so without `items` here, the
            // trigger would show the raw Mongo ObjectId instead of the
            // company's name until someone clicked it open.
            items={[
              { label: "None", value: "none" },
              ...companies.map((company) => ({ label: company.name, value: company.id })),
            ]}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {companies.map((company) => (
                <SelectItem key={company.id} value={company.id}>
                  {company.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={() => void handleSubmit()} disabled={assignMutation.isPending}>
            {assignMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
