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
import { CheckIcon, EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { SalaryComponent, SalaryComponentType } from "@/lib/api"
import { deleteSalaryComponentAction } from "@/app/dashboard/salary-components/actions"
import { salaryComponentKeys, salaryComponentsListQueryOptions } from "@/lib/queries/salary-components"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SalaryComponentFormDialog } from "@/components/salary-component-form-dialog"
import { SalaryComponentTypeBadge } from "@/components/salary-component-type-badge"
import { SearchInput } from "@/components/search-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

interface SalaryComponentsTableProps {
  initialSearch: string
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

const PERCENTAGE_OF_LABELS: Record<string, string> = {
  grossEarnings: "Gross Earnings",
  basic: "Basic",
  ctc: "CTC",
}

function calculationLabel(component: SalaryComponent): string {
  if (component.calculationType === "statutory") return "Statutory"
  if (component.calculationType === "formula") return "Formula"
  if (component.calculationType === "percentage") {
    const of = component.percentageOf ? (PERCENTAGE_OF_LABELS[component.percentageOf] ?? component.percentageOf) : "—"
    return `% of ${of}`
  }
  return component.calculationType
}

export function SalaryComponentsTable({
  initialSearch,
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
}: SalaryComponentsTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [dialogState, setDialogState] = React.useState<
    { mode: "create" } | { mode: "edit"; salaryComponent: SalaryComponent } | null
  >(null)

  const companyId = useActiveCompanyId(initialCompanyId)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const type = (searchParams.get("type") as SalaryComponentType | null) ?? undefined
  const listParams = { search: urlSearch, companyId, type, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...salaryComponentsListQueryOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search &&
        prevParams.type === listParams.type
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: salaryComponentKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteSalaryComponentAction(id, companyId),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/salary-components?${next.toString()}`)
  }

  const handleTypeFilterChange = (value: string | undefined) => {
    pushParams({ type: value, page: undefined })
  }

  const handleDelete = React.useCallback(
    async (salaryComponent: SalaryComponent) => {
      const confirmed = await confirm({
        title: `Delete "${salaryComponent.name}"?`,
        description: "This can't be undone. Salary structures already using this component are unaffected.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(salaryComponent.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${salaryComponent.name} deleted`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<SalaryComponent>[]>(
    () => [
      {
        id: "name",
        header: "Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.isSystem && (
              <Badge variant="outline" className="text-muted-foreground">
                System
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: "code",
        header: "Code",
        cell: ({ row }) => <span className="font-mono text-xs">{row.original.code}</span>,
      },
      {
        id: "type",
        header: "Type",
        cell: ({ row }) => <SalaryComponentTypeBadge type={row.original.type} />,
      },
      {
        id: "calculation",
        header: "Calculation",
        cell: ({ row }) => <span className="text-muted-foreground">{calculationLabel(row.original)}</span>,
      },
      {
        id: "taxable",
        header: "Taxable",
        cell: ({ row }) =>
          row.original.taxable ? (
            <CheckIcon className="size-4 text-muted-foreground" />
          ) : (
            <span className="text-muted-foreground">—</span>
          ),
      },
      {
        id: "status",
        header: "Status",
        cell: ({ row }) => (
          <Badge variant={row.original.isActive ? "default" : "secondary"}>
            {row.original.isActive ? "Active" : "Inactive"}
          </Badge>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const salaryComponent = row.original
          const locked = salaryComponent.isSystem
          if (!canEdit && !canDelete) return null
          return (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Open menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                {canEdit && (
                  <DropdownMenuItem
                    disabled={locked}
                    onClick={() => setDialogState({ mode: "edit", salaryComponent })}
                  >
                    Edit
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={locked}
                    onClick={() => void handleDelete(salaryComponent)}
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
    [canEdit, canDelete, handleDelete]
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
        Failed to load salary components: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SearchInput
          initialValue={initialSearch}
          placeholder="Search by name"
          aria-label="Search salary components"
        />
        {canCreate && (
          <Button size="sm" onClick={() => setDialogState({ mode: "create" })}>
            <PlusIcon data-icon="inline-start" />
            Add Salary Component
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          value={type ?? "all"}
          onValueChange={(value) => handleTypeFilterChange(!value || value === "all" ? undefined : value)}
          items={[
            { label: "All types", value: "all" },
            { label: "Earning", value: "earning" },
            { label: "Deduction", value: "deduction" },
          ]}
        >
          <SelectTrigger className="w-[160px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            <SelectItem value="earning">Earning</SelectItem>
            <SelectItem value="deduction">Deduction</SelectItem>
          </SelectContent>
        </Select>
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
                  No salary components found.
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

      {dialogState && (
        <SalaryComponentFormDialog
          mode={dialogState.mode}
          salaryComponent={dialogState.mode === "edit" ? dialogState.salaryComponent : undefined}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setDialogState(null)
          }}
        />
      )}
    </div>
  )
}
