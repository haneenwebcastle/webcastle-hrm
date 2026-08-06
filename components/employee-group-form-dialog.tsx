"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { XIcon } from "lucide-react"

import type { EmployeeGroup } from "@/lib/api"
import {
  createEmployeeGroupAction,
  updateEmployeeGroupAction,
} from "@/app/dashboard/employee-groups/actions"
import { employeeGroupKeys } from "@/lib/queries/employee-groups"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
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

interface EmployeeGroupFormDialogProps {
  mode: "create" | "edit"
  group?: EmployeeGroup
  companyId?: string
  onOpenChange: (open: boolean) => void
}

/**
 * Member picker mirrors employee-org-sheet.tsx's reporting-manager
 * combobox — server-searched by name/email once 2+ characters are typed,
 * never a full unfiltered employee list — but allows selecting more than
 * one, rendered as removable chips below rather than a single value. No
 * shared "multi-select combobox" primitive exists in this app yet, so this
 * composes the same Combobox + Badge building blocks the rest of the admin
 * already uses rather than introducing a new one for a single caller.
 */
export function EmployeeGroupFormDialog({
  mode,
  group,
  companyId,
  onOpenChange,
}: EmployeeGroupFormDialogProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(group?.name ?? "")
  const [description, setDescription] = React.useState(group?.description ?? "")
  const [isActive, setIsActive] = React.useState(group?.isActive ?? true)
  const [members, setMembers] = React.useState<{ id: string; label: string; email: string }[]>([])
  const [membersInitialized, setMembersInitialized] = React.useState(
    mode === "create" || (group?.memberEmployeeIds.length ?? 0) === 0
  )
  const [memberQuery, setMemberQuery] = React.useState("")
  const debouncedMemberQuery = useDebouncedValue(memberQuery, 300)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  // Editing a group only carries member *ids* from the list endpoint — this
  // resolves those ids to displayable name/email once, on open, the same
  // "search once with a big limit against a known id set" pattern used
  // nowhere else yet in this app because no other picker starts pre-
  // populated with more than one existing selection.
  const { data: existingMembersData } = useQuery({
    ...membershipsListQueryOptions({ companyId, limit: 100 }),
    enabled: mode === "edit" && !membersInitialized && (group?.memberEmployeeIds.length ?? 0) > 0,
  })
  // "Adjust state once external data arrives" done during render (same
  // pattern as settings-form.tsx's prevCompanyId/prevDepartmentId comment)
  // rather than in a useEffect, which would call setState synchronously in
  // an effect body and trigger an extra cascading render
  // (react-hooks/set-state-in-effect). `membersInitialized` flips to true
  // on this same render pass, so the branch below can only ever run once
  // per dialog open.
  if (!membersInitialized && mode === "edit" && group && existingMembersData) {
    const known = new Set(group.memberEmployeeIds)
    const resolved = existingMembersData.items
      .filter((m) => known.has(m.employeeId))
      .map((m) => ({ id: m.employeeId, label: m.employeeName, email: m.employeeEmail }))
    setMembers(resolved)
    setMembersInitialized(true)
  }

  const { data: searchData, isFetching: isSearching } = useQuery({
    ...membershipsListQueryOptions({ companyId, search: debouncedMemberQuery, limit: 20 }),
    enabled: debouncedMemberQuery.trim().length >= 2,
  })
  const memberIds = new Set(members.map((m) => m.id))
  const searchResults = (searchData?.items ?? [])
    .filter((m) => !memberIds.has(m.employeeId))
    .map((m) => ({ id: m.employeeId, label: m.employeeName, email: m.employeeEmail }))

  const addMember = (member: { id: string; label: string; email: string }) => {
    setMembers((prev) => [...prev, member])
    setMemberQuery("")
  }
  const removeMember = (id: string) => setMembers((prev) => prev.filter((m) => m.id !== id))

  const createMutation = useMutation({
    mutationFn: (data: { name: string; description?: string; memberEmployeeIds: string[] }) =>
      createEmployeeGroupAction(data, companyId),
  })
  const updateMutation = useMutation({
    mutationFn: (data: {
      name?: string
      description?: string | null
      memberEmployeeIds?: string[]
      isActive?: boolean
    }) => updateEmployeeGroupAction(group?.id ?? "", data),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    setFieldError(null)

    const payload = {
      name: name.trim(),
      description: description.trim() || undefined,
      memberEmployeeIds: members.map((m) => m.id),
    }
    const result =
      mode === "create"
        ? await createMutation.mutateAsync(payload)
        : await updateMutation.mutateAsync({ ...payload, isActive })

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? `${result.group.name} created` : `${result.group.name} updated`)
    await queryClient.invalidateQueries({ queryKey: employeeGroupKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Employee Group" : `Edit ${group?.name}`}</DialogTitle>
          <DialogDescription>
            An audience/targeting set used for internal mail and future notifications — distinct from a
            Role, which grants permissions.
          </DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="employee-group-name">Name</Label>
            <Input
              id="employee-group-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Leadership Team"
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="employee-group-description">Description (optional)</Label>
            <Textarea
              id="employee-group-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label>Members</Label>
            <Combobox
              items={searchResults}
              filter={null}
              value={null as { id: string; label: string; email: string } | null}
              onValueChange={(item) => {
                if (item) addMember(item)
              }}
              onInputValueChange={(value) => setMemberQuery(value)}
              itemToStringLabel={(item) => item?.label ?? ""}
              isItemEqualToValue={(a, b) => a?.id === b?.id}
            >
              <ComboboxInputGroup>
                <ComboboxInput placeholder="Search employees by name…" />
                <ComboboxClear />
              </ComboboxInputGroup>
              <ComboboxContent>
                {isSearching ? (
                  <ComboboxLoading />
                ) : memberQuery.trim().length < 2 ? (
                  <p className="p-3 text-center text-sm text-muted-foreground">
                    Type at least 2 characters to search
                  </p>
                ) : (
                  <ComboboxEmpty>No matching employees found</ComboboxEmpty>
                )}
                {searchResults.map((item) => (
                  <ComboboxItem key={item.id} value={item}>
                    {item.label} <span className="text-muted-foreground">({item.email})</span>
                  </ComboboxItem>
                ))}
              </ComboboxContent>
            </Combobox>
            {members.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {members.map((member) => (
                  <Badge key={member.id} variant="secondary" className="gap-1.5 py-1 pr-1 pl-2">
                    <Avatar className="size-4">
                      <AvatarFallback className="text-[10px]">
                        {member.label.slice(0, 1).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    {member.label}
                    <button
                      type="button"
                      onClick={() => removeMember(member.id)}
                      className="text-muted-foreground hover:text-foreground"
                      aria-label={`Remove ${member.label}`}
                    >
                      <XIcon className="size-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {members.length === 0
                ? "No members yet — search above to add employees."
                : `${members.length} member(s).`}
            </p>
          </div>
          {mode === "edit" && (
            <div className="flex items-center gap-3">
              <Label htmlFor="employee-group-active">Active</Label>
              <input
                id="employee-group-active"
                type="checkbox"
                className="size-4"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span className="text-xs text-muted-foreground">
                Inactive groups are hidden from recipient-scope pickers but not deleted.
              </span>
            </div>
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
