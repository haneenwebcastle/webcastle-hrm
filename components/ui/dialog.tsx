"use client"

import * as React from "react"
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { XIcon } from "lucide-react"

function Dialog({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({ ...props }: DialogPrimitive.Trigger.Props) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogClose({ ...props }: DialogPrimitive.Close.Props) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogPortal({ ...props }: DialogPrimitive.Portal.Props) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogOverlay({ className, ...props }: DialogPrimitive.Backdrop.Props) {
  return (
    <DialogPrimitive.Backdrop
      data-slot="dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-sm",
        className
      )}
      {...props}
    />
  )
}

/**
 * Centered modal, styled after sheet.tsx's Sheet (same underlying Base UI
 * `Dialog` primitive — a Sheet is just this same dialog anchored to a side —
 * but positioned in the center of the viewport with a bounded height so its
 * body scrolls internally while the header/footer stay put. Anatomy is:
 * DialogContent (flex-col, max-h-[85vh]) > DialogHeader (shrink) +
 * scrollable body (flex-1 overflow-y-auto — usually a <form> with that
 * className directly, matching the existing sheet components' convention)
 * + DialogFooter (shrink, border-t, pinned at the bottom by normal flex
 * flow — this is what makes the footer "sticky" without any position:
 * sticky trickery).
 *
 * RESPONSIVE (added 2026-08-17): below `sm` this renders as a bottom-anchored
 * sheet — full width, flush to the bottom edge, rounded top corners, sliding
 * up — and from `sm` up it's the centered dialog described above, unchanged.
 *
 * Why change this primitive rather than add a parallel ResponsiveDialog: all 34
 * form dialogs AND all 17 `*-sheet.tsx` components already route through
 * DialogContent (ui/sheet.tsx and ui/drawer.tsx have zero importers — the
 * "sheet" files import Dialog), so fixing it here gives every one of them the
 * mobile treatment with no per-file migration and, more importantly, no way for
 * a future dialog to be authored against the wrong wrapper and silently miss
 * out.
 *
 * Why a bottom sheet and NOT ui/drawer.tsx's drag-to-dismiss drawer, despite
 * that component already existing: a drag gesture on the sheet body fights two
 * things this app does everywhere. (1) Base UI's Select/Combobox popups portal
 * out and position against a rect; a drag-translated ancestor mid-gesture
 * mispositions them, and nearly every form here has at least one Select.
 * (2) Nested scroll regions — compose-mail-dialog.tsx's `max-h-40
 * overflow-y-auto` recipient checklists sit inside the dialog's own scroll
 * container, and a drag handler reading those touch events makes the inner list
 * unscrollable. So this deliberately takes the sheet *presentation* (which is
 * what actually makes it feel native) and skips the *gesture*, leaving
 * dismissal to the close button and backdrop tap. Positioning here is static,
 * which is strictly safer for portaled popups than the `-translate-*` centering
 * the desktop path has always used.
 */
function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: DialogPrimitive.Popup.Props & {
  showCloseButton?: boolean
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Popup
        data-slot="dialog-content"
        className={cn(
          // Shared, breakpoint-independent.
          "z-50 flex flex-col border bg-popover bg-clip-padding text-sm text-popover-foreground shadow-xl ring-1 ring-foreground/5 transition duration-150 dark:ring-foreground/10",
          // ── Mobile (< sm): bottom sheet ──
          // dvh not vh: on mobile Safari/Chrome `vh` is the *largest* viewport
          // (address bar hidden), so a 92vh sheet gets its bottom ~60px cut off
          // behind the visible chrome — taking the footer's primary action with
          // it. dvh tracks the actually-visible viewport.
          "fixed inset-x-0 bottom-0 max-h-[92dvh] w-full rounded-t-2xl border-b-0",
          "data-ending-style:translate-y-full data-starting-style:translate-y-full",
          // ── sm and up: the original centered dialog, unchanged ──
          // Every override applied per-dialog is already `sm:max-w-*` (verified
          // across all 34 call sites), so those keep winning over the
          // `sm:max-w-lg` default here via tailwind-merge, exactly as before.
          "sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:max-h-[85vh] sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-xl sm:border-b",
          // Reset the mobile slide, restore the original scale/fade. The
          // -translate-y-1/2 has to be restated inside the animated states or
          // the dialog animates from a vertically un-centred position.
          "sm:data-ending-style:translate-y-[-50%] sm:data-ending-style:scale-95 sm:data-starting-style:translate-y-[-50%] sm:data-starting-style:scale-95",
          "data-ending-style:opacity-0 data-starting-style:opacity-0",
          className
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            render={
              <Button
                variant="ghost"
                className="absolute top-4 right-4 bg-secondary"
                size="icon-sm"
              />
            }
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Popup>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      // Tighter padding on mobile (p-4 vs p-6): in a bottom sheet capped at
      // 92dvh, 24px of padding on all four sides of the header costs ~10% of a
      // small phone's usable form height before a single field renders.
      // pr-14 reserves room for the absolutely-positioned close button so a
      // long title doesn't run underneath it.
      className={cn(
        "flex shrink-0 flex-col gap-1.5 p-4 pr-14 pb-3 sm:p-6 sm:pr-14 sm:pb-4",
        className
      )}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        // shrink-0 so a long scrolling body can never compress the footer and
        // push the primary action out of reach.
        // pb-safe-offset-4 clears the iOS home bar / Android gesture strip —
        // without it the Save button in a bottom-anchored sheet sits directly
        // under the system gesture area and is genuinely hard to hit. Inert on
        // desktop (env() resolves to 0).
        "mt-auto flex shrink-0 flex-col-reverse gap-2 border-t border-border/70 px-4 pt-3 pb-safe-offset-4 sm:flex-row sm:justify-end sm:px-6 sm:py-4",
        // Full-width stacked buttons on mobile are the standard sheet
        // affordance and much easier to hit than two side-by-side 28px pills.
        "[&>button]:w-full sm:[&>button]:w-auto",
        className
      )}
      {...props}
    />
  )
}

function DialogTitle({ className, ...props }: DialogPrimitive.Title.Props) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("font-heading text-base font-medium text-foreground", className)}
      {...props}
    />
  )
}

function DialogDescription({ className, ...props }: DialogPrimitive.Description.Props) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogTrigger,
  DialogClose,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
