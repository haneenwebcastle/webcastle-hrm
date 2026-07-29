"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Role, User } from "@/lib/api"
import { createUserAction, updateUserAction } from "@/app/dashboard/users/actions"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { userKeys } from "@/lib/queries/users"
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

interface UserFormSheetProps {
  mode: "create" | "edit"
  user?: User
  roles: Role[]
  // Only a Super Admin can assign a company at creation time — everyone
  // else's new users are always scoped to their own company server-side
  // regardless of what's submitted here (see createUser in user.service.ts).
  isSuperAdmin: boolean
  onOpenChange: (open: boolean) => void
}

export function UserFormSheet({ mode, user, roles, isSuperAdmin, onOpenChange }: UserFormSheetProps) {
  const queryClient = useQueryClient()
  const { data: companiesData } = useQuery({
    ...companiesListQueryOptions({ limit: 100 }),
    enabled: isSuperAdmin && mode === "create",
  })
  const companies = companiesData?.items

  const [email, setEmail] = React.useState(user?.email ?? "")
  const [password, setPassword] = React.useState("")
  const [name, setName] = React.useState(user?.name ?? "")
  const [roleId, setRoleId] = React.useState<string | null>(user?.roleId ?? null)
  const [companyId, setCompanyId] = React.useState<string | null>(user?.companyId ?? null)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({ mutationFn: createUserAction })
  const updateMutation = useMutation({
    mutationFn: (data: { name: string }) => updateUserAction(user?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!name.trim()) {
      setFieldError("Name is required")
      return
    }
    if (mode === "create") {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setFieldError("Enter a valid email")
        return
      }
      if (password.length < 8) {
        setFieldError("Password must be at least 8 characters")
        return
      }
    }
    setFieldError(null)

    const result =
      mode === "create"
        ? await createMutation.mutateAsync({
            email: email.trim().toLowerCase(),
            password,
            name: name.trim(),
            roleId,
            companyId: isSuperAdmin ? companyId : undefined,
          })
        : await updateMutation.mutateAsync({ name: name.trim() })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? "User created" : "User updated")
    await queryClient.invalidateQueries({ queryKey: userKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add User" : `Edit ${user?.name}`}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Role and permissions can be adjusted afterwards from the users list."
              : "Email, role, and direct permissions are managed separately."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          <div className="flex flex-col gap-3">
            <Label htmlFor="user-name">Name</Label>
            <Input id="user-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          {mode === "create" && (
            <>
              <div className="flex flex-col gap-3">
                <Label htmlFor="user-email">Email</Label>
                <Input
                  id="user-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-3">
                <Label htmlFor="user-password">Password</Label>
                <Input
                  id="user-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <div className="flex flex-col gap-3">
                <Label htmlFor="user-role">Role (optional)</Label>
                <Select
                  value={roleId ?? "none"}
                  onValueChange={(value) => setRoleId(value === "none" ? null : value)}
                  // See components/user-company-sheet.tsx's comment on this
                  // same prop — Base UI's Select can't resolve the trigger's
                  // label from a value alone until the matching SelectItem
                  // has actually mounted (i.e. the popup's been opened
                  // once), so an already-set initial value would otherwise
                  // render as the raw id/"none" instead of its label.
                  items={[
                    { label: "No role", value: "none" },
                    ...roles.map((role) => ({ label: role.name, value: role.id })),
                  ]}
                >
                  <SelectTrigger id="user-role" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No role</SelectItem>
                    {roles.map((role) => (
                      <SelectItem key={role.id} value={role.id}>
                        {role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {isSuperAdmin && companies && (
                <div className="flex flex-col gap-3">
                  <Label htmlFor="user-company">Company</Label>
                  <Select
                    value={companyId ?? "none"}
                    onValueChange={(value) => setCompanyId(value === "none" ? null : value)}
                    items={[
                      { label: "None", value: "none" },
                      ...companies.map((company) => ({ label: company.name, value: company.id })),
                    ]}
                  >
                    <SelectTrigger id="user-company" className="w-full">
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
              )}
            </>
          )}
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
