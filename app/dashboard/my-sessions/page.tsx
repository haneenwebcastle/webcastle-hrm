import { dehydrate, HydrationBoundary } from "@tanstack/react-query"
import { redirect } from "next/navigation"

import { MySessionsTable } from "@/components/my-sessions-table"
import { SiteHeader } from "@/components/site-header"
import { getQueryClient } from "@/lib/query-client"
import { mySessionsListQueryOptions } from "@/lib/queries/my-sessions"
import { getCurrentUser } from "@/lib/session"

/**
 * Self-service "logged-in devices" page — every signed-in employee manages
 * only their own sessions here (no permission gate beyond being
 * authenticated, see GET /sessions's IDOR-safe scoping in
 * apis/src/modules/session/session.service.ts), unlike the rest of
 * app/dashboard's permission-gated admin pages.
 */
export default async function MySessionsPage() {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login")
  }

  const queryClient = getQueryClient()
  await queryClient.prefetchQuery(mySessionsListQueryOptions())

  return (
    <>
      <SiteHeader title="My Sessions" />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:p-6">
        <HydrationBoundary state={dehydrate(queryClient)}>
          <MySessionsTable />
        </HydrationBoundary>
      </div>
    </>
  )
}
