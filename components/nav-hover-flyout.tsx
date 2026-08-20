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
 *
 * TOUCH: hover is not the only way in, and deliberately so. In rail-collapsed
 * mode this flyout is the ONLY route to a nav group's items — the trigger
 * button app-sidebar.tsx passes in has no href and no onClick of its own — so
 * a hover-only implementation left every group except Dashboard/Approvals
 * completely unreachable on any touch device wide enough to get the desktop
 * rail instead of the mobile sheet (useIsMobile is < 768px, so that's every
 * touch tablet from 768px up). Tap/click toggles it open, Enter/Space works
 * for keyboards, and outside-tap or Escape closes it. The hover path is
 * additionally gated on `pointerType === "mouse"` because iOS fires a
 * synthetic mouseenter on tap, which would otherwise race the click handler
 * and immediately re-close what the tap just opened.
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
  const panelRef = React.useRef<HTMLDivElement>(null)
  const openTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimers = React.useCallback(() => {
    if (openTimer.current) clearTimeout(openTimer.current)
    if (closeTimer.current) clearTimeout(closeTimer.current)
    openTimer.current = null
    closeTimer.current = null
  }, [])

  /**
   * Anchors the panel to the trigger's right edge, then clamps it back inside
   * the viewport. Without the clamp, a flyout opened near the bottom of a
   * short viewport (or on a narrow tablet where the rail leaves little room to
   * the right) renders partly or entirely offscreen with no way to scroll to
   * it — which on touch, where this flyout is the only route into the group,
   * is the same dead end as not opening at all. Falls back to opening to the
   * LEFT of the trigger when there isn't room on the right.
   */
  const measure = React.useCallback(() => {
    const el = triggerRef.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const GAP = 6
    const MARGIN = 8
    // Panel is min-w-48 (12rem/192px) and sized by content; assume the
    // minimum for the flip decision, then clamp precisely once mounted.
    const assumedWidth = 192
    const assumedHeight = 240
    const room = window.innerWidth - r.right - GAP - MARGIN
    const left =
      room >= assumedWidth
        ? r.right + GAP
        : Math.max(MARGIN, r.left - GAP - assumedWidth)
    const top = Math.max(
      MARGIN,
      Math.min(r.top, window.innerHeight - assumedHeight - MARGIN)
    )
    setPosition({ top, left })
  }, [])

  const openNow = React.useCallback(() => {
    if (disabled) return
    clearTimers()
    measure()
    setOpen(true)
  }, [clearTimers, disabled, measure])

  const scheduleOpen = React.useCallback(() => {
    if (disabled) return
    clearTimers()
    openTimer.current = setTimeout(() => {
      measure()
      setOpen(true)
    }, 150)
  }, [clearTimers, disabled, measure])

  const scheduleClose = React.useCallback(() => {
    clearTimers()
    closeTimer.current = setTimeout(() => setOpen(false), 150)
  }, [clearTimers])

  const closeNow = React.useCallback(() => {
    clearTimers()
    setOpen(false)
  }, [clearTimers])

  React.useEffect(() => clearTimers, [clearTimers])

  // Only mouse hover opens on hover. A tap on iOS/Android emits a synthetic
  // mouseenter alongside the click; letting that through would open via hover
  // and then have the click handler's toggle immediately close it, so a tap
  // would appear to do nothing at all.
  const handlePointerEnter = React.useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType !== "mouse") return
      scheduleOpen()
    },
    [scheduleOpen]
  )
  const handlePointerLeave = React.useCallback(
    (event: React.PointerEvent) => {
      if (event.pointerType !== "mouse") return
      scheduleClose()
    },
    [scheduleClose]
  )

  // The tap/click path — the one that makes this reachable without a pointer.
  const handleClick = React.useCallback(() => {
    if (disabled) return
    if (open) closeNow()
    else openNow()
  }, [disabled, open, closeNow, openNow])

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent) => {
      if (disabled) return
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault()
        if (open) closeNow()
        else openNow()
        return
      }
      if (event.key === "Escape" && open) closeNow()
    },
    [disabled, open, closeNow, openNow]
  )

  // Outside tap / Escape dismissal. Only wired up while actually open, so
  // there's no always-on document listener for every group in the sidebar.
  React.useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      closeNow()
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeNow()
    }
    // `capture` so a tap that also navigates still closes the flyout first.
    document.addEventListener("pointerdown", onPointerDown, true)
    document.addEventListener("keydown", onKeyDown)
    // Reposition rather than leaving the panel floating detached from its
    // trigger if the layout shifts under it.
    window.addEventListener("resize", closeNow)
    window.addEventListener("scroll", closeNow, true)
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true)
      document.removeEventListener("keydown", onKeyDown)
      window.removeEventListener("resize", closeNow)
      window.removeEventListener("scroll", closeNow, true)
    }
  }, [open, closeNow])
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
      <div
        ref={triggerRef}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        // The child trigger is a real <button> (SidebarMenuButton) in the rail
        // case and a CollapsibleTrigger button in the expanded case, so this
        // wrapper deliberately stays a plain div with no role of its own —
        // adding role="button"/tabIndex here would nest an interactive element
        // inside another and produce two tab stops for one control. Click and
        // keydown both bubble up from the real button, so tap and keyboard
        // still reach the handlers above.
        aria-expanded={disabled ? undefined : open}
      >
        {trigger}
      </div>
      {open && position && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={panelRef}
              onPointerEnter={(event) => {
                if (event.pointerType !== "mouse") return
                clearTimers()
              }}
              onPointerLeave={handlePointerLeave}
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
                // max-h + overflow-y-auto: a group with many items (Employees
                // and Leave both have plenty) would otherwise run past the
                // bottom of a short viewport with no way to reach the last
                // entries — the `measure()` clamp keeps the panel's TOP on
                // screen, this keeps its BOTTOM on screen too.
                "z-50 flex max-h-[min(60vh,20rem)] min-w-48 flex-col gap-1 overflow-y-auto overscroll-contain animate-in rounded-lg bg-popover p-1.5 text-popover-foreground shadow-lg ring-1 ring-foreground/10 duration-150 fade-in-0 zoom-in-95 slide-in-from-left-1 dark:ring-foreground/15",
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
