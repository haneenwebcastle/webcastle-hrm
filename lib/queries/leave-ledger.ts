import { queryOptions } from "@tanstack/react-query"

import { getLeaveBalancesQuery } from "@/app/dashboard/leave-applications/actions"
import { listLeaveTransactionsQuery } from "@/app/dashboard/leave-ledger/actions"

export interface LeaveBalancesParams {
  membershipId?: string
  leaveYear?: number
  companyId?: string
}

export interface LeaveTransactionsListParams {
  membershipId?: string
  leaveTypeId?: string
  leaveYear?: number
  companyId?: string
  page?: number
  limit?: number
}

export const leaveLedgerKeys = {
  all: ["leave-ledger"] as const,
  balances: (params: LeaveBalancesParams) => [...leaveLedgerKeys.all, "balances", params] as const,
  transactionLists: () => [...leaveLedgerKeys.all, "transactions"] as const,
  transactions: (params: LeaveTransactionsListParams) =>
    [...leaveLedgerKeys.transactionLists(), params] as const,
}

export const leaveBalancesQueryOptions = (params: LeaveBalancesParams) =>
  queryOptions({
    queryKey: leaveLedgerKeys.balances(params),
    queryFn: () => getLeaveBalancesQuery(params),
  })

export const leaveTransactionsListQueryOptions = (params: LeaveTransactionsListParams) =>
  queryOptions({
    queryKey: leaveLedgerKeys.transactions(params),
    queryFn: () => listLeaveTransactionsQuery(params),
  })
