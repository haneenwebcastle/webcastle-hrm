import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { NotificationBell } from "@/components/notification-bell"

// The notification bell lives here, not in a per-page component, so every
// page automatically gets it just by rendering `<SiteHeader title="..." />`
// (which every dashboard page already does) — no need to add it to each
// page.tsx individually or introduce a second always-mounted layout slot.
export function SiteHeader({ title = "Dashboard" }: { title?: string }) {
  return (
    // sticky top-0 + bg-background: on mobile the page scrolls under a
    // 48px-tall header, and a non-sticky header means the sidebar trigger and
    // notification bell scroll away — on a phone those are the only two
    // navigation affordances on screen, so losing them mid-page is a real
    // usability problem, not a cosmetic one. Needs an opaque background since
    // content now passes beneath it.
    <header className="sticky top-0 z-30 flex h-(--header-height) shrink-0 items-center gap-2 border-b bg-background transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      {/* min-w-0 on the row: without it a flex row refuses to shrink below its
          content's intrinsic width, so `truncate` on the h1 below can never
          engage — the row just grows and pushes the bell off the edge. */}
      <div className="flex w-full min-w-0 items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1 shrink-0" />
        <Separator
          orientation="vertical"
          className="mx-2 h-4 shrink-0 data-vertical:self-auto"
        />
        {/* truncate + min-w-0: dynamic titles ("Payroll Run — August 2026", an
            arbitrary employee's full name, "Disciplinary Action Types") used to
            wrap to a second line and spill out of the fixed-height header,
            overlapping the content below. Eliding is the right trade — the page
            it names is already on screen. */}
        <h1 className="min-w-0 flex-1 truncate text-base font-medium">{title}</h1>
        <div className="shrink-0">
          <NotificationBell />
        </div>
      </div>
    </header>
  )
}
