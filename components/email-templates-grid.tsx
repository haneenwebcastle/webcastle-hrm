"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { Cake, Briefcase, Trophy, Sparkles, FileEdit, Clock, Mail } from "lucide-react"

import type { EmailTemplate } from "@/lib/api"
import { emailTemplatesListQueryOptions } from "@/lib/queries/email-templates"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { EmailTemplateEditorDialog } from "@/components/email-template-editor-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

const TEMPLATE_CONFIG: Record<
  string,
  {
    icon: React.ComponentType<{ className?: string }>
    colorClass: string
    bgClass: string
  }
> = {
  birthday: {
    icon: Cake,
    colorClass: "text-rose-500 dark:text-rose-400",
    bgClass: "bg-rose-500/10 dark:bg-rose-500/15 border-rose-500/20",
  },
  work_anniversary: {
    icon: Briefcase,
    colorClass: "text-sky-500 dark:text-sky-400",
    bgClass: "bg-sky-500/10 dark:bg-sky-500/15 border-sky-500/20",
  },
  employee_of_month: {
    icon: Trophy,
    colorClass: "text-amber-500 dark:text-amber-400",
    bgClass: "bg-amber-500/10 dark:bg-amber-500/15 border-amber-500/20",
  },
}

const DEFAULT_CONFIG = {
  icon: Mail,
  colorClass: "text-primary",
  bgClass: "bg-primary/10 border-primary/20",
}

function highlightVariables(text: string) {
  if (!text) return null
  const parts = text.split(/(\{\{[a-zA-Z0-9_]+\}\})/g)
  return parts.map((part, index) => {
    if (part.startsWith("{{") && part.endsWith("}}")) {
      return (
        <code
          key={index}
          className="mx-0.5 rounded bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
        >
          {part}
        </code>
      )
    }
    return <span key={index}>{part}</span>
  })
}

function formatUpdatedAt(dateStr: string | null) {
  if (!dateStr) return null
  try {
    const d = new Date(dateStr)
    if (isNaN(d.getTime())) return null
    return `Updated ${d.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`
  } catch {
    return null
  }
}

export function EmailTemplatesGrid({
  companyId: initialCompanyId,
}: {
  // Cookie-derived — see email-templates/page.tsx. Used only until the
  // Zustand store rehydrates (see `companyId` below), same live-switch
  // pattern as employees-table.tsx / job-runs-table.tsx / audit-log-viewer.tsx
  // / email-log-table.tsx. Without this, staying on this page across a
  // company switch would keep reading/writing/test-sending against whatever
  // company was selected when the page first loaded — including saving a
  // template or testing SMTP against the wrong tenant.
  companyId?: string
}) {
  const companyId = useActiveCompanyId(initialCompanyId)
  const { data, isPending, isError, error } = useQuery(emailTemplatesListQueryOptions(companyId))
  const [editing, setEditing] = React.useState<EmailTemplate | null>(null)

  if (isPending) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (isError) {
    return (
      <p className="text-sm text-destructive">
        Failed to load email templates: {error instanceof Error ? error.message : "Unknown error"}
      </p>
    )
  }

  const templates = data ?? []

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {templates.map((template) => {
          const config = TEMPLATE_CONFIG[template.type] || DEFAULT_CONFIG
          const Icon = config.icon

          return (
            <Card
              key={template.type}
              className="relative flex flex-col justify-between border border-border bg-card/45 backdrop-blur-sm shadow-sm"
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-4 mb-1">
                  <div className={cn("flex h-10 w-10 items-center justify-center rounded-2xl border", config.bgClass)}>
                    <Icon className={cn("h-5 w-5", config.colorClass)} />
                  </div>
                  {template.isCustomized ? (
                    <Badge
                      className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400 dark:bg-emerald-500/10 font-semibold px-2.5 py-0.5 flex items-center gap-1.5 text-[11px] shadow-sm"
                    >
                      <span className="relative flex h-1.5 w-1.5">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-emerald-500"></span>
                      </span>
                      Customized
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="bg-muted/50 text-muted-foreground border-border/80 font-medium px-2.5 py-0.5 flex items-center gap-1.5 text-[11px]"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40"></span>
                      Default
                    </Badge>
                  )}
                </div>
                <CardTitle className="font-heading text-lg font-semibold tracking-tight text-foreground mt-2">
                  {template.label}
                </CardTitle>
                <CardDescription className="text-xs text-muted-foreground/90 leading-relaxed mt-1">
                  {template.description}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4 py-0">
                {/* Preview Box */}
                <div className="rounded-xl border border-border/60 bg-muted/20 p-3.5">
                  <div className="flex items-center justify-between mb-2 text-[10px] uppercase font-bold tracking-wider text-muted-foreground/50">
                    <div className="flex items-center gap-1.5">
                      <Mail className="h-3.5 w-3.5 text-muted-foreground/70" />
                      <span>Subject Preview</span>
                    </div>
                    {template.version && (
                      <span className="text-[9px] bg-border/60 px-1.5 py-0.5 rounded text-muted-foreground font-mono font-medium">
                        v{template.version}
                      </span>
                    )}
                  </div>
                  <div className="text-sm font-medium text-foreground leading-relaxed break-words">
                    {highlightVariables(template.subject)}
                  </div>
                </div>

                {/* Variables */}
                <div className="space-y-2">
                  <div className="text-[10px] font-bold text-muted-foreground/50 uppercase tracking-wider">
                    Available Variables
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {template.variables.map((v) => (
                      <Badge
                        key={v.key}
                        variant="outline"
                        className="bg-background/40 font-mono text-[10px] font-medium text-muted-foreground border-border/60 px-2 py-0.5"
                        title={v.description}
                      >
                        {`{{${v.key}}}`}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>

              <CardFooter className="pt-4 flex items-center justify-between gap-4 border-t border-border/40 mt-4">
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground/70 font-medium">
                  <Clock className="h-3.5 w-3.5" />
                  <span>{formatUpdatedAt(template.updatedAt) ?? "Never updated"}</span>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="flex items-center gap-1.5 font-medium border-border/80 shadow-sm"
                  onClick={() => setEditing(template)}
                >
                  <FileEdit className="h-3.5 w-3.5" />
                  Edit Template
                </Button>
              </CardFooter>
            </Card>
          )
        })}
      </div>

      {editing && (
        <EmailTemplateEditorDialog
          template={editing}
          companyId={companyId}
          onOpenChange={(open) => {
            if (!open) setEditing(null)
          }}
        />
      )}
    </>
  )
}
