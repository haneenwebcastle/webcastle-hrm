"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { PlusIcon } from "lucide-react"

import { leaveBalancesQueryOptions, leaveTransactionsListQueryOptions } from "@/lib/queries/leave-ledger"
import { leaveTypeOptionsQueryOptions } from "@/lib/queries/leave-types"
import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { LeaveAdjustmentFormDialog } from "@/components/leave-adjustment-form-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import {
  Combobox,
  ComboboxClear,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxInputGroup,
  ComboboxItem,
  ComboboxLoading,
} from "@/components/ui/combobox"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

interface LeaveLedgerPanelProps {
  initialCompanyId?: string
}

const TRANSACTION_TYPE_LABELS: Record<string, string> = {
  opening_balance: "Opening balance",
  adjustment: "Manual adjustment",
  accrual: "Accrual",
  carry_forward: "Carry forward",
  leave_taken: "Leave taken",
  leave_cancelled: "Leave cancelled",
  encashment: "Encashment",
}

/**
 * Admin-only leave ledger utility: search for an employee, see their balance
 * per leave type plus recent ledger history, and post a manual adjustment
 * (opening balance / correction / accrual / carry-forward). Gated on
 * "leave.adjust" at the page level — see app/dashboard/leave-ledger/page.tsx.
 *
 * Deliberately starts with no employee selected rather than loading every
 * membership's balances up front — same server-searched-combobox rationale
 * as the reporting-manager/department-head pickers (employee-org-sheet.tsx):
 * this needs to scale to a company with hundreds/thousands of employees.
 */
export function LeaveLedgerPanel({ initialCompanyId }: LeaveLedgerPanelProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const [selectedEmployee, setSelectedEmployee] = React.useState<{ id: string; label: string } | null>(null)
  const [employeeQuery, setEmployeeQuery] = React.useState("")
  const debouncedEmployeeQuery = useDebouncedValue(employeeQuery, 300)
  const [leaveTypeFilter, setLeaveTypeFilter] = React.useState<string | null>(null)
  const [adjustOpen, setAdjustOpen] = React.useState(false)

  // Switching companies makes any already-selected employee/leave-type stale
  // — they belonged to the previous company's scope, and every query below
  // is keyed on `companyId`, so leaving them selected would either silently
  // 404 or (worse) look like "this employee just has no balance" once the
  // membershipId no longer resolves under the new company.
  const previousCompanyId = React.useRef(companyId)
  React.useEffect(() => {
    if (previousCompanyId.current !== companyId) {
      previousCompanyId.current = companyId
      setSelectedEmployee(null)
      setEmployeeQuery("")
      setLeaveTypeFilter(null)
    }
  }, [companyId])

  const currentYear = new Date().getFullYear()

  const { data: employeeSearchData, isFetching: isSearchingEmployees } = useQuery({
    ...membershipsListQueryOptions({ companyId, search: debouncedEmployeeQuery, limit: 20 }),
    enabled: debouncedEmployeeQuery.trim().length >= 2,
  })
  const employeeOptions = (employeeSearchData?.items ?? []).map((m) => ({ id: m.id, label: m.employeeName }))

  const { data: leaveTypeOptions = [] } = useQuery(leaveTypeOptionsQueryOptions(companyId))

  const { data: balances, isPending: balancesPending } = useQuery({
    ...leaveBalancesQueryOptions({ membershipId: selectedEmployee?.id, companyId }),
    enabled: !!selectedEmployee,
  })

  const { data: transactions, isPending: transactionsPending } = useQuery({
    ...leaveTransactionsListQueryOptions({
      membershipId: selectedEmployee?.id,
      leaveTypeId: leaveTypeFilter ?? undefined,
      companyId,
      page: 1,
      limit: 20,
    }),
    enabled: !!selectedEmployee,
  })

  const leaveTypeName = (id: string) => leaveTypeOptions.find((lt) => lt.id === id)?.name ?? "Leave"

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <Label>Employee</Label>
        <Combobox
          items={employeeOptions}
          filter={null}
          value={selectedEmployee}
          onValueChange={(item) => setSelectedEmployee(item)}
          onInputValueChange={(value) => setEmployeeQuery(value)}
          itemToStringLabel={(item) => item?.label ?? ""}
          isItemEqualToValue={(a, b) => a?.id === b?.id}
        >
          <ComboboxInputGroup className="max-w-md">
            <ComboboxInput placeholder="Search employees by name…" />
            <ComboboxClear />
          </ComboboxInputGroup>
          <ComboboxContent>
            {isSearchingEmployees ? (
              <ComboboxLoading />
            ) : employeeQuery.trim().length < 2 ? (
              <p className="p-3 text-center text-sm text-muted-foreground">
                Type at least 2 characters to search
              </p>
            ) : (
              <ComboboxEmpty>No matching employees found</ComboboxEmpty>
            )}
            {employeeOptions.map((item) => (
              <ComboboxItem key={item.id} value={item}>
                {item.label}
              </ComboboxItem>
            ))}
          </ComboboxContent>
        </Combobox>
      </div>

      {!selectedEmployee ? (
        <p className="text-sm text-muted-foreground">
          Search for an employee above to view their leave balances and ledger history.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">
              {selectedEmployee.label}&apos;s Balance ({currentYear})
            </h2>
            <Button size="sm" onClick={() => setAdjustOpen(true)}>
              <PlusIcon data-icon="inline-start" />
              Post Adjustment
            </Button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {balancesPending ? (
              <p className="text-sm text-muted-foreground">Loading balances…</p>
            ) : !balances || balances.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No leave balance has been set up for this employee yet — post an opening balance below.
              </p>
            ) : (
              balances.map((balance) => (
                <Card key={balance.id}>
                  <CardHeader className="pb-2">
                    <CardDescription>{leaveTypeName(balance.leaveTypeId)}</CardDescription>
                    <CardTitle className="text-2xl">{balance.balance}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">days available</CardContent>
                </Card>
              ))
            )}
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold">Ledger History</h2>
              <Select
                value={leaveTypeFilter ?? "all"}
                onValueChange={(value) => setLeaveTypeFilter(value === "all" ? null : value)}
                items={[
                  { label: "All leave types", value: "all" },
                  ...leaveTypeOptions.map((lt) => ({ label: lt.name, value: lt.id })),
                ]}
              >
                <SelectTrigger className="w-56">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All leave types</SelectItem>
                  {leaveTypeOptions.map((lt) => (
                    <SelectItem key={lt.id} value={lt.id}>
                      {lt.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="overflow-hidden rounded-lg border">
              <Table>
                <TableHeader className="bg-muted">
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Leave Type</TableHead>
                    <TableHead>Entry</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Year</TableHead>
                    <TableHead>Note</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {transactionsPending ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                        Loading…
                      </TableCell>
                    </TableRow>
                  ) : !transactions || transactions.items.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="h-24 text-center">
                        No ledger entries yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    transactions.items.map((txn) => (
                      <TableRow key={txn.id}>
                        <TableCell>{new Date(txn.createdAt).toLocaleDateString()}</TableCell>
                        <TableCell>{leaveTypeName(txn.leaveTypeId)}</TableCell>
                        <TableCell>{TRANSACTION_TYPE_LABELS[txn.transactionType] ?? txn.transactionType}</TableCell>
                        <TableCell className={txn.amount < 0 ? "text-destructive" : "text-emerald-600"}>
                          {txn.amount > 0 ? `+${txn.amount}` : txn.amount}
                        </TableCell>
                        <TableCell>{txn.leaveYear}</TableCell>
                        <TableCell className="max-w-64 truncate text-muted-foreground">
                          {txn.note ?? "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </>
      )}

      {adjustOpen && selectedEmployee && (
        <LeaveAdjustmentFormDialog
          membershipId={selectedEmployee.id}
          employeeName={selectedEmployee.label}
          leaveTypeOptions={leaveTypeOptions}
          initialLeaveTypeId={leaveTypeFilter}
          companyId={companyId}
          onOpenChange={setAdjustOpen}
        />
      )}
    </div>
  )
}
