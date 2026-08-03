import { queryOptions } from "@tanstack/react-query"

import { getUnreadNotificationCountQuery, listMyNotificationsQuery } from "@/app/dashboard/notifications/actions"

export interface NotificationsListParams {
  companyId?: string
  isRead?: boolean
  page?: number
  limit?: number
}

export const notificationKeys = {
  all: ["notifications"] as const,
  lists: () => [...notificationKeys.all, "list"] as const,
  list: (params: NotificationsListParams) => [...notificationKeys.lists(), params] as const,
  unreadCount: (companyId?: string) => [...notificationKeys.all, "unread-count", companyId ?? null] as const,
}

export const notificationsListQueryOptions = (params: NotificationsListParams) =>
  queryOptions({
    queryKey: notificationKeys.list(params),
    queryFn: () => listMyNotificationsQuery(params, params.companyId),
  })

// Polled on an interval by the bell (see notification-bell.tsx) rather than
// pushed — there's no websocket/SSE layer in this app, and a 30s staleness
// window on "how many unread notifications do I have" is an acceptable
// trade against adding one just for this badge. Keyed by companyId so
// switching companies doesn't briefly flash the previous company's stale
// cached count (same fix as jobs/audit-log/email-log's tables).
export const unreadNotificationCountQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: notificationKeys.unreadCount(companyId),
    queryFn: () => getUnreadNotificationCountQuery(companyId),
    refetchInterval: 30_000,
  })
