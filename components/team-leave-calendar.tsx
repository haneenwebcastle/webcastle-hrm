"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"

import { teamLeaveCalendarQueryOptions } from "@/lib/queries/leave-calendar"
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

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
            onValueChange={(value) => setDepartmentId(value === "own" ? "" : value)}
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
        <div className="overflow-hidden rounded-lg border">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow>
                <TableHead>Employee</TableHead>
                <TableHead>Leave Type</TableHead>
                <TableHead>Dates</TableHead>
                <TableHead>Days</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isPending ? (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center text-muted-foreground">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : entries.length ? (
                entries.map((entry, index) => (
                  <TableRow key={`${entry.membershipId}-${entry.startDate}-${index}`}>
                    <TableCell className="font-medium">{entry.employeeName}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{entry.leaveTypeName}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">
                      {entry.startDate.slice(0, 10)}
                      {entry.startDate.slice(0, 10) !== entry.endDate.slice(0, 10)
                        ? ` → ${entry.endDate.slice(0, 10)}`
                        : ""}
                      {entry.dayPortion === "half" ? " (half day)" : ""}
                    </TableCell>
                    <TableCell>{entry.totalDays}</TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center">
                    No one in {data?.departmentName ?? "this department"} is on approved leave this month.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
