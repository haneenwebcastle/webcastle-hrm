"use client"

import * as React from "react"

import { AttendanceCalendar } from "@/components/attendance-calendar"
import { AttendanceCheckinWidget } from "@/components/attendance-checkin-widget"
import { AttendanceSummaryCards } from "@/components/attendance-summary-cards"
import { AttendanceTable } from "@/components/attendance-table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { currentYearMonth } from "@/lib/queries/attendance"

interface AttendanceSelfViewProps {
  companyId?: string
  canExport: boolean
}

/**
 * Client wrapper for the self-service Attendance page's body — pulled out of
 * app/dashboard/attendance/page.tsx (a Server Component) so this can own the
 * "which month is currently displayed" state and keep AttendanceSummaryCards
 * in sync with whichever month AttendanceCalendar is showing (via the
 * calendar's onMonthChange), instead of the summary cards always being
 * pinned to the current calendar month regardless of navigation below them.
 */
export function AttendanceSelfView({ companyId, canExport }: AttendanceSelfViewProps) {
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth())

  return (
    <>
      {/* Check-in widget is sparse (a status line, a reason select, one
          button) — giving it a full-width row of its own left most of
          the card empty. Pairing it with the summary stats in one grid
          row lets it sit at a natural width instead of stretching.
          items-start (rather than the grid default of stretch) keeps the
          check-in Card at its own natural height instead of being
          forced to match the summary grid's height on viewports where
          AttendanceSummaryCards wraps to two rows (sm/lg) — stretching
          it there just left a band of empty space below its content. */}
      <div className="grid items-start gap-4 lg:grid-cols-4">
        <AttendanceCheckinWidget initialCompanyId={companyId} />
        <div className="lg:col-span-3">
          <AttendanceSummaryCards initialCompanyId={companyId} yearMonth={yearMonth} />
        </div>
      </div>
      {/* Calendar is the default/primary view per the "see attendance as
          a calendar, not a table" ask — Table stays available as a
          secondary tab for anyone who prefers the old list. Self-view,
          so no membershipId (backend resolves the caller's own) and
          canOverride is always false — overriding your own attendance
          would be a huge red flag.

          A heading + bordered/padded section (same "content gets a
          rounded-lg border, not a Card" convention as
          leave-applications-panel.tsx's "My Applications" table and
          attendance-table.tsx's own grid) gives the calendar/table
          section a clear boundary against the near-black page
          background instead of floating loose below the stat cards. */}
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Attendance Record</h2>
        <div className="rounded-lg border p-4">
          <Tabs defaultValue="calendar">
            <TabsList>
              <TabsTrigger value="calendar">Calendar</TabsTrigger>
              <TabsTrigger value="table">Table</TabsTrigger>
            </TabsList>
            <TabsContent value="calendar" className="pt-4">
              <AttendanceCalendar
                initialCompanyId={companyId}
                canOverride={false}
                onMonthChange={setYearMonth}
              />
            </TabsContent>
            <TabsContent value="table" className="pt-4">
              <AttendanceTable initialCompanyId={companyId} canExport={canExport} />
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </>
  )
}
