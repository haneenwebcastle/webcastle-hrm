"use client"

import * as React from "react"
import { toast } from "sonner"
import { CopyIcon, TriangleAlertIcon } from "lucide-react"

import type { AttendanceDevice } from "@/lib/api"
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

/**
 * Shows a freshly-issued device token exactly once.
 *
 * The token is not stored in plaintext anywhere (only its SHA-256), so this is
 * genuinely the only opportunity to copy it — hence the deliberately blunt
 * warning and the fact that dismissing requires an explicit click rather than a
 * stray backdrop tap.
 *
 * The URL is assembled here rather than server-side because the API base URL is
 * a client-visible env value and this is the exact string a technician types
 * into the device's Cloud Server field — so what's displayed has to be the real
 * thing, not a template.
 */
export function DeviceTokenDialog({
  device,
  token,
  onOpenChange,
}: {
  device: AttendanceDevice
  token: string
  onOpenChange: (open: boolean) => void
}) {
  const ingestUrl = React.useMemo(() => {
    const base = process.env.NEXT_PUBLIC_API_URL ?? ""
    // Strip any trailing slash so the joined path can't end up with a double.
    return `${base.replace(/\/+$/, "")}/d/${token}`
  }, [token])

  const copy = async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value)
      toast.success(`${label} copied`)
    } catch {
      // Clipboard access can be denied (insecure origin, permissions policy).
      // Tell the user rather than failing silently — they can still select the
      // text manually, since it's rendered as selectable text on purpose.
      toast.error("Couldn't copy automatically — select the text and copy it manually")
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        // Only allow closing via the explicit button below. A backdrop tap here
        // would lose an unrecoverable credential.
        if (open) onOpenChange(true)
      }}
    >
      <DialogContent className="sm:max-w-lg" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Device token for {device.name}</DialogTitle>
          <DialogDescription>
            Copy this now. It can&apos;t be shown again — if you lose it, issue a new token, which
            invalidates this one.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4 overflow-y-auto px-4 pb-4 sm:px-6">
          <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
            <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" />
            <span>
              Treat this like a password. Anyone holding it can post attendance punches for this
              company.
            </span>
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-muted-foreground">Token</span>
            {/* break-all so a 43-char token wraps inside a phone-width sheet
                instead of forcing the dialog wider than the viewport. */}
            <code className="rounded-lg bg-muted p-3 text-xs break-all select-all">{token}</code>
            <Button variant="outline" size="sm" onClick={() => void copy(token, "Token")}>
              <CopyIcon data-icon="inline-start" />
              Copy token
            </Button>
          </div>

          {device.providerKey === "essl_adms" && (
            <div className="flex flex-col gap-2 border-t pt-4">
              <span className="text-xs font-medium text-muted-foreground">
                Set this on the device
              </span>
              <p className="text-sm text-muted-foreground">
                On the device: <strong>Menu → Comm → Cloud Server Setting</strong>. eSSL firmware
                can&apos;t send custom headers, which is why the token is part of the address.
              </p>
              <code className="rounded-lg bg-muted p-3 text-xs break-all select-all">{ingestUrl}</code>
              <Button variant="outline" size="sm" onClick={() => void copy(ingestUrl, "Server address")}>
                <CopyIcon data-icon="inline-start" />
                Copy server address
              </Button>
            </div>
          )}
        </div>

        <DialogFooter>
          <DialogClose render={<Button />} onClick={() => onOpenChange(false)}>
            I&apos;ve copied it
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
