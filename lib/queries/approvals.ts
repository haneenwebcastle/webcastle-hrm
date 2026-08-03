import { queryOptions } from "@tanstack/react-query"

import {
  listMyApprovalRequestsQuery,
  listPendingApprovalsForMeQuery,
} from "@/app/dashboard/approvals/actions"
import type { ApprovalStatus } from "@/lib/api"

export interface ApprovalsListParams {
  companyId?: string
  status?: ApprovalStatus
  page?: number
  limit?: number
}

export const approvalKeys = {
  all: ["approvals"] as const,
  pending: (params: ApprovalsListParams) => [...approvalKeys.all, "pending", params] as const,
  mine: (params: ApprovalsListParams) => [...approvalKeys.all, "mine", params] as const,
}

export const pendingApprovalsQueryOptions = (params: ApprovalsListParams) =>
  queryOptions({
    queryKey: approvalKeys.pending(params),
    queryFn: () => listPendingApprovalsForMeQuery(params, params.companyId),
  })

export const myApprovalRequestsQueryOptions = (params: ApprovalsListParams) =>
  queryOptions({
    queryKey: approvalKeys.mine(params),
    queryFn: () => listMyApprovalRequestsQuery(params, params.companyId),
  })
