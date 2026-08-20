"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { getCoreRowModel, useReactTable, type ColumnDef } from "@tanstack/react-table"

import { teamLeaveCalendarQueryOptions } from "@/lib/queries/leave-calendar"
import type { TeamLeaveCalendarEntry } from "@/lib/api"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ResponsiveDataTable } from "@/components/ui/responsive-data-table"

const MONTH_LABELS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

interface TeamLeaveCalendarProps {
  initialCompanyId?: string
  /** Whether this actor holds "leave.view" (or is Super Admin) — lets them pick a department other than their own. Without it the backend only ever resolves to the caller's own department anyway, so there's nothing useful to pick from. */
  canViewOtherDepartments: boolean
}

export function TeamLeaveCalendar({ initialCompanyId, canViewOtherDepartments }: TeamLeaveCalendarProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const now = new Date()
  const [month, setMonth] = React.useState(now.getMonth() + 1)
  const [year, setYear] = React.useState(now.getFullYear())
  // "" = the caller's own department (omit departmentId — see
  // apis's leave-application.service.ts's getTeamLeaveCalendar).
  const [departmentId, setDepartmentId] = React.useState<string>("")

  const { data: departmentOptions } = useQuery({
    ...departmentOptionsQueryOptions(companyId),
    enabled: canViewOtherDepartments,
  })

  const params = { companyId, departmentId: departmentId || undefined, month, year }
  const { data, isPending, isError, error } = useQuery(teamLeaveCalendarQueryOptions(params))
  const entries = data?.entries ?? []

  const columns = React.useMemo<ColumnDef<TeamLeaveCalendarEntry>[]>(
    () => [
      {
        id: "employee",
        header: "Employee",
        cell: ({ row }) => <span className="font-medium">{row.original.employeeName}</span>,
      },
      {
        id: "leaveType",
        header: "Leave Type",
        cell: ({ row }) => <Badge variant="outline">{row.original.leaveTypeName}</Badge>,
      },
      {
        id: "dates",
        header: "Dates",
        cell: ({ row }) => {
          const entry = row.original
          const start = entry.startDate.slice(0, 10)
          const end = entry.endDate.slice(0, 10)
          return (
            <span className="text-sm">
              {start}
              {start !== end ? ` → ${end}` : ""}
              {entry.dayPortion === "half" ? " (half day)" : ""}
            </span>
          )
        },
      },
      {
        id: "days",
        header: "Days",
        cell: ({ row }) => row.original.totalDays,
      },
    ],
    []
  )

  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data: entries,
    columns,
    // No stable id on an approved-leave entry (it's a derived calendar row, not
    // a document) — same composite key the old .map() used for React's `key`.
    getRowId: (entry, index) => `${entry.membershipId}-${entry.startDate}-${index}`,
    getCoreRowModel: getCoreRowModel(),
  })

  const goToMonth = (delta: number) => {
    let nextMonth = month + delta
    let nextYear = year
    if (nextMonth < 1) {
      nextMonth = 12
      nextYear -= 1
    } else if (nextMonth > 12) {
      nextMonth = 1
      nextYear += 1
    }
    setMonth(nextMonth)
    setYear(nextYear)
  }

  return (
    <div className="flex flex-col gap-4">
      {data && (
        <p className="text-sm font-medium">
          Viewing: <span className="text-muted-foreground">{data.departmentName}</span>
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => goToMonth(-1)} aria-label="Previous month">
            <ChevronLeftIcon />
          </Button>
          <span className="min-w-40 text-center text-sm font-medium">
            {MONTH_LABELS[month - 1]} {year}
          </span>
          <Button variant="outline" size="icon" onClick={() => goToMonth(1)} aria-label="Next month">
            <ChevronRightIcon />
          </Button>
        </div>
        {canViewOtherDepartments && (
          <Select
            value={departmentId || "own"}
            // `!value` guards Base UI's `string | null` (null on a cleared
            // selection), which falls back to "" — the same empty value that
            // means "my own department" here.
            onValueChange={(value) => setDepartmentId(!value || value === "own" ? "" : value)}
            items={[{ label: "My department", value: "own" }, ...(departmentOptions ?? []).map((d) => ({ label: d.name, value: d.id }))]}
          >
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="own">My department</SelectItem>
              {(departmentOptions ?? []).map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {isError ? (
        <p className="text-sm text-destructive">
          Failed to load the leave calendar: {error instanceof Error ? error.message : "Unknown error"}
        </p>
      ) : (
        <ResponsiveDataTable
          table={table}
          columns={columns}
          isPending={isPending}
          emptyMessage={`No one in ${data?.departmentName ?? "this department"} is on approved leave this month.`}
          mobileCard={{
            // Who's out is the reason to open this at all; leave type is the
            // next thing you scan for, so it earns the subtitle slot rather
            // than sitting in meta.
            title: "employee",
            subtitle: "leaveType",
            // meta defaults to dates + days.
          }}
        />
      )}
    </div>
  )
}
