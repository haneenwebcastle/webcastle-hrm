"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { currentYearMonth } from "@/lib/queries/attendance"

import type { CompanyMembershipWithEmployee, Role } from "@/lib/api"
import { deleteMembershipAction, setMembershipLifecycleAction } from "@/app/dashboard/employees/actions"
import { membershipKeys } from "@/lib/queries/company-memberships"
import { useConfirm } from "@/components/providers/confirm-provider"
import { AttendanceCalendar } from "@/components/attendance-calendar"
import { AttendanceSummaryCards } from "@/components/attendance-summary-cards"
import { EmployeeLeavePanel } from "@/components/employee-leave-panel"
import { EmployeeCompanySheet } from "@/components/employee-company-sheet"
import { EmployeeDirectPermissionsSheet } from "@/components/employee-direct-permissions-sheet"
import { EmployeeEffectivePermissionsSheet } from "@/components/employee-effective-permissions-sheet"
import { EmployeeFormSheet } from "@/components/employee-form-sheet"
import { EmployeeRoleSheet } from "@/components/employee-role-sheet"
import { EmployeeOrgSheet } from "@/components/employee-org-sheet"
import { EmployeeProfileSheet } from "@/components/employee-profile-sheet"
import { EmployeeDocumentsSheet } from "@/components/employee-documents-sheet"
import { EmployeeShiftSheet } from "@/components/employee-shift-sheet"
import { EmployeeSalarySheet } from "@/components/employee-salary-sheet"
import { EmployeeBankDetailsSheet } from "@/components/employee-bank-details-sheet"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface EmployeeDetailTabsProps {
  membership: CompanyMembershipWithEmployee
  roles: Role[]
  companyId?: string
  isSuperAdmin: boolean
  currentEmployeeId: string
  canEdit: boolean
  canAssign: boolean
  canManageDirect: boolean
  canDelete: boolean
  canViewDocuments: boolean
  canUploadDocuments: boolean
  canDeleteDocuments: boolean
  canManageShifts: boolean
  canViewSalary: boolean
  canManageSalary: boolean
  canViewAttendance: boolean
  canOverrideAttendance: boolean
  canAdjustLeave: boolean
}

const LIFECYCLE_OPTIONS: { value: "active" | "inactive" | "offboarded"; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "offboarded", label: "Offboarded" },
]

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm">{value ?? <span className="text-muted-foreground">—</span>}</span>
    </div>
  )
}

/**
 * The displayed-month state deliberately lives here, inside the tab panel,
 * rather than in EmployeeDetailTabs above.
 *
 * Base UI's Tabs unmounts an inactive panel's children (see ui/tabs.tsx —
 * `keepMounted` defaults to false), and AttendanceCalendar re-initialises
 * its own month to "now" every time it mounts. If the parent held this
 * state it would *survive* that unmount, so navigating the grid to a past
 * month, switching tabs, and switching back would leave the summary cards
 * pinned to the old month while the grid showed the current one — a visible
 * number flip plus an extra summary round trip once the calendar's
 * onMonthChange corrected it. Co-locating the state with the thing that
 * resets means both always start from the same month.
 */
function AttendanceTabPanel({
  membershipId,
  companyId,
  canOverride,
}: {
  membershipId: string
  companyId?: string
  canOverride: boolean
}) {
  const [yearMonth, setYearMonth] = React.useState(currentYearMonth())
  return (
    <>
      <AttendanceSummaryCards initialCompanyId={companyId} membershipId={membershipId} yearMonth={yearMonth} />
      <AttendanceCalendar
        membershipId={membershipId}
        initialCompanyId={companyId}
        canOverride={canOverride}
        onMonthChange={setYearMonth}
      />
    </>
  )
}

/**
 * Employee detail page's tabbed body — every action that used to be a
 * per-row dropdown item on the Employees list (employees-table.tsx) now
 * lives here instead, reusing the exact same sheet components unchanged
 * (they were already standalone — see each sheet's own props, none of them
 * depended on the list's local state). Only "View Details" and "Remove
 * membership" remain on the list's own dropdown; everything else (edit
 * name/profile/organization, assign role, set status, manage companies,
 * documents, shift & schedule, salary, bank details, direct/effective
 * permissions) is a tab or an action button here, plus two tabs — Attendance
 * and Leave — that had no per-employee admin view at all before this page.
 */
export function EmployeeDetailTabs({
  membership,
  roles,
  companyId,
  isSuperAdmin,
  currentEmployeeId,
  canEdit,
  canAssign,
  canManageDirect,
  canDelete,
  canViewDocuments,
  canUploadDocuments,
  canDeleteDocuments,
  canManageShifts,
  canViewSalary,
  canManageSalary,
  canViewAttendance,
  canOverrideAttendance,
  canAdjustLeave,
}: EmployeeDetailTabsProps) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const isSelf = membership.employeeId === currentEmployeeId
  const role = membership.roleId ? roles.find((r) => r.id === membership.roleId) : null

  const [editNameOpen, setEditNameOpen] = React.useState(false)
  const [roleSheetOpen, setRoleSheetOpen] = React.useState(false)
  const [orgSheetOpen, setOrgSheetOpen] = React.useState(false)
  const [profileSheetOpen, setProfileSheetOpen] = React.useState(false)
  const [documentsSheetOpen, setDocumentsSheetOpen] = React.useState(false)
  const [shiftSheetOpen, setShiftSheetOpen] = React.useState(false)
  const [salarySheetOpen, setSalarySheetOpen] = React.useState(false)
  const [bankDetailsSheetOpen, setBankDetailsSheetOpen] = React.useState(false)
  const [companySheetOpen, setCompanySheetOpen] = React.useState(false)
  const [directSheetOpen, setDirectSheetOpen] = React.useState(false)
  const [effectiveSheetOpen, setEffectiveSheetOpen] = React.useState(false)

  const lifecycleMutation = useMutation({
    mutationFn: (status: "active" | "inactive" | "offboarded") =>
      setMembershipLifecycleAction(membership.id, status, membership.companyId),
  })
  const deleteMembershipMutation = useMutation({
    mutationFn: () => deleteMembershipAction(membership.id, membership.companyId),
  })

  const handleSetLifecycle = async (status: "active" | "inactive" | "offboarded") => {
    if (status === membership.lifecycleStatus) return
    const result = await lifecycleMutation.mutateAsync(status)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`${membership.employeeName} is now ${status} at this company`)
    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
  }

  const handleRemoveMembership = async () => {
    const confirmed = await confirm({
      title: `Remove ${membership.employeeName} from this company?`,
      description:
        "This deletes only this one membership — their account and any other companies' memberships are unaffected. This can't be undone.",
      confirmLabel: "Remove",
      variant: "destructive",
    })
    if (!confirmed) return
    const result = await deleteMembershipMutation.mutateAsync()
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(`${membership.employeeName} removed from this company`)
    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    router.push("/dashboard/employees")
  }

  return (
    <div className="flex flex-col gap-4">
      <Tabs defaultValue="overview">
        <TabsList variant="line">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          {canViewAttendance && <TabsTrigger value="attendance">Attendance</TabsTrigger>}
          <TabsTrigger value="leave">Leave</TabsTrigger>
          {canManageShifts && <TabsTrigger value="shift">Shift & Schedule</TabsTrigger>}
          {canViewDocuments && <TabsTrigger value="documents">Documents</TabsTrigger>}
          {(canViewSalary || canEdit) && <TabsTrigger value="salary">Salary & Bank</TabsTrigger>}
          <TabsTrigger value="permissions">Permissions</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="flex flex-col gap-4 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            {canEdit && (
              <Button variant="outline" size="sm" onClick={() => setEditNameOpen(true)}>
                Edit Name
              </Button>
            )}
            {canEdit && (
              <Button variant="outline" size="sm" onClick={() => setProfileSheetOpen(true)}>
                Edit Profile
              </Button>
            )}
            {canEdit && (
              <Button variant="outline" size="sm" onClick={() => setOrgSheetOpen(true)}>
                Edit Organization
              </Button>
            )}
            {canAssign && (
              <Button
                variant="outline"
                size="sm"
                disabled={isSelf && role?.isSuperAdmin === true}
                onClick={() => setRoleSheetOpen(true)}
              >
                Assign Role
              </Button>
            )}
            {canAssign && isSuperAdmin && (
              <Button variant="outline" size="sm" onClick={() => setCompanySheetOpen(true)}>
                Manage Companies
              </Button>
            )}
            {canDelete && (
              <Button variant="destructive" size="sm" disabled={isSelf} onClick={() => void handleRemoveMembership()}>
                Remove Membership
              </Button>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Identity</CardTitle>
                <CardDescription>Personal details</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InfoRow label="Name" value={membership.employeeName} />
                <InfoRow label="Email" value={membership.employeeEmail} />
                <InfoRow label="Gender" value={membership.employeeGender} />
                <InfoRow
                  label="Date of birth"
                  value={membership.employeeDateOfBirth ? new Date(membership.employeeDateOfBirth).toLocaleDateString() : undefined}
                />
                <InfoRow label="Phone" value={membership.employeePhone} />
                <InfoRow label="Marital status" value={membership.employeeMaritalStatus} />
                <InfoRow
                  label="Address"
                  value={[membership.employeeAddress, membership.employeeCity, membership.employeeState, membership.employeeCountry]
                    .filter(Boolean)
                    .join(", ") || undefined}
                />
                <InfoRow label="Emergency contact" value={membership.employeeEmergencyContactName} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Organization</CardTitle>
                <CardDescription>Role, department, and reporting line</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InfoRow
                  label="Role"
                  value={
                    membership.roleName ? (
                      <span className="flex items-center gap-2">
                        {membership.roleName}
                        {membership.employeeIsSuperAdmin && <Badge>Super Admin</Badge>}
                      </span>
                    ) : membership.employeeIsSuperAdmin ? (
                      <Badge>Super Admin</Badge>
                    ) : (
                      "No role"
                    )
                  }
                />
                <InfoRow label="Employee code" value={membership.employeeCode} />
                <InfoRow label="Department" value={membership.departmentName} />
                <InfoRow label="Job position" value={membership.jobPositionName} />
                <InfoRow label="Job role" value={membership.jobRoleName} />
                <InfoRow label="Employee type" value={membership.employeeTypeName} />
                <InfoRow label="Reporting manager" value={membership.reportingManagerName} />
                <InfoRow
                  label="Joining date"
                  value={membership.joiningDate ? new Date(membership.joiningDate).toLocaleDateString() : undefined}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Employment</CardTitle>
                <CardDescription>Work arrangement</CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <InfoRow label="Work email" value={membership.workEmail} />
                <InfoRow label="Work phone" value={membership.workPhone} />
                <InfoRow label="Shift" value={membership.shift} />
                <InfoRow label="Work type" value={membership.workType} />
                <InfoRow label="Employment type" value={membership.employmentType} />
                <InfoRow label="Location" value={membership.location} />
                {membership.tags.length > 0 && (
                  <div className="col-span-2 flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">Tags</span>
                    <div className="flex flex-wrap gap-1">
                      {membership.tags.map((tag) => (
                        <Badge key={tag.id} variant="outline">
                          {tag.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Status</CardTitle>
                <CardDescription>Membership lifecycle at this company</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  <Badge
                    variant={
                      membership.lifecycleStatus === "active"
                        ? "default"
                        : membership.lifecycleStatus === "inactive"
                          ? "secondary"
                          : "destructive"
                    }
                  >
                    {membership.lifecycleStatus}
                  </Badge>
                </div>
                {canEdit && !isSelf && (
                  <>
                    <Separator />
                    <div className="flex flex-col gap-2">
                      <span className="text-xs text-muted-foreground">Change status</span>
                      <Select
                        value={membership.lifecycleStatus}
                        onValueChange={(value) => void handleSetLifecycle(value as "active" | "inactive" | "offboarded")}
                        items={LIFECYCLE_OPTIONS}
                      >
                        <SelectTrigger className="w-full sm:w-56">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LIFECYCLE_OPTIONS.map((option) => (
                            <SelectItem key={option.value} value={option.value}>
                              {option.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {canViewAttendance && (
          <TabsContent value="attendance" className="flex flex-col gap-4 pt-4">
            <AttendanceTabPanel
              membershipId={membership.id}
              companyId={companyId}
              canOverride={canOverrideAttendance}
            />
          </TabsContent>
        )}

        <TabsContent value="leave" className="pt-4">
          <EmployeeLeavePanel
            membershipId={membership.id}
            employeeName={membership.employeeName}
            companyId={companyId}
            canAdjust={canAdjustLeave}
          />
        </TabsContent>

        {canManageShifts && (
          <TabsContent value="shift" className="pt-4">
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-muted-foreground">
                Manage this employee&apos;s shift assignment, rotation, and one-off schedule exceptions.
              </p>
              <Button size="sm" onClick={() => setShiftSheetOpen(true)}>
                Manage Shift & Schedule
              </Button>
            </div>
          </TabsContent>
        )}

        {canViewDocuments && (
          <TabsContent value="documents" className="pt-4">
            <div className="flex flex-col items-start gap-3">
              <p className="text-sm text-muted-foreground">
                View, upload, or remove this employee&apos;s documents (ID proofs, certificates, contracts).
              </p>
              <Button size="sm" onClick={() => setDocumentsSheetOpen(true)}>
                Open Documents
              </Button>
            </div>
          </TabsContent>
        )}

        {(canViewSalary || canEdit) && (
          <TabsContent value="salary" className="pt-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {canViewSalary && (
                <Card>
                  <CardHeader>
                    <CardTitle>Salary Assignment</CardTitle>
                    <CardDescription>Current salary structure and anchor amount</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button size="sm" onClick={() => setSalarySheetOpen(true)}>
                      Manage Salary Assignment
                    </Button>
                  </CardContent>
                </Card>
              )}
              {canEdit && (
                <Card>
                  <CardHeader>
                    <CardTitle>Bank Details</CardTitle>
                    <CardDescription>
                      {membership.employeeBankName
                        ? `${membership.employeeBankName} •••• ${membership.employeeBankAccountNumberLast4 ?? ""}`
                        : "Not on file"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button size="sm" onClick={() => setBankDetailsSheetOpen(true)}>
                      Manage Bank Details
                    </Button>
                  </CardContent>
                </Card>
              )}
            </div>
          </TabsContent>
        )}

        <TabsContent value="permissions" className="flex flex-col gap-4 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setEffectiveSheetOpen(true)}>
              View Effective Permissions
            </Button>
            {canManageDirect && (
              <Button size="sm" onClick={() => setDirectSheetOpen(true)}>
                Direct Permissions
                {membership.directPermissionsCount > 0 && (
                  <Badge variant="outline" className="ml-1">
                    {membership.directPermissionsCount}
                  </Badge>
                )}
              </Button>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {editNameOpen && (
        <EmployeeFormSheet
          mode="edit"
          employee={{ id: membership.employeeId, name: membership.employeeName }}
          roles={roles}
          onOpenChange={setEditNameOpen}
        />
      )}
      {roleSheetOpen && (
        <EmployeeRoleSheet membership={membership} roles={roles} onOpenChange={setRoleSheetOpen} />
      )}
      {orgSheetOpen && <EmployeeOrgSheet membership={membership} companyId={companyId} onOpenChange={setOrgSheetOpen} />}
      {profileSheetOpen && (
        <EmployeeProfileSheet membership={membership} companyId={companyId} onOpenChange={setProfileSheetOpen} />
      )}
      {documentsSheetOpen && (
        <EmployeeDocumentsSheet
          membership={membership}
          companyId={companyId}
          canUpload={canUploadDocuments}
          canDelete={canDeleteDocuments}
          onOpenChange={setDocumentsSheetOpen}
        />
      )}
      {shiftSheetOpen && (
        <EmployeeShiftSheet membership={membership} companyId={companyId} onOpenChange={setShiftSheetOpen} />
      )}
      {salarySheetOpen && (
        <EmployeeSalarySheet
          membership={membership}
          companyId={companyId}
          canManage={canManageSalary}
          onOpenChange={setSalarySheetOpen}
        />
      )}
      {bankDetailsSheetOpen && (
        <EmployeeBankDetailsSheet
          membership={membership}
          companyId={companyId}
          canEdit={canEdit}
          onOpenChange={setBankDetailsSheetOpen}
        />
      )}
      {companySheetOpen && (
        <EmployeeCompanySheet
          employeeId={membership.employeeId}
          employeeName={membership.employeeName}
          onOpenChange={setCompanySheetOpen}
          onAddToCompany={() => setCompanySheetOpen(false)}
        />
      )}
      {directSheetOpen && (
        <EmployeeDirectPermissionsSheet membership={membership} onOpenChange={setDirectSheetOpen} />
      )}
      {effectiveSheetOpen && (
        <EmployeeEffectivePermissionsSheet membership={membership} roles={roles} onOpenChange={setEffectiveSheetOpen} />
      )}
    </div>
  )
}
