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

import type { User } from "@/lib/api"
import { deleteUserAction } from "@/app/dashboard/users/actions"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { companiesListQueryOptions } from "@/lib/queries/companies"
import { rolesListQueryOptions } from "@/lib/queries/roles"
import { userKeys, usersListQueryOptions } from "@/lib/queries/users"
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
import { UserCompanySheet } from "@/components/user-company-sheet"
import { UserDirectPermissionsSheet } from "@/components/user-direct-permissions-sheet"
import { UserEffectivePermissionsSheet } from "@/components/user-effective-permissions-sheet"
import { UserFormSheet } from "@/components/user-form-sheet"
import { UserRoleSheet } from "@/components/user-role-sheet"

interface UsersTableProps {
  initialSearch: string
  // Cookie-derived (see lib/company-cookie.ts), synchronously known on the
  // very first render — unlike the Zustand store below, which only becomes
  // trustworthy once its encrypted-localStorage rehydration finishes (see
  // `hasHydrated`). Used as the query-scoping value until that happens, so
  // the first client render's query key matches what the server prefetched
  // and there's no flash of a different company's (or the unfiltered) list.
  initialCompanyId?: string
  currentUserId: string
  isSuperAdmin: boolean
  canCreate: boolean
  canEdit: boolean
  canAssign: boolean
  canManageDirect: boolean
  canDelete: boolean
}

export function UsersTable({
  initialSearch,
  initialCompanyId,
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
  const queryClient = useQueryClient()
  const hasHydrated = useCompanyContextStore((state) => state.hasHydrated)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  const [search, setSearch] = React.useState(initialSearch)
  const [formState, setFormState] = React.useState<
    { mode: "create" } | { mode: "edit"; user: User } | null
  >(null)
  const [roleSheetUser, setRoleSheetUser] = React.useState<User | null>(null)
  const [companySheetUser, setCompanySheetUser] = React.useState<User | null>(null)
  const [directSheetUser, setDirectSheetUser] = React.useState<User | null>(null)
  const [effectiveSheetUser, setEffectiveSheetUser] = React.useState<User | null>(null)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  // Before the store finishes rehydrating, trust the server/cookie-derived
  // prop (matches what was prefetched); once it has, the live store value
  // takes over so switching companies mid-session updates instantly.
  const companyId = hasHydrated ? (storeCompanyId ?? undefined) : initialCompanyId
  const listParams = { search: urlSearch, companyId, page, limit: 20 }
  // Only meaningful for a Super Admin (the switcher itself, and the "all
  // companies" list needed to resolve its display name, only render/fetch
  // for them) — see app-sidebar.tsx and user.service.ts's listUsers.
  const { data: companiesData } = useQuery({
    ...companiesListQueryOptions({ limit: 100 }),
    enabled: isSuperAdmin,
  })
  const selectedCompanyName = companiesData?.items.find((c) => c.id === companyId)?.name

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...usersListQueryOptions(listParams),
    // Only bridge with the previous page's data when this is a pagination
    // step within the *same* scope (same company/search/role). When the
    // scope itself changes — most commonly the Super Admin switching
    // companies via the sidebar — showing the old company's rows while the
    // new (possibly empty) result loads reads as "these are this company's
    // users," which is actively misleading rather than a helpful no-flash
    // transition. In that case we fall through to the plain loading state
    // instead of `keepPreviousData`.
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })
  // Every role (not just this page's users' roles) — needed to resolve each
  // row's role name and to feed the assign-role/create-user pickers. Same
  // queryKey the Roles page itself uses, so this is a cache hit whenever
  // that page has been visited this session, not a second network round trip.
  const { data: rolesData } = useQuery(rolesListQueryOptions({ limit: 100 }))
  const roles = rolesData?.items ?? []

  const roleById = React.useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles])

  const deleteMutation = useMutation({ mutationFn: deleteUserAction })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/users?${next.toString()}`)
  }

  // companyId above already comes straight from the store (once hydrated),
  // so switching companies via the sidebar re-derives `listParams` and
  // `useQuery` refetches on its own — no URL involvement needed. The only
  // thing still worth doing here is resetting pagination back to page 1 so
  // switching companies mid-way through page 3 of company A doesn't leave
  // you looking at an out-of-range page of company B.
  const prevCompanyIdRef = React.useRef(companyId)
  React.useEffect(() => {
    if (!hasHydrated || prevCompanyIdRef.current === companyId) return
    prevCompanyIdRef.current = companyId
    if (page !== 1) pushParams({ page: undefined })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, hasHydrated])

  const handleDelete = React.useCallback(
    async (user: User) => {
      if (!window.confirm(`Delete "${user.name}"? This can't be undone.`)) return
      const result = await deleteMutation.mutateAsync(user.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${user.name} deleted`)
      await queryClient.invalidateQueries({ queryKey: userKeys.all })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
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
                {canAssign && isSuperAdmin && (
                  <DropdownMenuItem onClick={() => setCompanySheetUser(user)}>
                    Assign company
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
    [roleById, currentUserId, canEdit, canAssign, canManageDirect, canDelete, handleDelete, isSuperAdmin]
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

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load users: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {isSuperAdmin && (
        <div className="text-sm text-muted-foreground">
          Showing users for:{" "}
          <span className="font-medium text-foreground">
            {companyId ? (selectedCompanyName ?? "…") : "All Companies"}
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
                  No users found.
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

      {formState && (
        <UserFormSheet
          mode={formState.mode}
          user={formState.mode === "edit" ? formState.user : undefined}
          roles={roles}
          isSuperAdmin={isSuperAdmin}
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

      {companySheetUser && (
        <UserCompanySheet
          user={companySheetUser}
          onOpenChange={(open) => {
            if (!open) setCompanySheetUser(null)
          }}
        />
      )}

      {directSheetUser && (
        <UserDirectPermissionsSheet
          user={directSheetUser}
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
