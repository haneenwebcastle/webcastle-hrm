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

import type { JobRole } from "@/lib/api"
import { deleteJobRoleAction } from "@/app/dashboard/job-roles/actions"
import { jobRoleKeys, jobRolesListQueryOptions } from "@/lib/queries/job-roles"
import { jobPositionOptionsQueryOptions } from "@/lib/queries/job-positions"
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
import { JobRoleFormDialog } from "@/components/job-role-form-dialog"
import { SearchInput } from "@/components/search-input"

interface JobRolesTableProps {
  initialSearch: string
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

export function JobRolesTable({
  initialSearch,
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
}: JobRolesTableProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [sheetState, setSheetState] = React.useState<
    { mode: "create" } | { mode: "edit"; jobRole: JobRole } | null
  >(null)

  const companyId = useActiveCompanyId(initialCompanyId)

  const urlSearch = searchParams.get("search") ?? undefined
  const page = Number(searchParams.get("page") ?? "1")
  const listParams = { search: urlSearch, companyId, page, limit: 20 }

  const { data, isPending, isFetching, isError, error } = useQuery({
    ...jobRolesListQueryOptions(listParams),
    placeholderData: (previousData, previousQuery) => {
      const prevParams = previousQuery?.queryKey[2] as typeof listParams | undefined
      const sameScope =
        prevParams !== undefined &&
        prevParams.companyId === listParams.companyId &&
        prevParams.search === listParams.search
      return sameScope ? keepPreviousData(previousData) : undefined
    },
  })

  const { data: jobPositions = [] } = useQuery(jobPositionOptionsQueryOptions(companyId))
  const positionNameById = React.useMemo(
    () => new Map(jobPositions.map((p) => [p.id, p.name])),
    [jobPositions]
  )

  const invalidate = () => queryClient.invalidateQueries({ queryKey: jobRoleKeys.all })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteJobRoleAction(id),
  })

  const pushParams = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams(searchParams.toString())
    for (const [key, value] of Object.entries(updates)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    router.push(`/dashboard/job-roles?${next.toString()}`)
  }

  const handleDelete = React.useCallback(
    async (jobRole: JobRole) => {
      const confirmed = await confirm({
        title: `Delete "${jobRole.name}"?`,
        description: "This can't be undone.",
        confirmLabel: "Delete",
        variant: "destructive",
      })
      if (!confirmed) return
      const result = await deleteMutation.mutateAsync(jobRole.id)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      toast.success(`${jobRole.name} deleted`)
      await invalidate()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [deleteMutation]
  )

  const columns = React.useMemo<ColumnDef<JobRole>[]>(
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
        id: "jobPosition",
        header: "Job Position",
        cell: ({ row }) => <span>{positionNameById.get(row.original.jobPositionId) ?? "—"}</span>,
      },
      {
        accessorKey: "description",
        header: "Description",
        cell: ({ row }) => (
          <span className="block max-w-80 truncate text-muted-foreground">
            {row.original.description ?? "—"}
          </span>
        ),
      },
      {
        id: "actions",
        cell: ({ row }) => {
          const jobRole = row.original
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
                  <DropdownMenuItem onClick={() => setSheetState({ mode: "edit", jobRole })}>
                    Edit
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(jobRole)}>
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )
        },
      },
    ],
    [canEdit, canDelete, handleDelete, positionNameById]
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
        Failed to load job roles: {error instanceof Error ? error.message : "Unknown error"}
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
            aria-label="Search job roles"
          />
        }
        action={
          canCreate && (
            <Button size="sm" onClick={() => setSheetState({ mode: "create" })}>
              <PlusIcon data-icon="inline-start" />
              Add Job Role
            </Button>
          )
        }
      />

      <ResponsiveDataTable
        table={table}
        columns={columns}
        isPending={isPending}
        isFetching={isFetching}
        emptyMessage="No job roles found."
        mobileCard={{
          title: "name",
          // The parent job position, since role names ("Senior Developer") repeat
          // across positions and the position is what disambiguates them.
          subtitle: "jobPosition",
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

      {sheetState && (
        <JobRoleFormDialog
          mode={sheetState.mode}
          jobRole={sheetState.mode === "edit" ? sheetState.jobRole : undefined}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setSheetState(null)
          }}
        />
      )}
    </div>
  )
}
