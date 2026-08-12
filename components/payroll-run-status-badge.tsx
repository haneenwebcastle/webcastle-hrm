import type { PayrollRunStatus } from "@/lib/api"
import { Badge } from "@/components/ui/badge"

// Same plain default/secondary/outline/destructive palette as
// job-status-badge.tsx (no bespoke success/green variant). Mapping follows
// the run's progression toward being terminal/immutable:
//   draft      — outline    (not yet calculated, lowest-commitment state)
//   calculated — secondary  (numbers exist but nothing's final)
//   approved   — default    (signed off, ready to release)
//   released   — default    (terminal — same "final/good" variant as
//                approved since there's no destructive/warning connotation
//                to releasing, just a distinct label so the two don't read
//                as identical states)
const STATUS_CONFIG: Record<PayrollRunStatus, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  draft: { label: "Draft", variant: "outline" },
  calculated: { label: "Calculated", variant: "secondary" },
  approved: { label: "Approved", variant: "default" },
  released: { label: "Released", variant: "default" },
}

export function PayrollRunStatusBadge({ status }: { status: PayrollRunStatus }) {
  const config = STATUS_CONFIG[status]
  return <Badge variant={config.variant}>{config.label}</Badge>
}
