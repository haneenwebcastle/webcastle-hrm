"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronRightIcon, UserIcon } from "lucide-react"

import type { OrgChartNode } from "@/lib/api"
import { orgChartQueryOptions } from "@/lib/queries/company-memberships"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

interface OrgChartTreeProps {
  initialCompanyId?: string
}

/**
 * Per-level indentation for the wrapper around a node's children, replacing
 * the old per-row `paddingLeft: depth * 24 + 12`. Same helper (and the same
 * numbers) as departments-tree.tsx.
 *
 * Nesting rather than a computed row padding is what buys the depth cue:
 * each level's wrapper draws a 1px `border-l` rail down the whole subtree, so
 * depth stays countable at a cost of 1px per level instead of 24. That
 * matters because the step has to be capped on small screens — `depth * 24`
 * spends 108px of a 375px viewport on indent alone by depth 4, and both trees
 * render inside an `overflow-hidden` container, so deep nodes were clipped
 * rather than scrollable: unreachable, not merely cramped. Below `md` the
 * step is therefore 12px for the first three levels and 4px after that, which
 * keeps a depth-8 node at ~56px of indent (readable on a phone) while the
 * stack of rails still shows how deep it sits.
 *
 * From `md` up it's `ml-6` at every level — exactly the old 24px step, with
 * the row's own `px-3` supplying the `+ 12` base.
 */
function childIndentClass(childDepth: number): string {
  return childDepth <= 3 ? "ml-3 border-l md:ml-6" : "ml-1 border-l md:ml-6"
}

// Read-only visualization of the reporting hierarchy (FR-2.4) — nested by
// reportingManagerId instead of departmentId. Mirrors departments-tree.tsx's
// indentation/expand-collapse UX, but with no create/edit/delete actions:
// managers are assigned from the employee org sheet, not from here.
export function OrgChartTree({ initialCompanyId }: OrgChartTreeProps) {
  const companyId = useActiveCompanyId(initialCompanyId)

  const { data: tree = [], isPending, isFetching, isError, error } = useQuery(
    orgChartQueryOptions(companyId)
  )

  // Same "everything starts expanded" call as departments-tree.tsx — org
  // charts at this scale (dozens to low hundreds of people) are more useful
  // fully visible by default, with the user collapsing branches they don't
  // need.
  const [collapsed, setCollapsed] = React.useState<Set<string>>(new Set())

  const toggleCollapsed = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const renderNode = (node: OrgChartNode, depth: number): React.ReactNode => {
    const isCollapsed = collapsed.has(node.id)
    const hasChildren = node.children.length > 0
    const initials = node.employeeName
      .split(" ")
      .map((part) => part[0])
      .slice(0, 2)
      .join("")
      .toUpperCase()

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
          <Avatar className="size-7 shrink-0">
            <AvatarImage src={node.employeeAvatarUrl ?? undefined} alt={node.employeeName} />
            <AvatarFallback className="text-xs">{initials || <UserIcon className="size-3.5" />}</AvatarFallback>
          </Avatar>
          {/* min-w-0 alongside truncate: without it a flex item's
              min-width:auto floor keeps it at its full text width, so a long
              name pushed the badges past the container's right edge (and this
              container is overflow-hidden) instead of ellipsising. */}
          <span className="min-w-0 truncate font-medium">{node.employeeName}</span>
          {node.roleName && (
            <Badge variant="secondary" className="text-xs">
              {node.roleName}
            </Badge>
          )}
          {(node.departmentName || node.jobPositionName) && (
            <span className="hidden min-w-0 truncate text-sm text-muted-foreground sm:inline">
              {[node.jobPositionName, node.departmentName].filter(Boolean).join(" · ")}
            </span>
          )}
          {node.lifecycleStatus !== "active" && (
            <Badge variant="outline" className="text-muted-foreground">
              {node.lifecycleStatus}
            </Badge>
          )}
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
        Failed to load org chart: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading text-lg font-medium">Org Chart</h2>
        <p className="text-sm text-muted-foreground">
          Everyone nested under their reporting manager. Set a manager from an employee&apos;s
          organization details to place them here.
        </p>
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
            No employees yet — the org chart will appear once employees and reporting managers are set.
          </p>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>
    </div>
  )
}
