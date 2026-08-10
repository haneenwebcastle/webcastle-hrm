"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import { leaveBalanceSummaryQueryOptions, leaveUsageSummaryQueryOptions } from "@/lib/queries/leave-reports"
import { departmentOptionsQueryOptions } from "@/lib/queries/departments"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

interface LeaveReportsViewProps {
  initialCompanyId?: string
}

const currentYear = new Date().getFullYear()

export function LeaveReportsView({ initialCompanyId }: LeaveReportsViewProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const [departmentId, setDepartmentId] = React.useState<string>("")
  const [leaveYear, setLeaveYear] = React.useState(currentYear)
  const [fromDate, setFromDate] = React.useState("")
  const [toDate, setToDate] = React.useState("")

  const { data: departmentOptions } = useQuery(departmentOptionsQueryOptions(companyId))

  const balanceParams = { companyId, departmentId: departmentId || undefined, leaveYear }
  const {
    data: balanceRows,
    isPending: balancePending,
    isError: balanceIsError,
    error: balanceError,
  } = useQuery(leaveBalanceSummaryQueryOptions(balanceParams))

  const usageParams = {
    companyId,
    departmentId: departmentId || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
  }
  const {
    data: usageRows,
    isPending: usagePending,
    isError: usageIsError,
    error: usageError,
  } = useQuery(leaveUsageSummaryQueryOptions(usageParams))

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-2">
          <Label>Department</Label>
          <Select
            value={departmentId || "all"}
            onValueChange={(value) => setDepartmentId(value === "all" ? "" : value)}
            items={[{ label: "Whole company", value: "all" }, ...(departmentOptions ?? []).map((d) => ({ label: d.name, value: d.id }))]}
          >
            <SelectTrigger className="w-56">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Whole company</SelectItem>
              {(departmentOptions ?? []).map((d) => (
                <SelectItem key={d.id} value={d.id}>
                  {d.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="leave-report-year">Balance year</Label>
          <Input
            id="leave-report-year"
            type="number"
            className="w-28"
            value={leaveYear}
            onChange={(e) => setLeaveYear(Number(e.target.value) || currentYear)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="leave-report-from">Usage from</Label>
          <Input
            id="leave-report-from"
            type="date"
            className="w-44"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="leave-report-to">Usage to</Label>
          <Input
            id="leave-report-to"
            type="date"
            className="w-44"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">Leave balance summary ({leaveYear})</h3>
        {balanceIsError ? (
          <p className="text-sm text-destructive">
            Failed to load balance summary: {balanceError instanceof Error ? balanceError.message : "Unknown error"}
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader className="bg-muted">
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Leave Type</TableHead>
                  <TableHead>Balance</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {balancePending ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-20 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : balanceRows && balanceRows.length > 0 ? (
                  balanceRows.map((row) => (
                    <TableRow key={`${row.membershipId}-${row.leaveTypeId}`}>
                      <TableCell className="font-medium">{row.employeeName}</TableCell>
                      <TableCell>{row.leaveTypeName}</TableCell>
                      <TableCell>{row.balance}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={3} className="h-20 text-center">
                      No balance data for this scope/year.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold">Leave usage by type</h3>
        {usageIsError ? (
          <p className="text-sm text-destructive">
            Failed to load usage summary: {usageError instanceof Error ? usageError.message : "Unknown error"}
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table>
              <TableHeader className="bg-muted">
                <TableRow>
                  <TableHead>Leave Type</TableHead>
                  <TableHead>Applied</TableHead>
                  <TableHead>Approved</TableHead>
                  <TableHead>Rejected</TableHead>
                  <TableHead>Cancelled</TableHead>
                  <TableHead>Pending</TableHead>
                  <TableHead>Approved Days</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {usagePending ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-20 text-center text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : usageRows && usageRows.length > 0 ? (
                  usageRows.map((row) => (
                    <TableRow key={row.leaveTypeId}>
                      <TableCell className="font-medium">{row.leaveTypeName}</TableCell>
                      <TableCell>{row.appliedCount}</TableCell>
                      <TableCell>{row.approvedCount}</TableCell>
                      <TableCell>{row.rejectedCount}</TableCell>
                      <TableCell>{row.cancelledCount}</TableCell>
                      <TableCell>{row.pendingCount}</TableCell>
                      <TableCell>{row.approvedDays}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={7} className="h-20 text-center">
                      No applications for this scope/period.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  )
}
