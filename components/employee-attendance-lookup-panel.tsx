"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import { membershipsListQueryOptions } from "@/lib/queries/company-memberships"
import { currentYearMonth } from "@/lib/queries/attendance"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { AttendanceCalendar } from "@/components/attendance-calendar"
import { AttendanceSummaryCards } from "@/components/attendance-summary-cards"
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

interface EmployeeAttendanceLookupPanelProps {
  initialCompanyId?: string
  canOverride: boolean
}

/**
 * HR's Employee Attendance Lookup — search-then-view, same "no employee
 * selected yet" starting state and server-searched-combobox rationale as
 * leave-ledger-panel.tsx (this needs to scale to a company with hundreds/
 * thousands of employees, so it doesn't load every membership up front).
 * Gated on "attendance.view_all" at the page level — see
 * app/dashboard/employee-attendance/page.tsx.
 */
export function EmployeeAttendanceLookupPanel({
  initialCompanyId,
  canOverride,
}: EmployeeAttendanceLookupPanelProps) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const [selectedEmployee, setSelectedEmployee] = React.useState<{ id: string; label: string } | null>(null)
  const [employeeQuery, setEmployeeQuery] = React.useState("")
  const debouncedEmployeeQuery = useDebouncedValue(employeeQuery, 300)
  // Kept in sync with whichever month AttendanceCalendar is currently
  // showing (see its onMonthChange) so the totals below always describe the
  // same month as the grid — the whole point of showing both together here
  // is "at-a-glance totals for whatever month HR is looking at," which
  // matters most for payroll/salary calculation.
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth())

  // Same "switching companies invalidates the selection" precedent as
  // leave-ledger-panel.tsx — a membershipId only ever resolves under the
  // company it belongs to.
  const previousCompanyId = React.useRef(companyId)
  React.useEffect(() => {
    if (previousCompanyId.current !== companyId) {
      previousCompanyId.current = companyId
      setSelectedEmployee(null)
      setEmployeeQuery("")
    }
  }, [companyId])

  const { data: employeeSearchData, isFetching: isSearchingEmployees } = useQuery({
    ...membershipsListQueryOptions({ companyId, search: debouncedEmployeeQuery, limit: 20 }),
    enabled: debouncedEmployeeQuery.trim().length >= 2,
  })
  const employeeOptions = (employeeSearchData?.items ?? []).map((m) => ({ id: m.id, label: m.employeeName }))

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
          Search for an employee above to view their attendance calendar.
        </p>
      ) : (
        <>
          <h2 className="text-lg font-semibold">{selectedEmployee.label}&apos;s Attendance</h2>
          {/* Month totals for this specific employee — the same
              present/half-day/on-leave/absent/LOP rollup as the self-view
              page, scoped to the looked-up employee via membershipId. This
              is what makes the lookup useful "in salary calculate time," not
              just a visual calendar. */}
          <AttendanceSummaryCards
            initialCompanyId={companyId}
            membershipId={selectedEmployee.id}
            yearMonth={yearMonth}
          />
          <AttendanceCalendar
            membershipId={selectedEmployee.id}
            initialCompanyId={companyId}
            canOverride={canOverride}
            requireSelection
            onMonthChange={setYearMonth}
          />
        </>
      )}
    </div>
  )
}
