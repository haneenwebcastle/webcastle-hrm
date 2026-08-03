import { redirect } from "next/navigation"
import { NotificationsList } from "@/components/notifications-list"
import { SiteHeader } from "@/components/site-header"
import { getCurrentUser } from "@/lib/session"

/** Every authenticated employee has their own notifications inbox — see notification.routes.ts's header comment: not permission-gated like the rest of Admin, it's a personal view. */
export default async function NotificationsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  return (
    <>
      <SiteHeader title="Notifications" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <NotificationsList />
      </div>
    </>
  )
}
