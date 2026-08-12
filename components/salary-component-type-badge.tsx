import type { SalaryComponentType } from "@/lib/api"
import { Badge } from "@/components/ui/badge"

// Same plain default/secondary/outline/destructive palette as
// job-status-badge.tsx — earning is the "positive" default variant,
// deduction the muted secondary one, rather than inventing a new
// success/danger color pair just for this one component.
const TYPE_CONFIG: Record<SalaryComponentType, { label: string; variant: "default" | "secondary" }> = {
  earning: { label: "Earning", variant: "default" },
  deduction: { label: "Deduction", variant: "secondary" },
}

export function SalaryComponentTypeBadge({ type }: { type: SalaryComponentType }) {
  const config = TYPE_CONFIG[type]
  return <Badge variant={config.variant}>{config.label}</Badge>
}
