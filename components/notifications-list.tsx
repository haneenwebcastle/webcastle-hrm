"use client"

import * as React from "react"
import Link from "next/link"
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/app/dashboard/notifications/actions"
import { notificationKeys, notificationsListQueryOptions } from "@/lib/queries/notifications"
import type { AppNotification } from "@/lib/api"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const READ_FILTER_OPTIONS = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread only" },
  { value: "read", label: "Read only" },
] as const

/** Full history view behind the notification bell's "View all" link — the bell itself (site-header.tsx's NotificationBell) only ever shows the 8 most recent. */
export function NotificationsList() {
  const queryClient = useQueryClient()
  const [page, setPage] = React.useState(1)
  const [readFilter, setReadFilter] = React.useState<"all" | "unread" | "read">("all")
  const isRead = readFilter === "all" ? undefined : readFilter === "read"

  // Same live-companyId fix as notification-bell.tsx — this full history
  // view must re-scope on company switch too, not just the bell's preview.
  const companyId = useActiveCompanyId()

  const { data, isPending, isFetching } = useQuery({
    ...notificationsListQueryOptions({ isRead, page, limit: 20, companyId }),
    placeholderData: keepPreviousData,
  })

  const markReadMutation = useMutation({
    mutationFn: (id: string) => markNotificationReadAction(id, companyId),
  })
  const markAllReadMutation = useMutation({
    mutationFn: () => markAllNotificationsReadAction(companyId),
  })

  const invalidate = () => queryClient.invalidateQueries({ queryKey: notificationKeys.all })

  const handleMarkAllRead = async () => {
    const result = await markAllReadMutation.mutateAsync()
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success(result.updated > 0 ? `${result.updated} notification(s) marked as read` : "Already up to date")
    await invalidate()
  }

  const items = data?.items ?? []
  const total = data?.total ?? 0
  const limit = data?.limit ?? 20
  const totalPages = Math.max(1, Math.ceil(total / limit))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Select
          value={readFilter}
          onValueChange={(value) => {
            setReadFilter(value as typeof readFilter)
            setPage(1)
          }}
        >
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {READ_FILTER_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void handleMarkAllRead()}
          disabled={markAllReadMutation.isPending || (data?.unreadCount ?? 0) === 0}
        >
          Mark all read
        </Button>
      </div>

      <div className={`flex flex-col gap-2 transition-opacity ${isFetching && !isPending ? "opacity-60" : ""}`}>
        {isPending ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Loading…</p>
        ) : items.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">No notifications here.</p>
        ) : (
          items.map((notification) => (
            <NotificationRow
              key={notification.id}
              notification={notification}
              onMarkRead={async () => {
                await markReadMutation.mutateAsync(notification.id)
                await invalidate()
              }}
            />
          ))
        )}
      </div>

      <div className="flex items-center justify-between">
        <div className="text-sm text-muted-foreground">
          Page {data?.page ?? page} of {totalPages} ({total} total)
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}

function NotificationRow({
  notification,
  onMarkRead,
}: {
  notification: AppNotification
  onMarkRead: () => Promise<void>
}) {
  const content = (
    <div
      className={`flex items-start justify-between gap-4 rounded-lg border p-3 ${
        notification.isRead ? "" : "bg-accent/40"
      }`}
    >
      <div className="flex flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium">{notification.title}</span>
          {!notification.isRead && <Badge className="h-5 px-1.5 text-[10px]">New</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">{notification.body}</p>
        <span className="text-xs text-muted-foreground">
          {new Date(notification.createdAt).toLocaleString()}
        </span>
      </div>
      {!notification.isRead && (
        <Button
          variant="ghost"
          size="sm"
          onClick={(e) => {
            e.preventDefault()
            void onMarkRead()
          }}
        >
          Mark read
        </Button>
      )}
    </div>
  )

  return notification.link ? (
    <Link href={notification.link} onClick={() => void onMarkRead()}>
      {content}
    </Link>
  ) : (
    content
  )
}
