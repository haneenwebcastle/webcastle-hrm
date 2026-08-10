"use client"

import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible"

import { cn } from "@/lib/utils"

function Collapsible({ ...props }: CollapsiblePrimitive.Root.Props) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />
}

function CollapsibleTrigger({ ...props }: CollapsiblePrimitive.Trigger.Props) {
  return (
    <CollapsiblePrimitive.Trigger data-slot="collapsible-trigger" {...props} />
  )
}

function CollapsibleContent({ className, ...props }: CollapsiblePrimitive.Panel.Props) {
  // Base UI's Panel exposes the measured content height as the
  // `--collapsible-panel-height` CSS variable specifically so the height
  // transition below can animate to/from a real pixel value instead of
  // `auto` (which CSS can't transition) — height is only var-driven while
  // open/closing; `data-starting-style`/`data-ending-style` (the enter/exit
  // moments) pin it to 0 so the animation always has a real start and end
  // point. Previously this had no transition at all — every usage
  // (role/direct permission pickers, the sidebar's nav groups) just
  // snapped open/closed.
  return (
    <CollapsiblePrimitive.Panel
      data-slot="collapsible-content"
      className={cn(
        "h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0",
        className
      )}
      {...props}
    />
  )
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
