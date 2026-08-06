"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type {
  CompanyMembershipWithEmployee,
  EmploymentType,
  Gender,
  MaritalStatus,
  UpdateEmployeeInput,
  UpdateMembershipProfileInput,
  WorkArrangement,
} from "@/lib/api"
import {
  revealEmployeeBankDetailsAction,
  updateEmployeeAction,
  updateMembershipProfileAction,
} from "@/app/dashboard/employees/actions"
import { membershipKeys } from "@/lib/queries/company-memberships"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

// Date inputs (dateOfBirth/contractEndDate) round-trip as plain
// "YYYY-MM-DD" strings — the backend's zod schemas coerce them to Date on
// write and CompanyMembershipWithEmployee/Employee serialize them back as
// ISO strings on read, so this component only ever needs the date portion
// for an <input type="date">.
function toDateInputValue(iso: string | null): string {
  if (!iso) return ""
  return iso.slice(0, 10)
}

// Mirrors the backend's zod rules exactly (employee.schema.ts's local
// `phone` / `zipCode`, company-membership.schema.ts's local `phone`) — kept
// duplicated rather than shared across the client/server boundary, same as
// those two backend files duplicate it between themselves (no shared
// schema-primitives module yet, task #53). Validating here too means a typo
// like a phone number pasted with a stray sentence attached gets caught
// immediately instead of round-tripping to the server for a 400.
const PHONE_REGEX = /^\+?\d{7,15}$/
const ZIP_REGEX = /^[A-Za-z0-9\- ]{3,12}$/
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Mirrors employee.schema.ts's local `bankAccountNumber` / `bankCode`.
const BANK_ACCOUNT_REGEX = /^[A-Za-z0-9]{6,34}$/
const BANK_CODE_REGEX = /^[A-Za-z0-9]{4,11}$/

const GENDER_OPTIONS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
]

const MARITAL_STATUS_OPTIONS: { value: MaritalStatus; label: string }[] = [
  { value: "single", label: "Single" },
  { value: "married", label: "Married" },
  { value: "divorced", label: "Divorced" },
  { value: "widowed", label: "Widowed" },
]

const WORK_TYPE_OPTIONS: { value: WorkArrangement; label: string }[] = [
  { value: "onsite", label: "Onsite" },
  { value: "remote", label: "Remote" },
  { value: "hybrid", label: "Hybrid" },
]

const EMPLOYMENT_TYPE_OPTIONS: { value: EmploymentType; label: string }[] = [
  { value: "full_time", label: "Full-time" },
  { value: "part_time", label: "Part-time" },
  { value: "contract", label: "Contract" },
  { value: "intern", label: "Intern" },
]

/**
 * The SRS personal/contact/employment fields added in task #98 — split
 * across two backend writes on save (Employee identity vs. this
 * CompanyMembership) but presented as one form with two tabs, since from an
 * admin's point of view it's just "this person's profile". Deliberately
 * excludes bank/salary/statutory fields (Basic Salary, Bank Name/Branch/
 * Account Number, Bank Code #1/#2, Bank Country/State/City) — those need
 * field-level encryption-at-rest that doesn't exist yet, per the user's
 * explicit "defer" decision when scoping this task.
 */
export function EmployeeProfileSheet({
  membership,
  companyId,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  companyId?: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [tab, setTab] = React.useState<"personal" | "employment">("personal")

  const [gender, setGender] = React.useState<Gender | "">(
    membership.employeeGender ?? ""
  )
  const [dateOfBirth, setDateOfBirth] = React.useState(
    toDateInputValue(membership.employeeDateOfBirth)
  )
  const [maritalStatus, setMaritalStatus] = React.useState<MaritalStatus | "">(
    membership.employeeMaritalStatus ?? ""
  )
  const [numberOfChildren, setNumberOfChildren] = React.useState(
    membership.employeeNumberOfChildren?.toString() ?? ""
  )
  const [experienceYears, setExperienceYears] = React.useState(
    membership.employeeExperienceYears?.toString() ?? ""
  )
  const [phone, setPhone] = React.useState(membership.employeePhone ?? "")
  const [country, setCountry] = React.useState(membership.employeeCountry ?? "")
  const [state, setState] = React.useState(membership.employeeState ?? "")
  const [city, setCity] = React.useState(membership.employeeCity ?? "")
  const [address, setAddress] = React.useState(membership.employeeAddress ?? "")
  const [zipCode, setZipCode] = React.useState(membership.employeeZipCode ?? "")
  const [emergencyContactName, setEmergencyContactName] = React.useState(
    membership.employeeEmergencyContactName ?? ""
  )
  const [emergencyContactPhone, setEmergencyContactPhone] = React.useState(
    membership.employeeEmergencyContactPhone ?? ""
  )
  const [emergencyContactRelation, setEmergencyContactRelation] =
    React.useState(membership.employeeEmergencyContactRelation ?? "")

  const [bankName, setBankName] = React.useState(
    membership.employeeBankName ?? ""
  )
  const [bankBranch, setBankBranch] = React.useState(
    membership.employeeBankBranch ?? ""
  )
  const [bankCountry, setBankCountry] = React.useState(
    membership.employeeBankCountry ?? ""
  )
  const [bankState, setBankState] = React.useState(
    membership.employeeBankState ?? ""
  )
  const [bankCity, setBankCity] = React.useState(
    membership.employeeBankCity ?? ""
  )
  // These three never prefill from the membership — the API never returns
  // the decrypted value on any normal read (see lib/api.ts's
  // EmployeeBankFields), only the masked Last4 shown via `revealed` below.
  // Left blank here means "leave the stored value unchanged" on save, same
  // convention as every other optional field in this form.
  const [bankAccountNumber, setBankAccountNumber] = React.useState("")
  const [bankCode1, setBankCode1] = React.useState("")
  const [bankCode2, setBankCode2] = React.useState("")
  const [revealed, setRevealed] = React.useState<{
    bankAccountNumber: string | null
    bankCode1: string | null
    bankCode2: string | null
  } | null>(null)

  const [workEmail, setWorkEmail] = React.useState(membership.workEmail ?? "")
  const [workPhone, setWorkPhone] = React.useState(membership.workPhone ?? "")
  const [shift, setShift] = React.useState(membership.shift ?? "")
  const [workType, setWorkType] = React.useState<WorkArrangement | "">(
    membership.workType ?? ""
  )
  const [employmentType, setEmploymentType] = React.useState<
    EmploymentType | ""
  >(membership.employmentType ?? "")
  const [location, setLocation] = React.useState(membership.location ?? "")
  const [contractEndDate, setContractEndDate] = React.useState(
    toDateInputValue(membership.contractEndDate)
  )
  // Drives FR-9.2's work-anniversary email — see
  // apis/src/jobs/automated-communications.ts. Never defaulted server-side
  // (company-membership.mongoose.ts's `joiningDate` has no schema default),
  // so every membership is genuinely unset until entered here; the
  // anniversary job silently skips anyone without one rather than erroring.
  const [joiningDate, setJoiningDate] = React.useState(
    toDateInputValue(membership.joiningDate)
  )

  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const updateEmployeeMutation = useMutation({
    mutationFn: (data: UpdateEmployeeInput) =>
      updateEmployeeAction(membership.employeeId, data),
  })
  const updateMembershipMutation = useMutation({
    mutationFn: (data: UpdateMembershipProfileInput) =>
      updateMembershipProfileAction(membership.id, data, companyId),
  })
  const revealMutation = useMutation({
    mutationFn: () =>
      revealEmployeeBankDetailsAction(membership.employeeId, companyId),
  })
  const isSubmitting =
    updateEmployeeMutation.isPending || updateMembershipMutation.isPending

  const handleReveal = async () => {
    const result = await revealMutation.mutateAsync()
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    setRevealed(result.details)
  }

  // Mirrors the backend zod rules (see employee.schema.ts / company-
  // membership.schema.ts) so a bad value is caught immediately instead of
  // round-tripping to the server for a 400 — this is what stops something
  // like a phone number field holding a pasted paragraph, which is the bug
  // that prompted adding validation here at all.
  const validate = (): {
    tab: "personal" | "employment"
    message: string
  } | null => {
    if (phone && !PHONE_REGEX.test(phone)) {
      return {
        tab: "personal",
        message: "Phone: enter 7-15 digits, optional leading +",
      }
    }
    if (emergencyContactPhone && !PHONE_REGEX.test(emergencyContactPhone)) {
      return {
        tab: "personal",
        message:
          "Emergency contact phone: enter 7-15 digits, optional leading +",
      }
    }
    if (zipCode && !ZIP_REGEX.test(zipCode)) {
      return {
        tab: "personal",
        message: "Zip code: 3-12 letters, numbers, spaces, or hyphens",
      }
    }
    if (
      numberOfChildren !== "" &&
      (Number(numberOfChildren) < 0 || Number(numberOfChildren) > 20)
    ) {
      return {
        tab: "personal",
        message: "Number of children: enter a value between 0 and 20",
      }
    }
    if (
      experienceYears !== "" &&
      (Number(experienceYears) < 0 || Number(experienceYears) > 60)
    ) {
      return {
        tab: "personal",
        message: "Experience: enter a value between 0 and 60 years",
      }
    }
    if (bankAccountNumber && !BANK_ACCOUNT_REGEX.test(bankAccountNumber)) {
      return { tab: "personal", message: "Account number: 6-34 letters/digits" }
    }
    if (bankCode1 && !BANK_CODE_REGEX.test(bankCode1)) {
      return { tab: "personal", message: "Bank Code 1: 4-11 letters/digits" }
    }
    if (bankCode2 && !BANK_CODE_REGEX.test(bankCode2)) {
      return { tab: "personal", message: "Bank Code 2: 4-11 letters/digits" }
    }
    if (workEmail && !EMAIL_REGEX.test(workEmail)) {
      return {
        tab: "employment",
        message: "Work email: enter a valid email address",
      }
    }
    if (workPhone && !PHONE_REGEX.test(workPhone)) {
      return {
        tab: "employment",
        message: "Work phone: enter 7-15 digits, optional leading +",
      }
    }
    return null
  }

  const handleSubmit = async () => {
    const invalid = validate()
    if (invalid) {
      setTab(invalid.tab)
      setFieldError(invalid.message)
      return
    }
    setFieldError(null)

    // Empty-string inputs mean "leave unset" here (there's no "clear back to
    // null" affordance in this form — these are additive profile fields, not
    // required-then-cleared ones) so they're simply omitted from the patch
    // rather than sent as "".
    const personalData: UpdateEmployeeInput = {
      ...(gender && { gender }),
      ...(dateOfBirth && { dateOfBirth }),
      ...(maritalStatus && { maritalStatus }),
      ...(numberOfChildren !== "" && {
        numberOfChildren: Number(numberOfChildren),
      }),
      ...(experienceYears !== "" && {
        experienceYears: Number(experienceYears),
      }),
      ...(phone && { phone }),
      ...(country && { country }),
      ...(state && { state }),
      ...(city && { city }),
      ...(address && { address }),
      ...(zipCode && { zipCode }),
      ...(emergencyContactName && { emergencyContactName }),
      ...(emergencyContactPhone && { emergencyContactPhone }),
      ...(emergencyContactRelation && { emergencyContactRelation }),
      ...(bankName && { bankName }),
      ...(bankBranch && { bankBranch }),
      ...(bankCountry && { bankCountry }),
      ...(bankState && { bankState }),
      ...(bankCity && { bankCity }),
      ...(bankAccountNumber && { bankAccountNumber }),
      ...(bankCode1 && { bankCode1 }),
      ...(bankCode2 && { bankCode2 }),
    }
    const employmentData: UpdateMembershipProfileInput = {
      ...(joiningDate && { joiningDate }),
      ...(workEmail && { workEmail }),
      ...(workPhone && { workPhone }),
      ...(shift && { shift }),
      ...(workType && { workType }),
      ...(employmentType && { employmentType }),
      ...(location && { location }),
      ...(contractEndDate && { contractEndDate }),
    }

    const [personalResult, employmentResult] = await Promise.all([
      updateEmployeeMutation.mutateAsync(personalData),
      updateMembershipMutation.mutateAsync(employmentData),
    ])

    if ("error" in personalResult) {
      toast.error(personalResult.error)
      return
    }
    if ("error" in employmentResult) {
      toast.error(employmentResult.error)
      return
    }

    toast.success(`Updated ${membership.employeeName}'s profile`)
    await queryClient.invalidateQueries({ queryKey: membershipKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Profile — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            Personal/contact details apply everywhere this person works;
            employment details are specific to this company.
          </DialogDescription>
        </DialogHeader>
        <div className="border-b px-6 pb-2">
          <Tabs
            value={tab}
            onValueChange={(v) => setTab(v as "personal" | "employment")}
          >
            <TabsList variant="line" className="w-full">
              <TabsTrigger value="personal" className="flex-1">
                Personal &amp; contact
              </TabsTrigger>
              <TabsTrigger value="employment" className="flex-1">
                Employment
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="flex flex-1 scrollbar-thin flex-col gap-4 overflow-y-auto px-6 pt-4 pb-6">
          {tab === "personal" && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-3">
                  <Label>Gender</Label>
                  <Select
                    value={gender || "unset"}
                    onValueChange={(value) =>
                      setGender(value === "unset" ? "" : (value as Gender))
                    }
                    items={[
                      { label: "Not set", value: "unset" },
                      ...GENDER_OPTIONS.map((o) => ({
                        label: o.label,
                        value: o.value,
                      })),
                    ]}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unset">Not set</SelectItem>
                      {GENDER_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-dob">Date of birth</Label>
                  <Input
                    id="profile-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-3">
                  <Label>Marital status</Label>
                  <Select
                    value={maritalStatus || "unset"}
                    onValueChange={(value) =>
                      setMaritalStatus(
                        value === "unset" ? "" : (value as MaritalStatus)
                      )
                    }
                    items={[
                      { label: "Not set", value: "unset" },
                      ...MARITAL_STATUS_OPTIONS.map((o) => ({
                        label: o.label,
                        value: o.value,
                      })),
                    ]}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unset">Not set</SelectItem>
                      {MARITAL_STATUS_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-children">Number of children</Label>
                  <Input
                    id="profile-children"
                    type="number"
                    min={0}
                    max={20}
                    value={numberOfChildren}
                    onChange={(e) => setNumberOfChildren(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-experience">Experience (years)</Label>
                  <Input
                    id="profile-experience"
                    type="number"
                    min={0}
                    max={60}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-phone">Phone</Label>
                  <Input
                    id="profile-phone"
                    type="tel"
                    maxLength={16}
                    placeholder="e.g. +919876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <Label htmlFor="profile-address">Address</Label>
                <Input
                  id="profile-address"
                  maxLength={500}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-city">City</Label>
                  <Input
                    id="profile-city"
                    maxLength={100}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-state">State</Label>
                  <Input
                    id="profile-state"
                    maxLength={100}
                    value={state}
                    onChange={(e) => setState(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-zip">Zip code</Label>
                  <Input
                    id="profile-zip"
                    maxLength={12}
                    value={zipCode}
                    onChange={(e) => setZipCode(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <Label htmlFor="profile-country">Country</Label>
                <Input
                  id="profile-country"
                  maxLength={100}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-ec-name">
                    Emergency contact name
                  </Label>
                  <Input
                    id="profile-ec-name"
                    maxLength={150}
                    value={emergencyContactName}
                    onChange={(e) => setEmergencyContactName(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-ec-phone">
                    Emergency contact phone
                  </Label>
                  <Input
                    id="profile-ec-phone"
                    type="tel"
                    maxLength={16}
                    placeholder="e.g. +919876543210"
                    value={emergencyContactPhone}
                    onChange={(e) => setEmergencyContactPhone(e.target.value)}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-3">
                <Label htmlFor="profile-ec-relation">
                  Emergency contact relation
                </Label>
                <Input
                  id="profile-ec-relation"
                  maxLength={100}
                  value={emergencyContactRelation}
                  onChange={(e) => setEmergencyContactRelation(e.target.value)}
                />
              </div>

              <div className="mt-2 flex flex-col gap-3 rounded-lg border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium">Bank details</span>
                  {!revealed && (
                    <button
                      type="button"
                      className="text-xs text-muted-foreground underline-offset-2 hover:underline disabled:opacity-50"
                      onClick={() => void handleReveal()}
                      disabled={revealMutation.isPending}
                    >
                      {revealMutation.isPending
                        ? "Revealing…"
                        : "Reveal account/bank codes"}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-bank-name">Bank name</Label>
                    <Input
                      id="profile-bank-name"
                      maxLength={150}
                      value={bankName}
                      onChange={(e) => setBankName(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-bank-branch">Branch</Label>
                    <Input
                      id="profile-bank-branch"
                      maxLength={150}
                      value={bankBranch}
                      onChange={(e) => setBankBranch(e.target.value)}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-bank-country">Bank country</Label>
                    <Input
                      id="profile-bank-country"
                      maxLength={100}
                      value={bankCountry}
                      onChange={(e) => setBankCountry(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-bank-state">Bank state</Label>
                    <Input
                      id="profile-bank-state"
                      maxLength={100}
                      value={bankState}
                      onChange={(e) => setBankState(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-bank-city">Bank city</Label>
                    <Input
                      id="profile-bank-city"
                      maxLength={100}
                      value={bankCity}
                      onChange={(e) => setBankCity(e.target.value)}
                    />
                  </div>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="profile-bank-account">Account number</Label>
                  <Input
                    id="profile-bank-account"
                    maxLength={34}
                    placeholder={
                      revealed?.bankAccountNumber ??
                      (membership.employeeBankAccountNumberLast4
                        ? `•••• ${membership.employeeBankAccountNumberLast4} — enter to replace`
                        : "Not set — enter to add")
                    }
                    value={bankAccountNumber}
                    onChange={(e) => setBankAccountNumber(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-bank-code1">Bank code 1</Label>
                    <Input
                      id="profile-bank-code1"
                      maxLength={11}
                      placeholder={
                        revealed?.bankCode1 ??
                        (membership.employeeBankCode1Last4
                          ? `•••• ${membership.employeeBankCode1Last4} — enter to replace`
                          : "Not set — enter to add")
                      }
                      value={bankCode1}
                      onChange={(e) => setBankCode1(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="profile-bank-code2">Bank code 2</Label>
                    <Input
                      id="profile-bank-code2"
                      maxLength={11}
                      placeholder={
                        revealed?.bankCode2 ??
                        (membership.employeeBankCode2Last4
                          ? `•••• ${membership.employeeBankCode2Last4} — enter to replace`
                          : "Not set — enter to add")
                      }
                      value={bankCode2}
                      onChange={(e) => setBankCode2(e.target.value)}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Account number and bank codes are encrypted at rest and never
                  shown by default — revealing them is logged. Leave a field
                  blank to keep its current value.
                </p>
              </div>
            </>
          )}
          {tab === "employment" && (
            <>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-joining-date">Joining date</Label>
                  <Input
                    id="profile-joining-date"
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-work-email">Work email</Label>
                  <Input
                    id="profile-work-email"
                    type="email"
                    maxLength={254}
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-work-phone">Work phone</Label>
                  <Input
                    id="profile-work-phone"
                    type="tel"
                    maxLength={16}
                    placeholder="e.g. +919876543210"
                    value={workPhone}
                    onChange={(e) => setWorkPhone(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-shift">Shift</Label>
                  <Input
                    id="profile-shift"
                    maxLength={100}
                    value={shift}
                    onChange={(e) => setShift(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <Label>Work type</Label>
                  <Select
                    value={workType || "unset"}
                    onValueChange={(value) =>
                      setWorkType(value === "unset" ? "" : (value as WorkArrangement))
                    }
                    items={[
                      { label: "Not set", value: "unset" },
                      ...WORK_TYPE_OPTIONS.map((o) => ({
                        label: o.label,
                        value: o.value,
                      })),
                    ]}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unset">Not set</SelectItem>
                      {WORK_TYPE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-3">
                  <Label>Employment type</Label>
                  <Select
                    value={employmentType || "unset"}
                    onValueChange={(value) =>
                      setEmploymentType(
                        value === "unset" ? "" : (value as EmploymentType)
                      )
                    }
                    items={[
                      { label: "Not set", value: "unset" },
                      ...EMPLOYMENT_TYPE_OPTIONS.map((o) => ({
                        label: o.label,
                        value: o.value,
                      })),
                    ]}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unset">Not set</SelectItem>
                      {EMPLOYMENT_TYPE_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-location">Location</Label>
                  <Input
                    id="profile-location"
                    maxLength={200}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>
              </div>
              {employmentType === "contract" && (
                <div className="flex flex-col gap-3">
                  <Label htmlFor="profile-contract-end">
                    Contract end date
                  </Label>
                  <Input
                    id="profile-contract-end"
                    type="date"
                    value={contractEndDate}
                    onChange={(e) => setContractEndDate(e.target.value)}
                  />
                </div>
              )}
            </>
          )}
          {fieldError && (
            <p className="text-sm text-destructive">{fieldError}</p>
          )}
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button onClick={() => void handleSubmit()} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
