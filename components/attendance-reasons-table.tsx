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

import type { AttendanceReason } from "@/lib/api"
import { deleteAttendanceReasonAction } from "@/app/dashboard/attendance-reasons/actions"
import { attendanceReasonKeys, attendanceReasonsListQueryOptions } from "@/lib/queries/attendance-reasons"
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
import { AttendanceReasonFormDialog } from "@/components/attendance-reason-form-dialog"
import { SearchInput } from "@/components/search-input"

interface AttendanceReasonsTableProps {
  initialSearch: string
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

export function AttendanceReasonsTable({
  initialSearch,
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
}: AttendanceReasonsTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [dialogState, setDialogState] = React.useState<
    { mode: "create" } | { mode: "edit"; attendanceReason: AttendanceReason } | null
  >(null)

  const companyId = useActiveCompanyId(initialCompanyId)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { search: urlSearch, companyId, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...attendanceReasonsListQueryOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: attendanceReasonKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteAttendanceReasonAction(id),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/attendance-reasons?${next.toString()}`)
  }

  const handleDelete = React.useCallback(
    async (attendanceReason: AttendanceReason) => {
      const confirmed = await confirm({
        title: `Delete "${attendanceReason.name}"?`,
        description: "This can't be undone.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(attendanceReason.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${attendanceReason.name} deleted`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<AttendanceReason>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Reason",
        cell: ({ row }) => (
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <span className="font-medium">{row.original.name}</span>
              {!row.original.isActive && (
                <Badge variant="outline" className="text-muted-foreground">
                  Inactive
                </Badge>
              )}
            </div>
            {row.original.description && (
              <span className="text-xs text-muted-foreground">{row.original.description}</span>
            )}
          </div>
        ),
      },
      {
        id: "appliesTo",
        header: "Applies To",
        cell: ({ row }) =>
          row.original.appliesTo.length === 0 ? (
            <span className="text-xs text-muted-foreground">Any</span>
          ) : (
            <div className="flex flex-wrap gap-1">
              {row.original.appliesTo.map((trigger) => (
                <Badge key={trigger} variant="secondary">
                  {trigger.replace(/_/g, " ")}
                </Badge>
              ))}
            </div>
          ),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const attendanceReason = row.original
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
                  <DropdownMenuItem onClick={() => setDialogState({ mode: "edit", attendanceReason })}>
                    Edit
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(attendanceReason)}>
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
        Failed to load reasons: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <ListToolbar
        search={
          <SearchInput initialValue={initialSearch} placeholder="Search by name" aria-label="Search reasons" />
        }
        action={
          canCreate && (
            <Button size="sm" onClick={() => setDialogState({ mode: "create" })}>
              <PlusIcon data-icon="inline-start" />
              Add Reason
            </Button>
          )
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No reasons found."
        mobileCard={{
          // The Reason cell already stacks name + Inactive badge + description,
          // so it is the whole card headline and no subtitle is needed.
          title: "name",
          actions: "actions",
          // "Applies To" stays as meta — its trigger badges are the only thing
          // that distinguishes one reason's scope from another's.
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
        <AttendanceReasonFormDialog
          mode={dialogState.mode}
          attendanceReason={dialogState.mode === "edit" ? dialogState.attendanceReason : undefined}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setDialogState(null)
          }}
        />
      )}
    </div>
  )
}
