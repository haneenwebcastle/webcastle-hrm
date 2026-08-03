import type { JobRunStatus } from "@/lib/api"
import { Badge } from "@/components/ui/badge"

// Reuses the plain default/secondary/outline/destructive variant palette
// already used elsewhere (see settings-form.tsx's "Overridden here"/
// "Inherited" badges) rather than introducing a new success/green variant
// just for this one component.
const STATUS_CONFIG: Record<JobRunStatus, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  queued: { label: "Queued", variant: "outline" },
  active: { label: "Active", variant: "secondary" },
  completed: { label: "Completed", variant: "default" },
  failed: { label: "Failed", variant: "destructive" },
}

export function JobStatusBadge({ status }: { status: JobRunStatus }) {
  const config = STATUS_CONFIG[status]
  return <Badge variant={config.variant}>{config.label}</Badge>
}
