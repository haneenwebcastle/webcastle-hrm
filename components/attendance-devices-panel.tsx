"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"

import {
  attendanceDevicesQueryOptions,
  unmappedEnrollmentsQueryOptions,
} from "@/lib/queries/attendance-devices"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { AttendanceDevicesTable } from "@/components/attendance-devices-table"
import { DeviceEnrollmentsTable } from "@/components/device-enrollments-table"
import { DeviceSyncRunsTable } from "@/components/device-sync-runs-table"
import { UnmappedPunchesPanel } from "@/components/unmapped-punches-panel"

/**
 * Shell for the three device screens. Owns the device list query so all three
 * tabs share one fetch — the review queue and sync history both need device
 * names to label rows, and re-fetching the same list per tab would be three
 * round trips for one answer.
 */
export function AttendanceDevicesPanel({
  initialCompanyId,
  canCreate,
  canEdit,
  canDelete,
  canImport,
}: {
  initialCompanyId?: string
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  canImport: boolean
}) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const { data: devices = [] } = useQuery(attendanceDevicesQueryOptions(companyId))
  const { data: unmapped = [] } = useQuery(unmappedEnrollmentsQueryOptions(companyId))

  // Total punches awaiting a decision, not the number of distinct ids — "48
  // punches waiting" conveys the actual backlog, where "3 ids" undersells it.
  const pendingPunches = React.useMemo(
    () => unmapped.reduce((sum, entry) => sum + entry.count, 0),
    [unmapped]
  )

  return (
    <Tabs defaultValue="devices" className="w-full">
      <TabsList variant="line">
        <TabsTrigger value="devices">Devices</TabsTrigger>
        <TabsTrigger value="review">
          Review queue
          {pendingPunches > 0 && (
            <Badge variant="destructive" className="ml-2">
              {pendingPunches}
            </Badge>
          )}
        </TabsTrigger>
        <TabsTrigger value="mapped">Mapped IDs</TabsTrigger>
        <TabsTrigger value="history">Import history</TabsTrigger>
      </TabsList>

      <TabsContent value="devices" className="pt-4">
        <AttendanceDevicesTable
          initialCompanyId={initialCompanyId}
          canCreate={canCreate}
          canEdit={canEdit}
          canDelete={canDelete}
          canImport={canImport}
        />
      </TabsContent>

      <TabsContent value="review" className="pt-4">
        <UnmappedPunchesPanel
          initialCompanyId={initialCompanyId}
          devices={devices}
          canEdit={canEdit}
        />
      </TabsContent>

      {/* Sits next to the review queue on purpose: the queue answers "what
          still needs mapping" and this answers "what IS mapped". Without the
          second half, a bulk mapping operation left no trace an operator could
          check or correct. */}
      <TabsContent value="mapped" className="pt-4">
        <DeviceEnrollmentsTable initialCompanyId={initialCompanyId} canEdit={canEdit} />
      </TabsContent>

      <TabsContent value="history" className="pt-4">
        <DeviceSyncRunsTable initialCompanyId={initialCompanyId} devices={devices} />
      </TabsContent>
    </Tabs>
  )
}
