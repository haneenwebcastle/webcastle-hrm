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
import { PlusIcon, EllipsisVerticalIcon } from "lucide-react"

import type { Company } from "@/lib/api"
import { deactivateCompanyAction } from "@/app/dashboard/companies/actions"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { companyKeys, companiesListQueryOptions } from "@/lib/queries/companies"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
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
import { CompanyFormSheet } from "@/components/company-form-sheet"

export function CompaniesTable({
  initialSearch,
  initialShowInactive,
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
}: {
  initialSearch: string
  initialShowInactive: boolean
  // Cookie-derived (see lib/company-cookie.ts), synchronously known on the
  // very first render. Used until the Zustand store's async
  // encrypted-localStorage rehydration finishes — same pattern as
  // components/users-table.tsx and components/company-switcher.tsx.
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const hasHydrated = useCompanyContextStore((state) => state.hasHydrated)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  const selectedCompanyId = hasHydrated ? (storeCompanyId ?? undefined) : initialCompanyId
  const [search, setSearch] = React.useState(initialSearch)
  const [sheetState, setSheetState] = React.useState<
    { mode: "create" } | { mode: "edit"; company: Company } | null
  >(null)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const isActive = searchParams.get("isActive") === "false" ? false : undefined
  const listParams = { search: urlSearch, isActive, page, limit: 20 }

  const { data, isPending, isError, error } = useQuery({
    ...companiesListQueryOptions(listParams),
    placeholderData: keepPreviousData,
  })

  const deactivateMutation = useMutation({ mutationFn: deactivateCompanyAction })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/companies?${next.toString()}`)
  }

  const handleDeactivate = React.useCallback(
    async (company: Company) => {
      if (!window.confirm(`Deactivate "${company.name}"? It will be hidden from the active list.`)) {
        return
      }
      const result = await deactivateMutation.mutateAsync(company.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${company.name} deactivated`)
      await queryClient.invalidateQueries({ queryKey: companyKeys.all })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deactivateMutation]
  )

  const columns = React.useMemo<ColumnDef<Company>[]>(
    () => [
      {
        id: "logo",
        header: () => null,
        cell: ({ row }) => (
          <Avatar>
            <AvatarImage src={row.original.logoUrl ?? undefined} alt={row.original.name} />
            <AvatarFallback>{row.original.name.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
        ),
      },
      {
        accessorKey: "name",
        header: "Name",
      },
      {
        accessorKey: "prefix",
        header: "Prefix",
        cell: ({ row }) => <Badge variant="outline">{row.original.prefix}</Badge>,
      },
      {
        accessorKey: "address",
        header: "Address",
        cell: ({ row }) => (
          <span className="block max-w-60 truncate" title={row.original.address}>
            {row.original.address}
          </span>
        ),
      },
      {
        accessorKey: "emailDomain",
        header: "Email domain",
        cell: ({ row }) =>
          row.original.emailDomain ? (
            <Badge variant="outline">{row.original.emailDomain}</Badge>
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.isActive ? "outline" : "secondary"}>
            {row.original.isActive ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      // Only present at all if there's at least one action to offer — unlike
      // roles-table.tsx's equivalent column, there's no permission-free
      // filler item (e.g. "View users") to keep the dropdown non-empty here.
      ...(canEdit || canDelete
        ? [
            {
              id: "actions",
              cell: ({ row }: { row: { original: Company } }) => (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
                  >
                    <EllipsisVerticalIcon />
                    <span className="sr-only">Open menu</span>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-40">
                    {canEdit && (
                      <DropdownMenuItem
                        onClick={() => setSheetState({ mode: "edit", company: row.original })}
                      >
                        Edit
                      </DropdownMenuItem>
                    )}
                    {canDelete && (
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => void handleDeactivate(row.original)}
                      >
                        Deactivate
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              ),
            },
          ]
        : []),
    ],
    [handleDeactivate, canEdit, canDelete]
  )

  const items = data?.items ?? []

  // Global switcher selection filters the currently loaded page client-side
  // — it doesn't touch the URL or the query key (see company-switcher.tsx
  // and the company-context store for why: this page already has the whole
  // small, superadmin-only company list loaded, so there's no server round
  // trip to save by turning this into a query param too).
  const visibleItems = React.useMemo(
    () => (selectedCompanyId ? items.filter((c) => c.id === selectedCompanyId) : items),
    [items, selectedCompanyId]
  )

  const table = useReactTable({
    data: visibleItems,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load companies: {error instanceof Error ? error.message : "Unknown error"}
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
          <Label htmlFor="company-search" className="sr-only">
            Search companies
          </Label>
          <Input
            id="company-search"
            placeholder="Search by name or prefix"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-64"
          />
          <Button type="submit" variant="outline" size="sm">
            Search
          </Button>
          <Label htmlFor="show-inactive" className="ml-2 flex items-center gap-2 text-sm">
            <Checkbox
              id="show-inactive"
              checked={initialShowInactive}
              onCheckedChange={(checked) =>
                pushParams({ isActive: checked ? "false" : undefined, page: undefined })
              }
            />
            Show inactive
          </Label>
        </form>
        {canCreate && (
          <Button size="sm" onClick={() => setSheetState({ mode: "create" })}>
            <PlusIcon data-icon="inline-start" />
            Add Company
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
                  No companies found.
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
        <CompanyFormSheet
          mode={sheetState.mode}
          company={sheetState.mode === "edit" ? sheetState.company : undefined}
          onOpenChange={(open) => {
            if (!open) setSheetState(null)
          }}
        />
      )}
    </div>
  )
}
