import type { ApprovalStatus } from "@/lib/api"
import { Badge } from "@/components/ui/badge"

// Same "reuse the plain variant palette, no bespoke colors" convention as job-status-badge.tsx / email-log-status-badge.tsx.
const STATUS_CONFIG: Record<ApprovalStatus, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  pending: { label: "Pending", variant: "secondary" },
  approved: { label: "Approved", variant: "default" },
  rejected: { label: "Rejected", variant: "destructive" },
  cancelled: { label: "Cancelled", variant: "outline" },
}

export function ApprovalStatusBadge({ status }: { status: ApprovalStatus }) {
  const config = STATUS_CONFIG[status]
  return <Badge variant={config.variant}>{config.label}</Badge>
}
