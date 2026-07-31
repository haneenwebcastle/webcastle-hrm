"use client"

import { SettingsForm } from "@/components/settings-form"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

export interface SettingsModuleTab {
  key: string
  label: string
  canEdit: boolean
}

/**
 * Client wrapper around Tabs (base-ui's Tabs needs client interactivity) —
 * the actual per-module permission decisions (which tabs exist, canEdit)
 * are made server-side in page.tsx and passed down as plain props, same
 * "server decides access, client just renders what it's given" split as
 * every other permission-gated page in this app.
 */
export function SettingsTabs({
  modules,
  initialCompanyId,
}: {
  modules: SettingsModuleTab[]
  // Super Admin only — see settings/page.tsx. Undefined for every other
  // actor, whose own company is resolved server-side regardless.
  initialCompanyId?: string
}) {
  if (modules.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        You don&apos;t have access to any settings module yet.
      </p>
    )
  }

  return (
    <Tabs defaultValue={modules[0].key} className="w-full">
      <TabsList>
        {modules.map((m) => (
          <TabsTrigger key={m.key} value={m.key}>
            {m.label}
          </TabsTrigger>
        ))}
      </TabsList>
      {modules.map((m) => (
        <TabsContent key={m.key} value={m.key} className="pt-6">
          {m.key === "base_settings" ? (
            <p className="text-sm text-muted-foreground">
              Base Settings (Department, Shift, Work Type, and other master-data lists) is a
              separate, upcoming module — it manages records with their own identity, not named
              values, so it gets its own CRUD screens instead of this generic form. Not built yet.
            </p>
          ) : (
            <SettingsForm module={m.key} canEdit={m.canEdit} initialCompanyId={initialCompanyId} />
          )}
        </TabsContent>
      ))}
    </Tabs>
  )
}
