import "server-only"

import { cookies } from "next/headers"

import { COMPANY_COOKIE_NAME } from "@/lib/constants/company-cookie"

/**
 * Server-only. Reads the Super Admin's sidebar "which company" selection
 * directly from the request cookie — synchronously available on the very
 * first render/reload, unlike the client's Zustand store (which persists to
 * an AES-GCM-encrypted `localStorage` entry that can only be read
 * asynchronously, after mount). This is what makes it possible for
 * `app/dashboard/employees/page.tsx` to prefetch the *correctly scoped* query on
 * the server, instead of always prefetching the unfiltered list and letting
 * the client "correct" it a moment later (the previous flash-of-wrong-data
 * bug: the old company's full user list would render first, then jump to
 * the new company's — often empty — result once the client-side store
 * caught up).
 */
export async function getSelectedCompanyIdFromCookies(): Promise<string | undefined> {
  const store = await cookies()
  return store.get(COMPANY_COOKIE_NAME)?.value || undefined
}
