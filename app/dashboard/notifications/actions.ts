"use server"

import {
  ApiError,
  getMyUnreadNotificationCount,
  listMyNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  type AppNotification,
  type PaginatedNotifications,
} from "@/lib/api"
import { getSessionToken } from "@/lib/session"

// --- Queries ---

export async function listMyNotificationsQuery(
  params: { isRead?: boolean; page?: number; limit?: number },
  companyId?: string
): Promise<PaginatedNotifications> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return listMyNotifications(token, params, companyId)
}

export async function getUnreadNotificationCountQuery(companyId?: string): Promise<{ count: number }> {
  const token = await getSessionToken()
  if (!token) throw new Error("Not signed in")
  return getMyUnreadNotificationCount(token, companyId)
}

// --- Mutations ---

export type NotificationActionResult =
  | { success: true; notification: AppNotification }
  | { error: string; statusCode?: number }

export async function markNotificationReadAction(
  id: string,
  companyId?: string
): Promise<NotificationActionResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const notification = await markNotificationRead(token, id, companyId)
    return { success: true, notification }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to mark notification as read",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}

export type MarkAllReadResult = { success: true; updated: number } | { error: string; statusCode?: number }

export async function markAllNotificationsReadAction(companyId?: string): Promise<MarkAllReadResult> {
  const token = await getSessionToken()
  if (!token) return { error: "Not signed in" }
  try {
    const { updated } = await markAllNotificationsRead(token, companyId)
    return { success: true, updated }
  } catch (error) {
    return {
      error: error instanceof ApiError ? error.message : "Failed to mark notifications as read",
      statusCode: error instanceof ApiError ? error.statusCode : undefined,
    }
  }
}
