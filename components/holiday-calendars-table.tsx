"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { CalendarDaysIcon, EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { HolidayCalendar } from "@/lib/api"
import { deleteHolidayCalendarAction } from "@/app/dashboard/holiday-calendars/actions"
import { holidayCalendarKeys, holidayCalendarsListQueryOptions } from "@/lib/queries/holiday-calendars"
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
import { HolidayCalendarFormDialog } from "@/components/holiday-calendar-form-dialog"
import { SearchInput } from "@/components/search-input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

interface HolidayCalendarsTableProps {
  initialSearch: string
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

export function HolidayCalendarsTable({
  initialSearch,
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
}: HolidayCalendarsTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [dialogState, setDialogState] = React.useState<
    { mode: "create" } | { mode: "edit"; holidayCalendar: HolidayCalendar } | null
  >(null)

  const companyId = useActiveCompanyId(initialCompanyId)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { search: urlSearch, companyId, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...holidayCalendarsListQueryOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: holidayCalendarKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteHolidayCalendarAction(id),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/holiday-calendars?${next.toString()}`)
  }

  const handleDelete = React.useCallback(
    async (holidayCalendar: HolidayCalendar) => {
      const confirmed = await confirm({
        title: `Delete "${holidayCalendar.name}"?`,
        description: "This can't be undone.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(holidayCalendar.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${holidayCalendar.name} deleted`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<HolidayCalendar>[]>(
    () => [
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.isDefault && <Badge>Default</Badge>}
            {!row.original.isActive && (
              <Badge variant="outline" className="text-muted-foreground">
                Inactive
              </Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
          <span className="block max-w-96 truncate text-muted-foreground">
            {row.original.description ?? "—"}
          </span>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const holidayCalendar = row.original
          return (
            <div className="flex items-center justify-end gap-1">
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/dashboard/holiday-calendars/${holidayCalendar.id}/holidays`}>
                  <CalendarDaysIcon data-icon="inline-start" />
                  Holidays
                </Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger
                  render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
                >
                  <EllipsisVerticalIcon />
                  <span className="sr-only">Open menu</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {canEdit && (
                    <DropdownMenuItem onClick={() => setDialogState({ mode: "edit", holidayCalendar })}>
                      Edit
                    </DropdownMenuItem>
                  )}
                  {canDelete && (
                    <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(holidayCalendar)}>
                      Delete
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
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
        Failed to load holiday calendars: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SearchInput
          initialValue={initialSearch}
          placeholder="Search by name"
          aria-label="Search holiday calendars"
        />
        {canCreate && (
          <Button size="sm" onClick={() => setDialogState({ mode: "create" })}>
            <PlusIcon data-icon="inline-start" />
            Add Holiday Calendar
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
                  No holiday calendars found.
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
        <HolidayCalendarFormDialog
          mode={dialogState.mode}
          holidayCalendar={dialogState.mode === "edit" ? dialogState.holidayCalendar : undefined}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setDialogState(null)
          }}
        />
      )}
    </div>
  )
}
