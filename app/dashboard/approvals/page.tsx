import { redirect } from "next/navigation"
import { ApprovalsInbox } from "@/components/approvals-inbox"
import { SiteHeader } from "@/components/site-header"
import { getCurrentUser } from "@/lib/session"

/** Personal view, same as Notifications — every employee has approvals they might submit or be asked to decide, regardless of role. See approval.routes.ts's header comment. */
export default async function ApprovalsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  return (
    <>
      <SiteHeader title="Approvals" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <ApprovalsInbox />
      </div>
    </>
  )
}
