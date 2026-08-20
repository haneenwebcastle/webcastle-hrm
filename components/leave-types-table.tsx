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

import type { LeaveType } from "@/lib/api"
import { deleteLeaveTypeAction } from "@/app/dashboard/leave-types/actions"
import { leaveTypeKeys, leaveTypesListQueryOptions } from "@/lib/queries/leave-types"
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
import { ListToolbar } from "@/components/ui/list-toolbar"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"
import { TablePagination } from "@/components/ui/table-pagination"
import { LeaveTypeFormDialog } from "@/components/leave-type-form-dialog"
import { SearchInput } from "@/components/search-input"

interface LeaveTypesTableProps {
  initialSearch: string
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

export function LeaveTypesTable({
  initialSearch,
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
}: LeaveTypesTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [dialogState, setDialogState] = React.useState<
    { mode: "create" } | { mode: "edit"; leaveType: LeaveType } | null
  >(null)

  const companyId = useActiveCompanyId(initialCompanyId)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { search: urlSearch, companyId, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...leaveTypesListQueryOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: leaveTypeKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteLeaveTypeAction(id),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/leave-types?${next.toString()}`)
  }

  const handleDelete = React.useCallback(
    async (leaveType: LeaveType) => {
      const confirmed = await confirm({
        title: `Delete "${leaveType.name}"?`,
        description: "This can't be undone. Leave types that already have ledger history can't be deleted.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(leaveType.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${leaveType.name} deleted`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<LeaveType>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.code && (
              <Badge variant="outline" className="font-mono text-xs">
                {row.original.code}
              </Badge>
            )}
            {row.original.isCompOff && <Badge variant="secondary">Comp-Off</Badge>}
            {!row.original.isActive && (
              <Badge variant="outline" className="text-muted-foreground">
                Inactive
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: "policy",
        header: "Policy",
        cell: ({ row }) => {
          const lt = row.original
          return (
            <div className="flex flex-wrap gap-1">
              <Badge variant="outline">{lt.isPaid ? "Paid" : "Unpaid"}</Badge>
              <Badge variant="outline">{lt.annualEntitlement} days/yr</Badge>
              {lt.accrualFrequency !== "none" && (
                <Badge variant="outline">Accrues {lt.accrualFrequency}</Badge>
              )}
              {!lt.requiresApproval && <Badge variant="outline">Auto-approved</Badge>}
            </div>
          )
        },
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const leaveType = row.original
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
                  <DropdownMenuItem onClick={() => setDialogState({ mode: "edit", leaveType })}>
                    Edit
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(leaveType)}>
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
        Failed to load leave types: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar
        search={
          <SearchInput
            initialValue={initialSearch}
            placeholder="Search by name"
            aria-label="Search leave types"
          />
        }
        action={
          canCreate && (
            <Button size="sm" onClick={() => setDialogState({ mode: "create" })}>
              <PlusIcon data-icon="inline-start" />
              Add Leave Type
            </Button>
          )
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No leave types found."
        mobileCard={{
          // The Name cell already carries the code / Comp-Off / Inactive badges,
          // so it is the whole headline and there's nothing left for a subtitle.
          title: "name",
          actions: "actions",
          // Policy's four badges stay one meta row: the cluster is already
          // `flex-wrap`, so it wraps to two short lines inside the card rather
          // than overflowing, and dropping it would hide paid/entitlement —
          // the only reason to open this list on a phone.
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
        <LeaveTypeFormDialog
          mode={dialogState.mode}
          leaveType={dialogState.mode === "edit" ? dialogState.leaveType : undefined}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setDialogState(null)
          }}
        />
      )}
    </div>
  )
}
