"use client"

import * as React from "react"
import { MailPlusIcon } from "lucide-react"

import { ComposeMailDialog } from "@/components/compose-mail-dialog"
import { useActiveCompanyId } from "@/hooks/use-active-company-id"
import { Button } from "@/components/ui/button"

export function MailComposeSection({ initialCompanyId }: { initialCompanyId?: string }) {
  const [dialogOpen, setDialogOpen] = React.useState(false)

  const companyId = useActiveCompanyId(initialCompanyId)

  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border p-6">
      <MailPlusIcon className="size-6 text-muted-foreground" />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">Compose a new message</p>
        <p className="text-sm text-muted-foreground">
          Target specific employees, a department, an employee group, or the whole company.
        </p>
      </div>
      <Button size="sm" onClick={() => setDialogOpen(true)}>
        Compose Mail
      </Button>

      {dialogOpen && <ComposeMailDialog companyId={companyId} onOpenChange={setDialogOpen} />}
    </div>
  )
}
