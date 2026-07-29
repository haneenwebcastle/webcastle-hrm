"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { Role } from "@/lib/api"
import { deleteRoleAction, duplicateRoleAction } from "@/app/dashboard/roles/actions"
import { roleKeys, rolesListQueryOptions } from "@/lib/queries/roles"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RoleFormSheet } from "@/components/role-form-sheet"
import { RoleReassignSheet } from "@/components/role-reassign-sheet"
import { RoleUsersSheet } from "@/components/role-users-sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

interface RolesTableProps {
  initialSearch: string
  canManage: boolean
  canDelete: boolean
}

export function RolesTable({ initialSearch, canManage, canDelete }: RolesTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const [search, setSearch] = React.useState(initialSearch)
  const [sheetState, setSheetState] = React.useState<
    { mode: "create" } | { mode: "edit"; role: Role } | null
  >(null)
  const [usersSheetRole, setUsersSheetRole] = React.useState<Role | null>(null)
  const [reassignRole, setReassignRole] = React.useState<Role | null>(null)

  // URL is still the source of truth for filter/pagination state (per the
  // project's state-management rules) — the difference from before is that
  // *this* component now reads it directly and feeds it straight into
  // useQuery's key, instead of the server round-tripping through a page
  // re-render to hand back a new `initialData` prop.
  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { search: urlSearch, page, limit: 20 }

  const { data, isPending, isError, error } = useQuery({
    ...rolesListQueryOptions(listParams),
    placeholderData: keepPreviousData,
  })

  const invalidateRoles = () => queryClient.invalidateQueries({ queryKey: roleKeys.all })

  const deleteMutation = useMutation({
    mutationFn: ({ id, reassignToRoleId }: { id: string; reassignToRoleId?: string }) =>
      deleteRoleAction(id, reassignToRoleId),
  })

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => duplicateRoleAction(id),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/roles?${next.toString()}`)
  }

  const handleDelete = React.useCallback(
    async (role: Role) => {
      if (!window.confirm(`Delete "${role.name}"? This can't be undone.`)) return
      const result = await deleteMutation.mutateAsync({ id: role.id })
      if ("error" in result) {
        // A 409 means users are still on this role — offer the reassign flow
        // instead of just showing the raw "N user(s) assigned…" error text.
        if (result.statusCode === 409) {
          setReassignRole(role)
          return
        }
        toast.error(result.error)
        return
      }
      toast.success(`${role.name} deleted`)
      await invalidateRoles()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const handleReassignConfirm = React.useCallback(
    async (targetRoleId: string) => {
      if (!reassignRole) return
      const result = await deleteMutation.mutateAsync({
        id: reassignRole.id,
        reassignToRoleId: targetRoleId,
      })
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${reassignRole.name} deleted and users reassigned`)
      setReassignRole(null)
      await invalidateRoles()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [reassignRole, deleteMutation]
  )

  const handleDuplicate = React.useCallback(
    async (role: Role) => {
      const result = await duplicateMutation.mutateAsync(role.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`Duplicated "${role.name}"`)
      await invalidateRoles()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [duplicateMutation]
  )

  const columns = React.useMemo<ColumnDef<Role>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.isSuperAdmin && <Badge>Super Admin</Badge>}
            {!row.original.isSuperAdmin && row.original.isSystem && (
              <Badge variant="outline">Default</Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
          <span className="block max-w-80 truncate text-muted-foreground">
            {row.original.description ?? "—"}
          </span>
        ),
      },
      {
        id: "permissionCount",
        header: "Permissions",
        cell: ({ row }) =>
          row.original.isSuperAdmin ? (
            <span className="text-muted-foreground">All (unrestricted)</span>
          ) : (
            <span>{row.original.permissionKeys.length}</span>
          ),
      },
      {
        id: "scope",
        header: "Scope",
        cell: ({ row }) => (
          <Badge variant="outline">{row.original.companyId ? "Company" : "Global"}</Badge>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const role = row.original
          return (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Open menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => setUsersSheetRole(role)}>
                  View users
                </DropdownMenuItem>
                {canManage && (
                  <DropdownMenuItem onClick={() => setSheetState({ mode: "edit", role })}>
                    {role.isSuperAdmin ? "View permissions" : "Edit"}
                  </DropdownMenuItem>
                )}
                {canManage && (
                  <DropdownMenuItem onClick={() => void handleDuplicate(role)}>
                    Duplicate
                  </DropdownMenuItem>
                )}
                {canDelete && !role.isSuperAdmin && (
                  <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(role)}>
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
    ],
    [canManage, canDelete, handleDelete, handleDuplicate]
  )

  const items = data?.items ?? []
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))
  const otherRoles = reassignRole ? items.filter((r) => r.id !== reassignRole.id && !r.isSuperAdmin) : []

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load roles: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            pushParams({ search: search || undefined, page: undefined })
          }}
        >
          <Label htmlFor="role-search" className="sr-only">
            Search roles
          </Label>
          <Input
            id="role-search"
            placeholder="Search by name"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
          <Button type="submit" variant="outline" size="sm">
            Search
          </Button>
        </form>
        {canManage && (
          <Button size="sm" onClick={() => setSheetState({ mode: "create" })}>
            <PlusIcon data-icon="inline-start" />
            Add Role
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border">
        <Table>
          <TableHeader className="bg-muted">
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {isPending ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => (
                    <TableCell key={cell.id}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell colSpan={columns.length} className="h-24 text-center">
                  No roles found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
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
            onClick={() => pushParams({ page: String(page - 1) })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => pushParams({ page: String(page + 1) })}
          >
            Next
          </Button>
        </div>
      </div>

      {sheetState && (
        <RoleFormSheet
          mode={sheetState.mode}
          role={sheetState.mode === "edit" ? sheetState.role : undefined}
          onOpenChange={(open) => {
            if (!open) setSheetState(null)
          }}
        />
      )}

      {usersSheetRole && (
        <RoleUsersSheet
          role={usersSheetRole}
          onOpenChange={(open) => {
            if (!open) setUsersSheetRole(null)
          }}
        />
      )}

      {reassignRole && (
        <RoleReassignSheet
          role={reassignRole}
          otherRoles={otherRoles}
          isSubmitting={deleteMutation.isPending}
          onOpenChange={(open) => {
            if (!open) setReassignRole(null)
          }}
          onConfirm={(targetRoleId) => void handleReassignConfirm(targetRoleId)}
        />
      )}
    </div>
  )
}
