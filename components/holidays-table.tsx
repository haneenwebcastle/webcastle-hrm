"use client"

import * as React from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from "@tanstack/react-table"
import { toast } from "sonner"
import { ArrowLeftIcon, EllipsisVerticalIcon, PlusIcon } from "lucide-react"

import type { Holiday } from "@/lib/api"
import { deleteHolidayAction } from "@/app/dashboard/holiday-calendars/actions"
import { holidayKeys, holidaysListQueryOptions } from "@/lib/queries/holidays"
import { useConfirm } from "@/components/providers/confirm-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { HolidayFormDialog } from "@/components/holiday-form-dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

interface HolidaysTableProps {
  holidayCalendarId: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

export function HolidaysTable({ holidayCalendarId, canCreate, canEdit, canDelete }: HolidaysTableProps) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [dialogState, setDialogState] = React.useState<
    { mode: "create" } | { mode: "edit"; holiday: Holiday } | null
  >(null)

  const listParams = { holidayCalendarId, page: 1, limit: 100 }
  const { data, isPending, isError, error } = useQuery(holidaysListQueryOptions(listParams))

  const invalidate = () => queryClient.invalidateQueries({ queryKey: holidayKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteHolidayAction(id, holidayCalendarId),
  })

  const handleDelete = React.useCallback(
    async (holiday: Holiday) => {
      const confirmed = await confirm({
        title: `Delete "${holiday.name}"?`,
        description: "This can't be undone.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(holiday.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${holiday.name} deleted`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<Holiday>[]>(
    () => [
      {
        accessorKey: "date",
        header: "Date",
        cell: ({ row }) => (
          <span className="font-medium">
            {new Date(row.original.date).toLocaleDateString(undefined, {
              weekday: "short",
              year: "numeric",
              month: "short",
              day: "numeric",
            })}
          </span>
        ),
      },
      {
        accessorKey: "name",
        header: "Name",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span>{row.original.name}</span>
            {row.original.isOptional && <Badge variant="outline">Optional</Badge>}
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
          const holiday = row.original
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
                  <DropdownMenuItem onClick={() => setDialogState({ mode: "edit", holiday })}>
                    Edit
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(holiday)}>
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

  const items = React.useMemo(
    () => [...(data?.items ?? [])].sort((a, b) => a.date.localeCompare(b.date)),
    [data?.items]
  )
  const table = useReactTable({
    data: items,
    columns,
    getCoreRowModel: getCoreRowModel(),
  })

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load holidays: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link href="/dashboard/holiday-calendars">
            <ArrowLeftIcon data-icon="inline-start" />
            Back to calendars
          </Link>
        </Button>
        {canCreate && (
          <Button size="sm" onClick={() => setDialogState({ mode: "create" })}>
            <PlusIcon data-icon="inline-start" />
            Add Holiday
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
                  No holidays added to this calendar yet.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {dialogState && (
        <HolidayFormDialog
          mode={dialogState.mode}
          holiday={dialogState.mode === "edit" ? dialogState.holiday : undefined}
          holidayCalendarId={holidayCalendarId}
          onOpenChange={(open) => {
            if (!open) setDialogState(null)
          }}
        />
      )}
    </div>
  )
}
