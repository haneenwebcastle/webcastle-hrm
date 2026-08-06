import type { AttendanceStatus } from "@/lib/api"
import { Badge } from "@/components/ui/badge"

// Same "reuse the plain variant palette, no bespoke colors" convention as
// approval-status-badge.tsx / job-status-badge.tsx — present maps to the
// palette's closest thing to "good" (default), half_day to "caution"
// (secondary), absent to "bad" (destructive), on_leave to a neutral
// informational tone (outline).
const STATUS_CONFIG: Record<AttendanceStatus, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  present: { label: "Present", variant: "default" },
  half_day: { label: "Half Day", variant: "secondary" },
  absent: { label: "Absent", variant: "destructive" },
  on_leave: { label: "On Leave", variant: "outline" },
}

export function AttendanceStatusBadge({ status }: { status: AttendanceStatus }) {
  const config = STATUS_CONFIG[status]
  return <Badge variant={config.variant}>{config.label}</Badge>
}
