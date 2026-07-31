"use client"

import * as React from "react"
import { ConfirmDialog, type ConfirmDialogOptions } from "@/components/ui/confirm-dialog"

type PendingConfirm = ConfirmDialogOptions & {
  resolve: (confirmed: boolean) => void
}

const ConfirmContext = React.createContext<((options: ConfirmDialogOptions) => Promise<boolean>) | null>(
  null
)

/**
 * App-wide replacement for `window.confirm()` — mounted once (see
 * app/layout.tsx, next to <Toaster />) rather than once per call site, same
 * "one instance, imperative API" shape as sonner's toast(). A queue (not
 * just a single `pending` slot) means two confirms triggered back-to-back
 * (e.g. a fast double-click before the first dialog paints) show one after
 * another instead of the second silently clobbering the first's promise.
 */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const [queue, setQueue] = React.useState<PendingConfirm[]>([])

  const confirm = React.useCallback((options: ConfirmDialogOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setQueue((prev) => [...prev, { ...options, resolve }])
    })
  }, [])

  const current = queue[0]

  const settle = (confirmed: boolean) => {
    current?.resolve(confirmed)
    setQueue((prev) => prev.slice(1))
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {current && (
        <ConfirmDialog
          open
          title={current.title}
          description={current.description}
          confirmLabel={current.confirmLabel}
          cancelLabel={current.cancelLabel}
          variant={current.variant}
          onConfirm={() => settle(true)}
          onCancel={() => settle(false)}
        />
      )}
    </ConfirmContext.Provider>
  )
}

/**
 * `await confirm({ title, description, variant: "destructive" })` resolves
 * `true`/`false` — replaces every `window.confirm(...)` call site 1:1 (same
 * boolean-return shape), just without blocking the render thread or looking
 * like a browser dialog. Throws if used outside <ConfirmProvider> (mounted
 * in app/layout.tsx) rather than failing silently.
 */
export function useConfirm(): (options: ConfirmDialogOptions) => Promise<boolean> {
  const confirm = React.useContext(ConfirmContext)
  if (!confirm) {
    throw new Error("useConfirm must be used within a ConfirmProvider")
  }
  return confirm
}
