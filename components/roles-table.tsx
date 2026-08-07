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
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useConfirm } from "@/components/providers/confirm-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { RoleFormSheet } from "@/components/role-form-sheet"
import { RoleReassignSheet } from "@/components/role-reassign-sheet"
import { RoleEmployeesSheet } from "@/components/role-employees-sheet"
import { SearchInput } from "@/components/search-input"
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
  // Cookie-derived selected company (see app/dashboard/roles/page.tsx) —
  // undefined for a non-superadmin, or for a Super Admin who's chosen "All
  // Companies." Same hydration-race handling as employees-table.tsx: trust
  // this prop until the Zustand store has rehydrated, then trust the store.
  initialCompanyId?: string
  isSuperAdmin: boolean
  canManage: boolean
  canDelete: boolean
}

export function RolesTable({
  initialSearch,
  initialCompanyId,
  isSuperAdmin,
  canManage,
  canDelete,
}: RolesTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [sheetState, setSheetState] = React.useState<
    { mode: "create" } | { mode: "edit"; role: Role } | null
  >(null)
  const [employeesSheetRole, setEmployeesSheetRole] = React.useState<Role | null>(null)
  const [reassignRole, setReassignRole] = React.useState<Role | null>(null)

  // `null` in the store means "All Companies" — a real, browsable state for
  // a Super Admin here (unlike Employees), so this only falls back to
  // `initialCompanyId` before hydration finishes, same race-avoidance as
  // employees-table.tsx/company-switcher.tsx.
  const companyId = useActiveCompanyId(initialCompanyId)

  // URL is still the source of truth for filter/pagination state (per the
  // project's state-management rules) — the difference from before is that
  // *this* component now reads it directly and feeds it straight into
  // useQuery's key, instead of the server round-tripping through a page
  // re-render to hand back a new `initialData` prop.
  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { search: urlSearch, companyId, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...rolesListQueryOptions(listParams),
    // Only bridge with the previous page's data within the *same* scope
    // (same company/search) — same reasoning as employees-table.tsx's
    // membershipsListQueryOptions query. Switching companies via the sidebar
    // switcher should never flash the old company's roles while the new
    // (differently-scoped) result loads.
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search
      return sameScope ? keepPreviousData(previousData) : undefined
    },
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
      const confirmed = await confirm({
        title: `Delete "${role.name}"?`,
        description: "This can't be undone.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync({ id: role.id })
      if ("error" in result) {
        // A 409 means employees are still on this role — offer the reassign
        // flow instead of just showing the raw "N employee(s) assigned…"
        // error text.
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
      toast.success(`${reassignRole.name} deleted and employees reassigned`)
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
            {row.original.isDefaultForNewMemberships && (
              <Badge variant="secondary" title="New employees get this role when nobody picks one">
                Assigned to new employees
              </Badge>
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
                <DropdownMenuItem onClick={() => setEmployeesSheetRole(role)}>
                  View employees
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
        <SearchInput
          initialValue={initialSearch}
          placeholder="Search by name"
          aria-label="Search roles"
        />
        {canManage && (
          <Button
            size="sm"
            onClick={() => setSheetState({ mode: "create" })}
            disabled={isSuperAdmin && !companyId}
            title={
              isSuperAdmin && !companyId
                ? "Select a company from the switcher above first — every role belongs to exactly one company"
                : undefined
            }
          >
            <PlusIcon data-icon="inline-start" />
            Add Role
          </Button>
        )}
      </div>

      {isSuperAdmin && !companyId && (
        <p className="text-sm text-muted-foreground">
          Showing roles across every company. Select one from the switcher above to create a new role.
        </p>
      )}

      <div
        className={`overflow-hidden rounded-lg border transition-opacity ${
          isFetching && !isPending ? "opacity-60" : ""
        }`}
      >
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
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setSheetState(null)
          }}
        />
      )}

      {employeesSheetRole && (
        <RoleEmployeesSheet
          role={employeesSheetRole}
          onOpenChange={(open) => {
            if (!open) setEmployeesSheetRole(null)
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
