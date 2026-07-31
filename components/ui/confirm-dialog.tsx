"use client"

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

export interface ConfirmDialogOptions {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  // "destructive" red-styles the confirm button — use for anything
  // irreversible (delete/deactivate/remove). "default" is for confirms that
  // aren't inherently destructive but still warrant a pause.
  variant?: "default" | "destructive"
}

interface ConfirmDialogProps extends ConfirmDialogOptions {
  open: boolean
  isLoading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * Purely presentational — built on the same Dialog primitive every other
 * modal in this app already uses (components/ui/dialog.tsx), so it looks
 * and behaves consistently rather than popping the browser's native
 * `window.confirm()` (blocks the render thread, can't be styled, and reads
 * as unpolished in an enterprise product). Almost nobody should reach for
 * this component directly — use the `useConfirm()` hook below instead,
 * which renders exactly one of these per app and hands back a Promise, so
 * call sites don't need to manage open state themselves.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "default",
  isLoading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onCancel() }}>
      <DialogContent className="sm:max-w-md" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" disabled={isLoading} />}>
            {cancelLabel}
          </DialogClose>
          <Button
            variant={variant === "destructive" ? "destructive" : "default"}
            disabled={isLoading}
            onClick={onConfirm}
          >
            {isLoading ? "Working…" : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
