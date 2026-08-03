"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { EmailTemplate } from "@/lib/api"
import {
  testSendEmailTemplateAction,
  updateEmailTemplateAction,
} from "@/app/dashboard/email-templates/actions"
import { emailTemplateKeys } from "@/lib/queries/email-templates"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

// Mirrors apis/src/utils/template-engine.ts's renderTemplate exactly (same
// {{key}} pattern, same HTML-escaping) so the live preview shown while
// typing matches what the server will actually render — without a round
// trip per keystroke. The server remains the source of truth for the
// *saved* template; this is purely a client-side preview of the draft.
const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}
const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch])

const SAMPLE_VALUES: Record<string, string> = {
  employeeName: "Jane Doe",
  companyName: "Acme Inc.",
  yearsOfService: "3",
  citation: "For consistently going above and beyond this quarter.",
}

function renderDraft(template: string): string {
  return template.replace(
    /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
    (match, key: string) =>
      key in SAMPLE_VALUES ? escapeHtml(SAMPLE_VALUES[key]) : match
  )
}

export function EmailTemplateEditorDialog({
  template,
  companyId,
  onOpenChange,
}: {
  template: EmailTemplate
  companyId?: string
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const [subject, setSubject] = React.useState(template.subject)
  const [bodyHtml, setBodyHtml] = React.useState(template.bodyHtml)
  const [testTo, setTestTo] = React.useState("")
  const [testResult, setTestResult] = React.useState<{
    status: "sent" | "failed"
    error: string | null
  } | null>(null)
  const saveMutation = useMutation({
    mutationFn: () =>
      updateEmailTemplateAction(
        template.type,
        { subject, bodyHtml },
        companyId
      ),
  })

  // Sends whatever is currently typed (subject/bodyHtml), not the saved row —
  // see email-template.service.ts's testSendEmailTemplate `draft` param.
  // Nothing here is persisted; testing no longer requires a Save first.
  const testSendMutation = useMutation({
    mutationFn: () =>
      testSendEmailTemplateAction(template.type, testTo, companyId, {
        subject,
        bodyHtml,
      }),
  })

  const handleSave = async () => {
    if (!subject.trim() || !bodyHtml.trim()) {
      toast.error("Subject and body are required")
      return
    }
    try {
      const result = await saveMutation.mutateAsync()
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      if (result.template.unknownPlaceholders.length > 0) {
        toast.success(
          `Saved — note: {{${result.template.unknownPlaceholders.join("}}, {{")}}} won't be replaced with anything`,
          { duration: 6000 }
        )
      } else {
        toast.success("Template saved")
      }
      await queryClient.invalidateQueries({ queryKey: emailTemplateKeys.all })
      // Matches every other form-in-a-dialog in this app (e.g.
      // department-form-dialog.tsx) — close on a successful save instead of
      // leaving the dialog open. Re-open it (Edit) if you also want to send
      // a test of what you just saved.
      onOpenChange(false)
    } catch (error) {
      // Anything that throws instead of resolving to {error} — a dropped
      // session, a network failure, an unexpected response shape — used to
      // fail silently here with no toast at all. Surfacing it, even
      // generically, beats the save looking like it worked when it didn't.
      toast.error(
        error instanceof Error
          ? error.message
          : "Something went wrong while saving"
      )
    }
  }

  const handleTestSend = async () => {
    if (!testTo.trim()) {
      toast.error("Enter an email address to send the test to")
      return
    }
    try {
      const result = await testSendMutation.mutateAsync()
      // Discriminate on "status", not "error" — a *successful* send still
      // returns `{ status: "sent", error: null }`, which also satisfies
      // `"error" in result` (the key exists, it's just null). Checking for
      // "error" here was matching every successful send too, taking this
      // branch with `result.error` = null and firing a blank toast.error(null)
      // instead of ever reaching the toast.success below.
      if (!("status" in result)) {
        toast.error(result.error)
        return
      }
      setTestResult(result)
      if (result.status === "sent")
        toast.success(`Test email sent to ${testTo}`)
      else toast.error(`Test email failed: ${result.error}`)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Something went wrong while sending the test email"
      )
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{template.label}</DialogTitle>
          <DialogDescription>{template.description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-1 scrollbar-thin flex-col gap-4 overflow-y-auto px-6 pb-6">
          <div className="flex flex-wrap gap-1.5">
            {template.variables.map((v) => (
              <Badge key={v.key} variant="outline" title={v.description}>
                {`{{${v.key}}}`}
              </Badge>
            ))}
          </div>

          <div className="flex flex-col gap-3">
            <Label htmlFor="template-subject">Subject</Label>
            <Input
              id="template-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <Label htmlFor="template-body">Body (HTML)</Label>
              <Textarea
                id="template-body"
                value={bodyHtml}
                onChange={(e) => setBodyHtml(e.target.value)}
                rows={14}
                className="font-mono text-xs"
              />
            </div>
            <div className="flex flex-col gap-3">
              <Label>Preview (sample data)</Label>
              <div className="rounded-md border p-3">
                <p className="mb-2 text-sm font-medium">
                  {renderDraft(subject)}
                </p>
                <div
                  className="prose prose-sm max-w-none text-sm"
                  // Deliberately dangerouslySetInnerHTML: the *body itself*
                  // is authored by this admin (trusted at this permission
                  // level); renderDraft only substitutes fixed sample
                  // values that are HTML-escaped before insertion, same
                  // trust boundary as the server's renderTemplate.
                  dangerouslySetInnerHTML={{ __html: renderDraft(bodyHtml) }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 rounded-md border p-3">
            <Label htmlFor="template-test-to">Send a test email</Label>
            <div className="flex gap-2">
              <Input
                id="template-test-to"
                type="email"
                placeholder="you@company.com"
                value={testTo}
                onChange={(e) => setTestTo(e.target.value)}
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => void handleTestSend()}
                disabled={testSendMutation.isPending}
              >
                {testSendMutation.isPending ? "Sending…" : "Send test"}
              </Button>
            </div>
            {testResult && (
              <p
                className={`text-xs ${testResult.status === "sent" ? "text-muted-foreground" : "text-destructive"}`}
              >
                {testResult.status === "sent"
                  ? "Test email sent."
                  : `Failed: ${testResult.error}`}
              </p>
            )}
          </div>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
          <Button
            onClick={() => void handleSave()}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
