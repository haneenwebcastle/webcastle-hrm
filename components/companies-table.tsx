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
import { PlusIcon, EllipsisVerticalIcon } from "lucide-react"

import type { Company, PaginatedCompanies } from "@/lib/api"
import { deactivateCompanyAction } from "@/app/dashboard/companies/actions"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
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
  initialData,
  initialSearch,
  initialShowInactive,
}: {
  initialData: PaginatedCompanies
  initialSearch: string
  initialShowInactive: boolean
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const selectedCompany = useCompanyContextStore((state) => state.selectedCompany)
  const [search, setSearch] = React.useState(initialSearch)
  const [sheetState, setSheetState] = React.useState<
    { mode: "create" } | { mode: "edit"; company: Company } | null
  >(null)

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
      const result = await deactivateCompanyAction(company.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${company.name} deactivated`)
      router.refresh()
    },
    [router]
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
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.isActive ? "outline" : "secondary"}>
            {row.original.isActive ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
            >
              <EllipsisVerticalIcon />
              <span className="sr-only">Open menu</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuItem
                onClick={() => setSheetState({ mode: "edit", company: row.original })}
              >
                Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                onClick={() => void handleDeactivate(row.original)}
              >
                Deactivate
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ),
      },
    ],
    [handleDeactivate]
  )

  // Global switcher selection filters the currently loaded page client-side
  // — it doesn't touch the URL or the server fetch (see company-switcher.tsx
  // and the company-context store for why).
  const visibleItems = React.useMemo(
    () =>
      selectedCompany
        ? initialData.items.filter((c) => c.id === selectedCompany.id)
        : initialData.items,
    [initialData.items, selectedCompany]
  )

  const table = useReactTable({
    data: visibleItems,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  const totalPages = Math.max(1, Math.ceil(initialData.total / initialData.limit))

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
        <Button size="sm" onClick={() => setSheetState({ mode: "create" })}>
          <PlusIcon data-icon="inline-start" />
          Add Company
        </Button>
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
                  No companies found.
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
