import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { NotificationBell } from "@/components/notification-bell"

// The notification bell lives here, not in a per-page component, so every
// page automatically gets it just by rendering `<SiteHeader title="..." />`
// (which every dashboard page already does) — no need to add it to each
// page.tsx individually or introduce a second always-mounted layout slot.
export function SiteHeader({ title = "Dashboard" }: { title?: string }) {
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator
          orientation="vertical"
          className="mx-2 h-4 data-vertical:self-auto"
        />
        <h1 className="flex-1 text-base font-medium">{title}</h1>
        <NotificationBell />
      </div>
    </header>
  )
}
