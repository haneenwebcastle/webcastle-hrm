"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { AttendanceDevice, DeviceInOutStrategy, DeviceProviderKey } from "@/lib/api"
import {
  createAttendanceDeviceAction,
  updateAttendanceDeviceAction,
} from "@/app/dashboard/attendance-devices/actions"
import { attendanceDeviceKeys } from "@/lib/queries/attendance-devices"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const PROVIDERS: { value: DeviceProviderKey; label: string; hint: string }[] = [
  {
    value: "csv_generic",
    label: "File import — one row per punch",
    hint: "Upload punch exports from any vendor's software. Works with every device.",
  },
  {
    value: "essl_etimetracklite",
    label: "eSSL eTimeTrackLite — daily log export",
    hint: "For the \"Attendance Logs\" export, where each row is one employee-day and the punches sit together in a PunchRecords column.",
  },
  {
    value: "essl_adms",
    label: "eSSL / ZKTeco (device pushes)",
    hint: "The device sends punches to us directly. Needs internet access from the device.",
  },
  {
    value: "zkteco_agent",
    label: "Local agent (we pull)",
    hint: "For devices with no internet access — an agent on the local network forwards punches.",
  },
]

/**
 * A short list of the zones this product actually sees, rather than the full
 * ~400-entry IANA database in a dropdown nobody can scan. Free text would be
 * worse: a typo like "Asia/Kolkatta" is rejected server-side, but only after
 * the user has filled in the whole form.
 */
const COMMON_TIMEZONES = [
  "Asia/Kolkata",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Manila",
  "Europe/London",
  "America/New_York",
  "America/Los_Angeles",
  "UTC",
]

export function AttendanceDeviceFormDialog({
  mode,
  device,
  companyId,
  onIssued,
  onOpenChange,
}: {
  mode: "create" | "edit"
  device?: AttendanceDevice
  companyId?: string
  /** Create returns a one-time plaintext token the parent has to surface immediately. */
  onIssued: (device: AttendanceDevice, token: string) => void
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(device?.name ?? "")
  const [providerKey, setProviderKey] = React.useState<DeviceProviderKey>(
    device?.providerKey ?? "csv_generic"
  )
  const [serialNumber, setSerialNumber] = React.useState(device?.serialNumber ?? "")
  const [timezone, setTimezone] = React.useState(device?.timezone ?? "Asia/Kolkata")
  const [inOutStrategy, setInOutStrategy] = React.useState<DeviceInOutStrategy>(
    device?.inOutStrategy ?? "derive"
  )
  const [debounceSeconds, setDebounceSeconds] = React.useState(String(device?.debounceSeconds ?? 60))
  const [error, setError] = React.useState<string | null>(null)

  /**
   * Per-provider defaults, applied when the operator PICKS a provider.
   *
   * These aren't cosmetic. The generic defaults — derive + 60s — are measurably
   * wrong for the eTimeTrackLite day-summary export, and wrong in a way nobody
   * can see from the form: the export's in/out flags contradict themselves
   * often enough that strict alternation leaves ~17% of days unclosed, and its
   * minute-only timestamps make a 60s debounce unable to merge a genuine
   * double-tap. Measured over a month of real data, derive+60 agrees with the
   * vendor on 80% of days and device_state+150 on 96%.
   *
   * Applied on explicit selection only, never on mount, so opening an existing
   * device for editing can't silently rewrite settings someone tuned by hand.
   */
  const PROVIDER_DEFAULTS: Partial<
    Record<DeviceProviderKey, { inOutStrategy: DeviceInOutStrategy; debounceSeconds: number }>
  > = {
    essl_etimetracklite: { inOutStrategy: "device_state", debounceSeconds: 150 },
  }

  const handleProviderChange = (next: DeviceProviderKey) => {
    setProviderKey(next)
    const defaults = PROVIDER_DEFAULTS[next]
    if (defaults) {
      setInOutStrategy(defaults.inOutStrategy)
      setDebounceSeconds(String(defaults.debounceSeconds))
    }
  }

  // Which in/out strategy is right depends on the provider, so the "recommended"
  // tag has to move with it rather than sitting permanently on "derive".
  const recommendedStrategy: DeviceInOutStrategy =
    PROVIDER_DEFAULTS[providerKey]?.inOutStrategy ?? "derive"
  const strategyLabel = (value: DeviceInOutStrategy): string => {
    const base =
      value === "derive" ? "Work it out from the times" : "Trust the device's in/out flag"
    return value === recommendedStrategy ? `${base} (recommended)` : base
  }

  // Two separate mutations rather than one that branches internally. A single
  // mutationFn returning a union of "create result (has a token)" and "update
  // result (has none)" can't be narrowed cleanly at the call site: `"token" in
  // result` widens the property to `unknown` on the branch that doesn't declare
  // it, so the token can't be passed on without a cast. Splitting them keeps
  // both paths precisely typed.
  const createMutation = useMutation({
    mutationFn: (debounce: number) =>
      createAttendanceDeviceAction({
        companyId,
        name: name.trim(),
        providerKey,
        serialNumber: serialNumber.trim() || undefined,
        timezone,
        inOutStrategy,
        debounceSeconds: debounce,
      }),
  })
  const updateMutation = useMutation({
    mutationFn: (debounce: number) =>
      updateAttendanceDeviceAction(device!.id, {
        companyId,
        name: name.trim(),
        // Empty string means "clear it", which the API maps to $unset — a stored
        // null would collide on the sparse unique index.
        serialNumber: serialNumber.trim() || null,
        timezone,
        inOutStrategy,
        debounceSeconds: debounce,
      }),
  })
  const isSaving = createMutation.isPending || updateMutation.isPending

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError("Give the device a name — something like \"Main Gate\"")
      return
    }
    const debounce = Number(debounceSeconds)
    if (!Number.isFinite(debounce) || debounce < 0) {
      setError("Ignore-repeat window must be 0 or more seconds")
      return
    }

    if (mode === "create") {
      const result = await createMutation.mutateAsync(debounce)
      if ("error" in result) {
        setError(result.error)
        return
      }
      await queryClient.invalidateQueries({ queryKey: attendanceDeviceKeys.all })
      // Hand the one-time plaintext token straight to the parent — this is the
      // only moment it exists anywhere.
      onIssued(result.device, result.token)
      onOpenChange(false)
      return
    }

    const result = await updateMutation.mutateAsync(debounce)
    if ("error" in result) {
      setError(result.error)
      return
    }
    await queryClient.invalidateQueries({ queryKey: attendanceDeviceKeys.all })
    toast.success("Device updated")
    onOpenChange(false)
  }

  const selectedProvider = PROVIDERS.find((p) => p.value === providerKey)

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add device" : `Edit ${device?.name}`}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Register a punch machine or a file-import source. A token is issued once you save."
              : "Change how this device's punches are interpreted."}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6 sm:pb-6"
        >
          <div className="flex flex-col gap-3">
            <Label htmlFor="device-name">Name</Label>
            <Input
              id="device-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Main Gate"
              autoFocus
            />
          </div>

          {mode === "create" && (
            <div className="flex flex-col gap-3">
              <Label>Connection type</Label>
              <Select
                value={providerKey}
                onValueChange={(value) => handleProviderChange((value as DeviceProviderKey) ?? "csv_generic")}
                items={PROVIDERS.map((p) => ({ label: p.label, value: p.value }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDERS.map((p) => (
                    <SelectItem key={p.value} value={p.value}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedProvider && (
                <p className="text-xs text-muted-foreground">{selectedProvider.hint}</p>
              )}
            </div>
          )}

          <div className="flex flex-col gap-3">
            <Label htmlFor="device-serial">Serial number (optional)</Label>
            <Input
              id="device-serial"
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="Printed on the device"
            />
            <p className="text-xs text-muted-foreground">
              Leave blank for a file-import source. A serial can only be registered to one company.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <Label>Device timezone</Label>
            <Select
              value={timezone}
              onValueChange={(value) => setTimezone(value ?? "Asia/Kolkata")}
              items={COMMON_TIMEZONES.map((tz) => ({ label: tz, value: tz }))}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COMMON_TIMEZONES.map((tz) => (
                  <SelectItem key={tz} value={tz}>
                    {tz}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Punch machines report local time with no timezone, so this is what places a punch on
              the right day. Set it to where the device physically is.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <Label>In / out detection</Label>
            <Select
              value={inOutStrategy}
              onValueChange={(value) => setInOutStrategy((value as DeviceInOutStrategy) ?? "derive")}
              items={[
                { label: strategyLabel("derive"), value: "derive" },
                { label: strategyLabel("device_state"), value: "device_state" },
              ]}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="derive">{strategyLabel("derive")}</SelectItem>
                <SelectItem value="device_state">{strategyLabel("device_state")}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              {inOutStrategy === "derive"
                ? "Punches alternate: arrive, leave, arrive, leave. Right for almost every machine, but it needs an even number of punches — a stray one leaves the day unclosed."
                : "Uses the device's own in/out flag, collapsing repeats. Right where there are separate IN and OUT readers, and also where a vendor's export flags punches unreliably enough to break strict alternation."}
            </p>
            {providerKey === "essl_etimetracklite" && inOutStrategy === "derive" && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-2 text-xs">
                For this export, &quot;work it out from the times&quot; is the weaker choice — its
                in/out flags contradict each other often enough to leave roughly one day in six
                unclosed. Prefer trusting the flag.
              </p>
            )}
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="device-debounce">Ignore repeat punches within (seconds)</Label>
            <Input
              id="device-debounce"
              type="number"
              min={0}
              max={3600}
              value={debounceSeconds}
              onChange={(e) => setDebounceSeconds(e.target.value)}
              className="max-w-32"
            />
            <p className="text-xs text-muted-foreground">
              {providerKey === "essl_etimetracklite"
                ? "Stops a double-tap becoming a phantom check-out. This export has no seconds, so two taps 5 seconds apart can look a full minute apart — 150 is set for that, rather than the usual 60."
                : "Stops a double-tap becoming a phantom check-out. 60 seconds suits most offices."}
            </p>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}
        </form>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button onClick={(e) => void handleSubmit(e)} disabled={isSaving}>
            {isSaving ? "Saving…" : mode === "create" ? "Add device" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
