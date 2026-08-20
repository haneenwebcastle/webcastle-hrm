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

import type { BlackoutPeriod } from "@/lib/api"
import { deleteBlackoutPeriodAction } from "@/app/dashboard/leave-restrictions/actions"
import { blackoutPeriodKeys, blackoutPeriodsListQueryOptions } from "@/lib/queries/blackout-periods"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { leaveTypeOptionsQueryOptions } from "@/lib/queries/leave-types"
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
import { BlackoutPeriodFormDialog } from "@/components/blackout-period-form-dialog"

interface BlackoutPeriodsTableProps {
  initialCompanyId?: string
  canManage: boolean
}

export function BlackoutPeriodsTable({ initialCompanyId, canManage }: BlackoutPeriodsTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [dialogState, setDialogState] = React.useState<
    { mode: "create" } | { mode: "edit"; blackoutPeriod: BlackoutPeriod } | null
  >(null)

  const companyId = useActiveCompanyId(initialCompanyId)

  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { companyId, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...blackoutPeriodsListQueryOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      return prevParams?.companyId === listParams.companyId ? keepPreviousData(previousData) : undefined
    },
  })

  const { data: departmentOptions } = useQuery(departmentOptionsQueryOptions(companyId))
  const { data: leaveTypeOptions } = useQuery(leaveTypeOptionsQueryOptions(companyId))

  const departmentName = (id: string | null) =>
    id ? (departmentOptions?.find((d) => d.id === id)?.name ?? "—") : "Whole company"
  const leaveTypeName = (id: string | null) =>
    id ? (leaveTypeOptions?.find((lt) => lt.id === id)?.name ?? "—") : "All leave types"

  const invalidate = () => queryClient.invalidateQueries({ queryKey: blackoutPeriodKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteBlackoutPeriodAction(id),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/leave-restrictions?${next.toString()}`)
  }

  const handleDelete = React.useCallback(
    async (blackoutPeriod: BlackoutPeriod) => {
      const confirmed = await confirm({
        title: `Delete "${blackoutPeriod.name}"?`,
        description: "This can't be undone.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(blackoutPeriod.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${blackoutPeriod.name} deleted`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<BlackoutPeriod>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {!row.original.isActive && (
              <Badge variant="outline" className="text-muted-foreground">
                Inactive
              </Badge>
            )}
          </div>
        ),
      },
      {
        id: "range",
        header: "Dates",
        cell: ({ row }) => (
          <span className="text-sm">
            {row.original.startDate.slice(0, 10)} → {row.original.endDate.slice(0, 10)}
          </span>
        ),
      },
      {
        id: "scope",
        header: "Scope",
        cell: ({ row }) => (
          <div className="flex flex-wrap gap-1">
            <Badge variant="outline">{departmentName(row.original.departmentId)}</Badge>
            <Badge variant="outline">{leaveTypeName(row.original.leaveTypeId)}</Badge>
          </div>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const blackoutPeriod = row.original
          if (!canManage) return null
          return (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Open menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => setDialogState({ mode: "edit", blackoutPeriod })}>
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(blackoutPeriod)}>
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [canManage, handleDelete, departmentOptions, leaveTypeOptions]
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
        Failed to load blackout periods: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      {/* This screen has no search box, so the toolbar is the Add button alone —
          `items-end` keeps it right-aligned the way the old justify-end row was. */}
      <ListToolbar
        className="items-end"
        action={
          canManage && (
            <Button size="sm" onClick={() => setDialogState({ mode: "create" })}>
              <PlusIcon data-icon="inline-start" />
              Add Blackout Period
            </Button>
          )
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No blackout periods found."
        mobileCard={{
          title: "name",
          // A blackout period's date range is half of its identity (names like
          // "Year-end freeze" recur), and the "→" range is self-labelling.
          subtitle: "range",
          actions: "actions",
          // Scope's two badges (department + leave type) stay as meta — they're
          // what tells two same-named periods apart.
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
        <BlackoutPeriodFormDialog
          mode={dialogState.mode}
          blackoutPeriod={dialogState.mode === "edit" ? dialogState.blackoutPeriod : undefined}
          companyId={companyId}
          departmentOptions={departmentOptions ?? []}
          leaveTypeOptions={leaveTypeOptions ?? []}
          onOpenChange={(open) => {
            if (!open) setDialogState(null)
          }}
        />
      )}
    </div>
  )
}
