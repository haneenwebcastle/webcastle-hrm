import { queryOptions } from "@tanstack/react-query"

import { listMySessionsQuery } from "@/app/dashboard/my-sessions/actions"

export const mySessionKeys = {
  all: ["my-sessions"] as const,
  lists: () => [...mySessionKeys.all, "list"] as const,
}

export const mySessionsListQueryOptions = () =>
  queryOptions({
    queryKey: mySessionKeys.lists(),
    queryFn: () => listMySessionsQuery(),
  })
