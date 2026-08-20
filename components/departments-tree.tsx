"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import {
  ChevronRightIcon,
  EllipsisVerticalIcon,
  NetworkIcon,
  PlusIcon,
} from "lucide-react"

import type { DepartmentTreeNode } from "@/lib/api"
import { deleteDepartmentAction } from "@/app/dashboard/departments/actions"
import { departmentKeys, departmentTreeQueryOptions } from "@/lib/queries/departments"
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
import { DepartmentFormDialog } from "@/components/department-form-dialog"

interface DepartmentsTreeProps {
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}

/**
 * Per-level indentation for the wrapper around a node's children, replacing
 * the old per-row `paddingLeft: depth * 24 + 12`. Kept identical to
 * org-chart-tree.tsx's copy (that file carries the full rationale) — the short
 * version: nesting lets each level draw a 1px `border-l` rail down its whole
 * subtree, which is a depth cue that costs 1px instead of 24, and below `md`
 * the step has to be capped because `depth * 24` ate 108px of a 375px
 * viewport by depth 4 inside an `overflow-hidden` container that clipped
 * rather than scrolled. `md` and up is `ml-6`, i.e. the original 24px step
 * exactly, with the row's `px-3` supplying the `+ 12`.
 */
function childIndentClass(childDepth: number): string {
  return childDepth <= 3 ? "ml-3 border-l md:ml-6" : "ml-1 border-l md:ml-6"
}

type SheetState =
  | { mode: "create"; parentId: string | null }
  | { mode: "edit"; department: DepartmentTreeNode }
  | null

export function DepartmentsTree({
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
}: DepartmentsTreeProps) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const companyId = useActiveCompanyId(initialCompanyId)

  const { data: tree = [], isPending, isFetching, isError, error } = useQuery(
    departmentTreeQueryOptions(companyId)
  )

  const [sheetState, setSheetState] = React.useState<SheetState>(null)
  // Collapsed-by-default beyond the first level would hide structure on
  // first load; instead everything starts expanded and the user collapses
  // what they don't need — matches how small-to-medium org charts (a few
  // dozen departments, not thousands) are actually browsed.
  const [collapsed, setCollapsed] = React.useState<Set<string>>(new Set())

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteDepartmentAction(id),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: departmentKeys.all })

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleDelete = async (department: DepartmentTreeNode) => {
    const confirmed = await confirm({
      title: `Delete "${department.name}"?`,
      description:
        department.children.length > 0
          ? "This department has sub-departments — move or delete them first."
          : "This can't be undone.",
      confirmLabel: "Delete",
      variant: "destructive",
    })
    if (!confirmed) return

    const result = await deleteMutation.mutateAsync(department.id)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`${department.name} deleted`)
    await invalidate()
  }

  const renderNode = (node: DepartmentTreeNode, depth: number): React.ReactNode => {
    const isCollapsed = collapsed.has(node.id)
    const hasChildren = node.children.length > 0

    return (
      <div key={node.id}>
        <div className="flex items-center gap-2 rounded-lg border-b px-3 py-2.5 last:border-b-0 hover:bg-muted/50">
          <Button
            variant="ghost"
            size="icon-sm"
            className="shrink-0"
            disabled={!hasChildren}
            onClick={() => toggleCollapsed(node.id)}
          >
            {hasChildren ? (
              <ChevronRightIcon className={isCollapsed ? "" : "rotate-90"} />
            ) : (
              <span className="block size-4" />
            )}
          </Button>
          <NetworkIcon className="size-4 shrink-0 text-muted-foreground" />
          {/* min-w-0 alongside truncate: without it a flex item's
              min-width:auto floor keeps it at its full text width, so a long
              department name pushed the code badge and the actions menu past
              the container's right edge (and this container is
              overflow-hidden) instead of ellipsising. */}
          <span className="min-w-0 truncate font-medium">{node.name}</span>
          {node.code && (
            <Badge variant="secondary" className="font-mono text-xs">
              {node.code}
            </Badge>
          )}
          {!node.isActive && (
            <Badge variant="outline" className="text-muted-foreground">
              Inactive
            </Badge>
          )}
          {node.description && (
            <span className="hidden min-w-0 truncate text-sm text-muted-foreground sm:inline">
              {node.description}
            </span>
          )}
          {/* shrink-0 so the actions menu is never the thing that gives way
              when the row runs out of width — everything to its left either
              truncates or hides at sm, and this dropdown is the only path to
              add/edit/delete a department. */}
          <div className="ml-auto shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button variant="ghost" size="icon" className="text-muted-foreground" />}
              >
                <EllipsisVerticalIcon />
                <span className="sr-only">Open menu</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                {canCreate && (
                  <DropdownMenuItem onClick={() => setSheetState({ mode: "create", parentId: node.id })}>
                    Add sub-department
                  </DropdownMenuItem>
                )}
                {canEdit && (
                  <DropdownMenuItem onClick={() => setSheetState({ mode: "edit", department: node })}>
                    Edit
                  </DropdownMenuItem>
                )}
                {canDelete && (
                  <DropdownMenuItem variant="destructive" onClick={() => void handleDelete(node)}>
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {hasChildren && !isCollapsed && (
          <div className={childIndentClass(depth + 1)}>
            {node.children.map((child) => renderNode(child, depth + 1))}
          </div>
        )}
      </div>
    )
  }

  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load departments: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-medium">Departments</h2>
        {canCreate && (
          <Button size="sm" onClick={() => setSheetState({ mode: "create", parentId: null })}>
            <PlusIcon data-icon="inline-start" />
            Add Department
          </Button>
        )}
      </div>

      <div
        className={`overflow-hidden rounded-lg border transition-opacity ${
          isFetching && !isPending ? "opacity-60" : ""
        }`}
      >
        {isPending ? (
          <p className="p-6 text-center text-sm text-muted-foreground">Loading…</p>
        ) : tree.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            No departments yet — add the first one to start building your org structure.
          </p>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>

      {sheetState && (
        <DepartmentFormDialog
          mode={sheetState.mode}
          department={sheetState.mode === "edit" ? sheetState.department : undefined}
          initialParentId={sheetState.mode === "create" ? sheetState.parentId : undefined}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setSheetState(null)
          }}
        />
      )}
    </div>
  )
}
