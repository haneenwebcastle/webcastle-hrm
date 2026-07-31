"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronRightIcon, UserIcon } from "lucide-react"

import type { OrgChartNode } from "@/lib/api"
import { orgChartQueryOptions } from "@/lib/queries/company-memberships"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

interface OrgChartTreeProps {
  initialCompanyId?: string
}

// Read-only visualization of the reporting hierarchy (FR-2.4) — nested by
// reportingManagerId instead of departmentId. Mirrors departments-tree.tsx's
// indentation/expand-collapse UX, but with no create/edit/delete actions:
// managers are assigned from the employee org sheet, not from here.
export function OrgChartTree({ initialCompanyId }: OrgChartTreeProps) {
  const hasHydrated = useCompanyContextStore((state) => state.hasHydrated)
  const storeCompanyId = useCompanyContextStore((state) => state.selectedCompanyId)
  const companyId = hasHydrated ? (storeCompanyId ?? undefined) : initialCompanyId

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
        <div
          className="flex items-center gap-2 rounded-lg border-b px-3 py-2.5 last:border-b-0 hover:bg-muted/50"
          style={{ paddingLeft: `${depth * 24 + 12}px` }}
        >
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
          <span className="font-medium">{node.employeeName}</span>
          {node.roleName && (
            <Badge variant="secondary" className="text-xs">
              {node.roleName}
            </Badge>
          )}
          {(node.departmentName || node.jobPositionName) && (
            <span className="hidden truncate text-sm text-muted-foreground sm:inline">
              {[node.jobPositionName, node.departmentName].filter(Boolean).join(" · ")}
            </span>
          )}
          {node.lifecycleStatus !== "active" && (
            <Badge variant="outline" className="text-muted-foreground">
              {node.lifecycleStatus}
            </Badge>
          )}
        </div>
        {hasChildren && !isCollapsed && node.children.map((child) => renderNode(child, depth + 1))}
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
