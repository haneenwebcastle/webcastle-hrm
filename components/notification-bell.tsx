"use client"

import * as React from "react"
import Link from "next/link"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { BellIcon } from "lucide-react"

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/dashboard/notifications/actions"
import {
  notificationKeys,
  notificationsListQueryOptions,
  unreadNotificationCountQueryOptions,
} from "@/lib/queries/notifications"
import type { AppNotification } from "@/lib/api"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const minutes = Math.floor(diffMs / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${String(minutes)}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${String(hours)}h ago`
  const days = Math.floor(hours / 24)
  return `${String(days)}d ago`
}

/**
 * Rendered inside site-header.tsx (see that file's comment) so every
 * dashboard page gets it automatically. Polls the unread count every 30s
 * (unreadNotificationCountQueryOptions) rather than pushing — no websocket/
 * SSE layer exists in this app yet.
 */
export function NotificationBell() {
  const queryClient = useQueryClient()
  const [open, setOpen] = React.useState(false)

  // Same "read the live selection, not a stale server-rendered prop" fix as
  // JobRunsTable/AuditLogViewer/EmailLogTable — a notification only ever
  // belongs to one company (or none, for a global system message — see
  // notification.model.ts's buildRecipientFilter), so switching companies in
  // the header switcher must re-scope the bell immediately.
  const companyId = useActiveCompanyId()

  const { data: unread } = useQuery(unreadNotificationCountQueryOptions(companyId))
  const { data, isPending } = useQuery({
    ...notificationsListQueryOptions({ limit: 8, companyId }),
    enabled: open,
  })

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationReadAction(id, companyId),
  })
  const markAllReadMutation = useMutation({
    mutationFn: () => markAllNotificationsReadAction(companyId),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: notificationKeys.all })
  }

  const handleNotificationClick = async (notification: AppNotification) => {
    if (!notification.isRead) {
      await markReadMutation.mutateAsync(notification.id)
      invalidate()
    }
    setOpen(false)
  }

  const handleMarkAllRead = async () => {
    await markAllReadMutation.mutateAsync()
    invalidate()
  }

  const items = data?.items ?? []
  const unreadCount = unread?.count ?? 0

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" className="relative" />}>
        <BellIcon />
        {unreadCount > 0 && (
          <Badge
            variant="destructive"
            className="absolute -top-1 -right-1 grid h-4 min-w-4 place-items-center rounded-full border-2 border-background bg-destructive p-0 text-[10px] text-white tabular-nums"
          >
            <span className="leading-none">{unreadCount > 9 ? "9+" : unreadCount}</span>
          </Badge>
        )}
        <span className="sr-only">Notifications</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="text-sm font-medium">Notifications</span>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={markAllReadMutation.isPending}
              className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Mark all read
            </button>
          )}
        </div>
        <div className="scrollbar-thin max-h-96 overflow-y-auto">
          {isPending ? (
            <p className="p-4 text-center text-sm text-muted-foreground">Loading…</p>
          ) : items.length === 0 ? (
            <p className="p-4 text-center text-sm text-muted-foreground">You&apos;re all caught up.</p>
          ) : (
            items.map((notification) => {
              const row = (
                <div
                  key={notification.id}
                  className={`flex flex-col gap-0.5 border-b px-3 py-2.5 text-sm last:border-b-0 ${
                    notification.isRead ? "" : "bg-accent/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium">{notification.title}</span>
                    {!notification.isRead && <span className="mt-1 size-1.5 shrink-0 rounded-full bg-primary" />}
                  </div>
                  <span className="line-clamp-2 text-xs text-muted-foreground">{notification.body}</span>
                  <span className="text-[11px] text-muted-foreground">{timeAgo(notification.createdAt)}</span>
                </div>
              )
              return notification.link ? (
                <Link
                  key={notification.id}
                  href={notification.link}
                  onClick={() => void handleNotificationClick(notification)}
                  className="block hover:bg-accent/60"
                >
                  {row}
                </Link>
              ) : (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => void handleNotificationClick(notification)}
                  className="block w-full text-left hover:bg-accent/60"
                >
                  {row}
                </button>
              )
            })
          )}
        </div>
        <Link
          href="/dashboard/notifications"
          onClick={() => setOpen(false)}
          className="block border-t px-3 py-2 text-center text-xs text-muted-foreground hover:text-foreground"
        >
          View all
        </Link>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
