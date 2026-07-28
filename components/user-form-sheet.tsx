"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { Company, Role, User } from "@/lib/api"
import { createUserAction, updateUserAction } from "@/app/dashboard/users/actions"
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"

interface UserFormSheetProps {
  mode: "create" | "edit"
  user?: User
  roles: Role[]
  // Only passed (and only rendered) for a superadmin actor — everyone else's
  // new users are always scoped to their own company server-side regardless
  // of what's submitted here (see createUser in user.service.ts).
  companies?: Company[]
  onOpenChange: (open: boolean) => void
}

export function UserFormSheet({ mode, user, roles, companies, onOpenChange }: UserFormSheetProps) {
  const router = useRouter()
  const [email, setEmail] = React.useState(user?.email ?? "")
  const [password, setPassword] = React.useState("")
  const [name, setName] = React.useState(user?.name ?? "")
  const [roleId, setRoleId] = React.useState<string | null>(user?.roleId ?? null)
  const [companyId, setCompanyId] = React.useState<string | null>(user?.companyId ?? null)
  const [fieldError, setFieldError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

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

    setIsSubmitting(true)
    const result =
      mode === "create"
        ? await createUserAction({
            email: email.trim().toLowerCase(),
            password,
            name: name.trim(),
            roleId,
            companyId: companies ? companyId : undefined,
          })
        : await updateUserAction(user?.id ?? "", { name: name.trim() })
    setIsSubmitting(false)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? "User created" : "User updated")
    router.refresh()
    onOpenChange(false)
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{mode === "create" ? "Add User" : `Edit ${user?.name}`}</SheetTitle>
          <SheetDescription>
            {mode === "create"
              ? "Role and permissions can be adjusted afterwards from the users list."
              : "Email, role, and direct permissions are managed separately."}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col gap-4 overflow-y-auto px-6">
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
              {companies && (
                <div className="flex flex-col gap-3">
                  <Label htmlFor="user-company">Company</Label>
                  <Select
                    value={companyId ?? "none"}
                    onValueChange={(value) => setCompanyId(value === "none" ? null : value)}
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
        <SheetFooter>
          <Button onClick={(e) => void handleSubmit(e)} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
