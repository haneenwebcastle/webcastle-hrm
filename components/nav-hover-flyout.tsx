"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { usePathname } from "next/navigation"

import { cn } from "@/lib/utils"

/**
 * GitLab-style hover flyout for the sidebar: hovering `trigger` (after a
 * short delay, so a mouse just passing over doesn't flash it open) shows a
 * floating panel anchored to the trigger's right edge, rendered through a
 * portal to `document.body` so it always escapes the sidebar's own clipping
 * (SidebarContent is `overflow-auto`/`overflow-hidden` — see
 * components/ui/sidebar.tsx — which would otherwise cut off anything
 * positioned past its right edge). Moving the pointer from the trigger into
 * the flyout keeps it open (both share the same close timer, reset by
 * either one's mouseenter), so crossing the small gap between them doesn't
 * close it prematurely — the same trick every hover-menu implementation
 * needs.
 *
 * `disabled` lets a caller suppress the hover flyout entirely (used by
 * app-sidebar.tsx while a group is already expanded inline — showing a
 * flyout preview of items that are already visible right below would just
 * be redundant).
 */
export function NavHoverFlyout({
  trigger,
  children,
  disabled = false,
  className,
}: {
  trigger: React.ReactNode
  children: React.ReactNode
  disabled?: boolean
  className?: string
}) {
  const [open, setOpen] = React.useState(false)
  const [position, setPosition] = React.useState<{ top: number; left: number } | null>(null)
  const triggerRef = React.useRef<HTMLDivElement>(null)
  const openTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimers = React.useCallback(() => {
    if (openTimer.current) clearTimeout(openTimer.current)
    if (closeTimer.current) clearTimeout(closeTimer.current)
    openTimer.current = null
    closeTimer.current = null
  }, [])

  const scheduleOpen = React.useCallback(() => {
    if (disabled) return
    clearTimers()
    openTimer.current = setTimeout(() => {
      const el = triggerRef.current
      if (el) {
        const r = el.getBoundingClientRect()
        setPosition({ top: r.top, left: r.right + 6 })
      }
      setOpen(true)
    }, 150)
  }, [clearTimers, disabled])

  const scheduleClose = React.useCallback(() => {
    clearTimers()
    closeTimer.current = setTimeout(() => setOpen(false), 150)
  }, [clearTimers])

  React.useEffect(() => clearTimers, [clearTimers])
  // A group that's mid-open transitions to `disabled` the instant it's
  // clicked open inline (see app-sidebar.tsx) — force the flyout closed
  // right away rather than leaving it stuck open from a hover that started
  // just before the click.
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (disabled) setOpen(false)
  }, [disabled])

  // Close automatically once a click on one of this flyout's item links
  // actually navigates — clicking "Work Types" used to leave the flyout
  // floating open over the now-wrong page until the next unrelated
  // mouseleave. There's no clean way to intercept the click itself (the
  // items are passed in as opaque `children`, this component doesn't own
  // their onClick), so instead this just reacts to the one signal that's
  // guaranteed to fire exactly when navigation actually completes: the
  // pathname changing.
  const pathname = usePathname()
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpen(false)
  }, [pathname])

  return (
    <>
      <div ref={triggerRef} onMouseEnter={scheduleOpen} onMouseLeave={scheduleClose}>
        {trigger}
      </div>
      {open && position && typeof document !== "undefined"
        ? createPortal(
            <div
              onMouseEnter={clearTimers}
              onMouseLeave={scheduleClose}
              style={{ position: "fixed", top: position.top, left: position.left }}
              className={cn(
                // rounded-lg (was rounded-2xl) — the sidebar's whole pill
                // language moved to a smaller radius (rounded-sm, see
                // sidebarMenuButtonVariants/SIDEBAR_ROW_CLASS and this
                // flyout's own item links in app-sidebar.tsx); rounded-2xl
                // on the outer card was the last visibly bigger/rounder
                // shape left over from before that change.
                //
                // flex flex-col gap-1 — this is the ONE place both flyout
                // usages (app-sidebar.tsx: the "Platform" rail flyout and
                // every group's flyout) render their children, so adding
                // the gap here applies it everywhere at once instead of
                // needing a wrapper/margin per item in each caller. Without
                // this the header label and every item link just stacked
                // with zero space between them (normal block flow).
                "z-50 flex min-w-48 flex-col gap-1 animate-in rounded-lg bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-150 fade-in-0 zoom-in-95 slide-in-from-left-1 dark:ring-foreground/15",
                className
              )}
            >
              {children}
            </div>,
            document.body
          )
        : null}
    </>
  )
}
