import { QueryClient, defaultShouldDehydrateQuery } from "@tanstack/react-query"

/**
 * Shared defaults for every QueryClient this app creates (server prefetch
 * clients in page.tsx and the one browser client in query-provider.tsx) —
 * kept in one place so the two never drift.
 *
 * `staleTime: 30s` matches this app's data shape: admin CRUD data (roles,
 * permissions, users, companies) that a handful of people edit occasionally,
 * not a live feed — short enough that a stale write elsewhere is visible
 * within half a minute, long enough that switching tabs/pages doesn't
 * refire every query. Mutations still invalidate immediately regardless of
 * staleTime (see each feature's mutation hooks).
 */
function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30 * 1000,
        // Server render / prefetch already lets our page-level `redirect()`
        // auth guards throw; a client-side query retry-storming a 401/403
        // response is never useful here, so don't retry those.
        retry: (failureCount, error) => {
          const status = (error as { statusCode?: number } | null)?.statusCode
          if (status === 401 || status === 403 || status === 404) return false
          return failureCount < 2
        },
      },
      dehydrate: {
        // Also dehydrate queries that are still pending on the server when
        // the response streams out (Next.js App Router can suspend on a
        // prefetched-but-not-yet-resolved query) — the default only
        // dehydrates success/error state.
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === "pending",
      },
    },
  })
}

let browserQueryClient: QueryClient | undefined

/**
 * Server: always return a brand-new client — a request's data must never
 * leak into another request/user via a shared module-level singleton.
 * Browser: return the same singleton across the whole session, created
 * once on first call — recreating it on every render would drop the cache
 * (and any in-flight queries) on every re-render.
 */
export function getQueryClient(): QueryClient {
  if (typeof window === "undefined") {
    return makeQueryClient()
  }
  browserQueryClient ??= makeQueryClient()
  return browserQueryClient
}
