"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Role } from "@/lib/api"
import {
  addExistingEmployeeAction,
  createEmployeeWithMembershipAction,
  updateEmployeeAction,
} from "@/app/dashboard/employees/actions"
import { membershipKeys } from "@/lib/queries/company-memberships"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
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
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface EmployeeFormSheetProps {
  mode: "create" | "edit"
  // Edit mode only ever touches Employee identity (name) now — role/direct
  // permissions/lifecycle are membership-scoped and live in the other
  // sheets. See app/dashboard/employees/actions.ts's updateEmployeeAction.
  employee?: { id: string; name: string }
  roles: Role[]
  // The company this "Add Employee" is adding into — always defined by the
  // time this sheet can open (see employees-table.tsx: the page shows a
  // "select a company" empty state instead of the table for a Super Admin
  // with nothing selected yet).
  companyId?: string
  // Prefills invite flow A's email and jumps straight to it — set when this
  // sheet is opened from employee-company-sheet.tsx's "add to another
  // company" action for an employee whose email is already known.
  initialEmail?: string
  onOpenChange: (open: boolean) => void
}

export function EmployeeFormSheet({
  mode,
  employee,
  roles,
  companyId,
  initialEmail,
  onOpenChange,
}: EmployeeFormSheetProps) {
  const queryClient = useQueryClient()
  // Invite flow A ("add existing employee", found by email) vs invite flow
  // B ("create new employee", email+password+name) — two distinct backend
  // endpoints (see company-membership.routes.ts's /add-existing vs
  // /create-employee), kept as one dialog with a tab switch rather than two
  // separate entry points, per this feature's design.
  const [inviteFlow, setInviteFlow] = React.useState<"existing" | "new">(initialEmail ? "existing" : "new")

  const [email, setEmail] = React.useState(initialEmail ?? "")
  const [password, setPassword] = React.useState("")
  const [name, setName] = React.useState(employee?.name ?? "")
  const [roleId, setRoleId] = React.useState<string | null>(null)
  const [departmentId, setDepartmentId] = React.useState<string | null>(null)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  // Already prefetched/hydrated by app/dashboard/employees/page.tsx (see
  // that file's departmentOptionsQueryOptions call) — this just reads the
  // same cached list rather than firing a second request.
  const { data: departmentOptions = [] } = useQuery(departmentOptionsQueryOptions(companyId))

  const addExistingMutation = useMutation({
    mutationFn: (data: { email: string; roleId?: string | null }) =>
      addExistingEmployeeAction(data, companyId),
  })
  const createWithMembershipMutation = useMutation({
    mutationFn: (data: {
      email: string
      password: string
      name: string
      roleId?: string | null
      departmentId?: string | null
    }) => createEmployeeWithMembershipAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: { name: string }) => updateEmployeeAction(employee?.id ?? "", data),
  })
  const isSubmitting =
    addExistingMutation.isPending || createWithMembershipMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFieldError(null)

    if (mode === "edit") {
      if (!name.trim()) {
        setFieldError("Name is required")
        return
      }
      const result = await updateMutation.mutateAsync({ name: name.trim() })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success("Employee updated")
      await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
      onOpenChange(false)
      return
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFieldError("Enter a valid email")
      return
    }

    if (inviteFlow === "existing") {
      const result = await addExistingMutation.mutateAsync({ email: email.trim().toLowerCase(), roleId })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${result.membership.employeeName} added to this company`)
    } else {
      if (!name.trim()) {
        setFieldError("Name is required")
        return
      }
      if (password.length < 8) {
        setFieldError("Password must be at least 8 characters")
        return
      }
      const result = await createWithMembershipMutation.mutateAsync({
        email: email.trim().toLowerCase(),
        password,
        name: name.trim(),
        roleId,
        departmentId,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${result.membership.employeeName} created`)
    }

    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Employee" : `Edit ${employee?.name}`}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Role and permissions can be adjusted afterwards from the employees list."
              : "Only the name (identity) can be changed here — role, employee code, and status are managed per-company from the row's actions menu."}
          </DialogDescription>
        </DialogHeader>
        {mode === "create" && (
          // `variant="line"` (underline, no pill background) reads as the
          // more standard "switch between two forms" affordance for a
          // compact dialog — the default pill-shaped variant (used e.g. on
          // the Settings page's top-level tab bar) is sized for a full-width
          // page header, not a ~450px dialog, and looks oversized here.
          // `border-b` gives the tab row its own bottom edge so the form
          // below doesn't sit flush against it with no visual separation.
          <div className="border-b px-6 pb-2">
            <Tabs value={inviteFlow} onValueChange={(v) => setInviteFlow(v as "existing" | "new")}>
              <TabsList variant="line" className="w-full">
                <TabsTrigger value="existing" className="flex-1">
                  Add existing employee
                </TabsTrigger>
                <TabsTrigger value="new" className="flex-1">
                  Create new employee
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        )}
        <form onSubmit={(e) => void handleSubmit(e)} className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pt-4 pb-6">
          {mode === "edit" && (
            <div className="flex flex-col gap-3">
              <Label htmlFor="employee-name">Name</Label>
              <Input id="employee-name" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}
          {mode === "create" && (
            <>
              <div className="flex flex-col gap-3">
                <Label htmlFor="employee-email">Email</Label>
                <Input
                  id="employee-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={
                    inviteFlow === "existing" ? "Looks up an existing account by email" : undefined
                  }
                  required
                />
              </div>
              {inviteFlow === "new" && (
                <>
                  <div className="flex flex-col gap-3">
                    <Label htmlFor="employee-name">Name</Label>
                    <Input
                      id="employee-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-3">
                    <Label htmlFor="employee-password">Password</Label>
                    <Input
                      id="employee-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                    />
                  </div>
                </>
              )}
              <div className="flex flex-col gap-3">
                <Label htmlFor="employee-role">Role (optional)</Label>
                <Select
                  value={roleId ?? "none"}
                  onValueChange={(value) => setRoleId(value === "none" ? null : value)}
                  // See components/employee-company-sheet.tsx's comment on
                  // this same prop — Base UI's Select can't resolve the
                  // trigger's label from a value alone until the matching
                  // SelectItem has actually mounted (i.e. the popup's been
                  // opened once), so an already-set initial value would
                  // otherwise render as the raw id/"none" instead of its
                  // label.
                  items={[
                    { label: "No role", value: "none" },
                    ...roles.map((role) => ({ label: role.name, value: role.id })),
                  ]}
                >
                  <SelectTrigger id="employee-role" className="w-full">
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
              {inviteFlow === "new" && (
                <div className="flex flex-col gap-3">
                  <Label htmlFor="employee-department">Department (optional)</Label>
                  <Select
                    value={departmentId ?? "none"}
                    onValueChange={(value) => setDepartmentId(value === "none" ? null : value)}
                    items={[
                      { label: "No department yet", value: "none" },
                      ...departmentOptions.map((d) => ({ label: d.path, value: d.id })),
                    ]}
                  >
                    <SelectTrigger id="employee-department" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No department yet</SelectItem>
                      {departmentOptions.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.path}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Job position, job role, and reporting manager can be set afterwards from the
                    employee&apos;s &quot;Edit organization&quot; menu once their department is
                    picked.
                  </p>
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
