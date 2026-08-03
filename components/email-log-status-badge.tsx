import type { EmailLogStatus } from "@/lib/api"
import { Badge } from "@/components/ui/badge"

// Same variant palette as job-status-badge.tsx — no dedicated success/green
// variant in this codebase's Badge, default/secondary/outline/destructive
// covers every status shade needed here too.
const STATUS_CONFIG: Record<EmailLogStatus, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  pending: { label: "Pending", variant: "outline" },
  sent: { label: "Sent", variant: "default" },
  failed: { label: "Failed", variant: "destructive" },
  bounced: { label: "Bounced", variant: "secondary" },
}

export function EmailLogStatusBadge({ status }: { status: EmailLogStatus }) {
  const config = STATUS_CONFIG[status]
  return <Badge variant={config.variant}>{config.label}</Badge>
}
