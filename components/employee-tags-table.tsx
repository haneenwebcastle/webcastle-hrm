"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { EmployeeTag } from "@/lib/api"
import { deleteEmployeeTagAction } from "@/app/dashboard/employee-tags/actions"
import { employeeTagKeys, employeeTagsListQueryOptions } from "@/lib/queries/employee-tags"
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
import { EmployeeTagFormDialog } from "@/components/employee-tag-form-dialog"
import { SearchInput } from "@/components/search-input"
import { ListToolbar } from "@/components/ui/list-toolbar"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"

interface EmployeeTagsTableProps {
  initialSearch: string
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

export function EmployeeTagsTable({
  initialSearch,
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
}: EmployeeTagsTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [dialogState, setDialogState] = React.useState<
    { mode: "create" } | { mode: "edit"; employeeTag: EmployeeTag } | null
  >(null)

  const companyId = useActiveCompanyId(initialCompanyId)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { search: urlSearch, companyId, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...employeeTagsListQueryOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: employeeTagKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteEmployeeTagAction(id),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/employee-tags?${next.toString()}`)
  }

  const handleDelete = React.useCallback(
    async (employeeTag: EmployeeTag) => {
      const confirmed = await confirm({
        title: `Delete "${employeeTag.name}"?`,
        description: "Anyone tagged with it will be untagged. This can't be undone.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(employeeTag.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${employeeTag.name} deleted`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<EmployeeTag>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Tag",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <Badge style={{ backgroundColor: row.original.color, color: "#fff" }}>{row.original.name}</Badge>
            {!row.original.isActive && (
              <Badge variant="outline" className="text-muted-foreground">
                Inactive
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const employeeTag = row.original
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
                  <DropdownMenuItem onClick={() => setDialogState({ mode: "edit", employeeTag })}>
                    Edit
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(employeeTag)}>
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
        Failed to load tags: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar
        search={
          <SearchInput initialValue={initialSearch} placeholder="Search by name" aria-label="Search tags" />
        }
        action={
          canCreate && (
            <Button size="sm" onClick={() => setDialogState({ mode: "create" })}>
              <PlusIcon data-icon="inline-start" />
              Add Tag
            </Button>
          )
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No tags found."
        mobileCard={{
          // A tag is only ever its coloured chip plus an Inactive badge, and
          // that's this one cell — so the card is title + actions with no meta.
          title: "name",
          actions: "actions",
        }}
      />

      {/* `page` here is the URL param rather than `data?.page`, so Previous /
          Next stay in step with the URL that drives the query even while a
          page transition is still in flight. */}
      <TablePagination
        page={page}
        totalPages={totalPages}
        total={total}
        onPageChange={(p) => pushParams({ page: String(p) })}
      />

      {dialogState && (
        <EmployeeTagFormDialog
          mode={dialogState.mode}
          employeeTag={dialogState.mode === "edit" ? dialogState.employeeTag : undefined}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setDialogState(null)
          }}
        />
      )}
    </div>
  )
}
