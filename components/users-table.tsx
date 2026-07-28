"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { Company, GroupedPermissions, PaginatedUsers, Role, User } from "@/lib/api"
import { deleteUserAction } from "@/app/dashboard/users/actions"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { UserDirectPermissionsSheet } from "@/components/user-direct-permissions-sheet"
import { UserEffectivePermissionsSheet } from "@/components/user-effective-permissions-sheet"
import { UserFormSheet } from "@/components/user-form-sheet"
import { UserRoleSheet } from "@/components/user-role-sheet"

interface UsersTableProps {
  initialData: PaginatedUsers
  initialSearch: string
  roles: Role[]
  groupedPermissions: GroupedPermissions[]
  companies?: Company[]
  currentUserId: string
  isSuperAdmin: boolean
  canCreate: boolean
  canEdit: boolean
  canAssign: boolean
  canManageDirect: boolean
  canDelete: boolean
}

export function UsersTable({
  initialData,
  initialSearch,
  roles,
  groupedPermissions,
  companies,
  currentUserId,
  isSuperAdmin,
  canCreate,
  canEdit,
  canAssign,
  canManageDirect,
  canDelete,
}: UsersTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const selectedCompany = useCompanyContextStore((state) => state.selectedCompany)
  const [search, setSearch] = React.useState(initialSearch)
  const [formState, setFormState] = React.useState<
    { mode: "create" } | { mode: "edit"; user: User } | null
  >(null)
  const [roleSheetUser, setRoleSheetUser] = React.useState<User | null>(null)
  const [directSheetUser, setDirectSheetUser] = React.useState<User | null>(null)
  const [effectiveSheetUser, setEffectiveSheetUser] = React.useState<User | null>(null)

  const roleById = React.useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles])

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/users?${next.toString()}`)
  }

  // Reacts to the sidebar's company switcher (a global Zustand store, not
  // URL state — see lib/stores/company-context-store.ts) by pushing its
  // selection into this page's own `companyId` search param, which is what
  // actually drives the server-side refetch in app/dashboard/users/page.tsx.
  // Only has an effect for a Super Admin: the switcher itself is only
  // rendered for them (app-sidebar.tsx), and the backend ignores
  // `companyId` entirely for anyone else (user.service.ts's listUsers).
  React.useEffect(() => {
    if (!isSuperAdmin) return
    const currentCompanyId = searchParams.get("companyId") ?? undefined
    const desiredCompanyId = selectedCompany?.id
    if (currentCompanyId === desiredCompanyId) return
    pushParams({ companyId: desiredCompanyId, page: undefined })
    // Only re-run when the switcher's selection actually changes — pushParams
    // itself closes over searchParams, which would otherwise cause this to
    // fire on every param change (including its own navigation).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCompany, isSuperAdmin])

  const handleDelete = React.useCallback(
    async (user: User) => {
      if (!window.confirm(`Delete "${user.name}"? This can't be undone.`)) return
      const result = await deleteUserAction(user.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${user.name} deleted`)
      router.refresh()
    },
    [router]
  )

  const columns = React.useMemo<ColumnDef<User>[]>(
    () => [
      {
        id: "user",
        header: "User",
        cell: ({ row }) => (
          <div className="flex items-center gap-3">
            <Avatar>
              <AvatarImage src={row.original.avatarUrl ?? undefined} alt={row.original.name} />
              <AvatarFallback>{row.original.name.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <div className="flex flex-col">
              <span className="font-medium">
                {row.original.name}
                {row.original.id === currentUserId && (
                  <span className="ml-2 text-xs text-muted-foreground">(you)</span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">{row.original.email}</span>
            </div>
          </div>
        ),
      },
      {
        id: "role",
        header: "Role",
        cell: ({ row }) => {
          const role = row.original.roleId ? roleById.get(row.original.roleId) : null
          if (!role) return <span className="text-muted-foreground">No role</span>
          return (
            <div className="flex items-center gap-2">
              <span>{role.name}</span>
              {role.isSuperAdmin && <Badge>Super Admin</Badge>}
            </div>
          )
        },
      },
      {
        id: "directOverrides",
        header: "Direct overrides",
        cell: ({ row }) =>
          row.original.directPermissions.length > 0 ? (
            <Badge variant="outline">{row.original.directPermissions.length}</Badge>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        accessorKey: "provider",
        header: "Provider",
        cell: ({ row }) => <Badge variant="outline">{row.original.provider}</Badge>,
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const user = row.original
          const role = user.roleId ? roleById.get(user.roleId) : null
          const isSelf = user.id === currentUserId
          return (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Open menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => setEffectiveSheetUser(user)}>
                  View effective permissions
                </DropdownMenuItem>
                {canEdit && (
                  <DropdownMenuItem onClick={() => setFormState({ mode: "edit", user })}>
                    Edit
                  </DropdownMenuItem>
                )}
                {canAssign && (
                  <DropdownMenuItem
                    disabled={isSelf && role?.isSuperAdmin === true}
                    onClick={() => setRoleSheetUser(user)}
                  >
                    Assign role
                  </DropdownMenuItem>
                )}
                {canManageDirect && (
                  <DropdownMenuItem onClick={() => setDirectSheetUser(user)}>
                    Direct permissions
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={isSelf}
                    onClick={() => void handleDelete(user)}
                  >
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
    ],
    [roleById, currentUserId, canEdit, canAssign, canManageDirect, canDelete, handleDelete]
  )

  const table = useReactTable({
    data: initialData.items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const totalPages = Math.max(1, Math.ceil(initialData.total / initialData.limit))

  return (
    <div className="flex flex-col gap-4">
      {isSuperAdmin && (
        <div className="text-sm text-muted-foreground">
          Showing users for:{" "}
          <span className="font-medium text-foreground">
            {selectedCompany ? selectedCompany.name : "All Companies"}
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            pushParams({ search: search || undefined, page: undefined })
          }}
        >
          <Label htmlFor="user-search" className="sr-only">
            Search users
          </Label>
          <Input
            id="user-search"
            placeholder="Search by name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
          <Button type="submit" variant="outline" size="sm">
            Search
          </Button>
        </form>
        {canCreate && (
          <Button size="sm" onClick={() => setFormState({ mode: "create" })}>
            <PlusIcon data-icon="inline-start" />
            Add User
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
            {table.getRowModel().rows.length ? (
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
                  No users found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Page {initialData.page} of {totalPages} ({initialData.total} total)
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={initialData.page <= 1}
            onClick={() => pushParams({ page: String(initialData.page - 1) })}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={initialData.page >= totalPages}
            onClick={() => pushParams({ page: String(initialData.page + 1) })}
          >
            Next
          </Button>
        </div>
      </div>

      {formState && (
        <UserFormSheet
          mode={formState.mode}
          user={formState.mode === "edit" ? formState.user : undefined}
          roles={roles}
          companies={companies}
          onOpenChange={(open) => {
            if (!open) setFormState(null)
          }}
        />
      )}

      {roleSheetUser && (
        <UserRoleSheet
          user={roleSheetUser}
          roles={roles}
          onOpenChange={(open) => {
            if (!open) setRoleSheetUser(null)
          }}
        />
      )}

      {directSheetUser && (
        <UserDirectPermissionsSheet
          user={directSheetUser}
          groupedPermissions={groupedPermissions}
          onOpenChange={(open) => {
            if (!open) setDirectSheetUser(null)
          }}
        />
      )}

      {effectiveSheetUser && (
        <UserEffectivePermissionsSheet
          user={effectiveSheetUser}
          onOpenChange={(open) => {
            if (!open) setEffectiveSheetUser(null)
          }}
        />
      )}
    </div>
  )
}
