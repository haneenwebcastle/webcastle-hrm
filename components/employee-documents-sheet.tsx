"use client"

import * as React from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { DownloadIcon, TrashIcon } from "lucide-react"

import type { CompanyMembershipWithEmployee, DocumentCategory } from "@/lib/api"
import {
  deleteEmployeeDocumentAction,
  uploadEmployeeDocumentAction,
} from "@/app/dashboard/employees/actions"
import { employeeDocumentKeys, employeeDocumentsListQueryOptions } from "@/lib/queries/employee-documents"
import { useConfirm } from "@/components/providers/confirm-provider"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

// Mirrors apis/src/middlewares/upload.middleware.ts's ALLOWED_DOCUMENT_MIME_TYPES
// / MAX_DOCUMENT_SIZE_BYTES exactly — client-side validation is purely a
// faster/friendlier rejection than round-tripping to the server for the
// same 400, the server-side check is what's actually load-bearing.
const ALLOWED_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]
const MAX_SIZE_BYTES = 10 * 1024 * 1024

const CATEGORY_OPTIONS: { value: DocumentCategory; label: string }[] = [
  { value: "id_proof", label: "ID Proof" },
  { value: "resume", label: "Resume" },
  { value: "offer_letter", label: "Offer Letter" },
  { value: "contract", label: "Contract" },
  { value: "certificate", label: "Certificate" },
  { value: "other", label: "Other" },
]

const CATEGORY_LABELS: Record<DocumentCategory, string> = Object.fromEntries(
  CATEGORY_OPTIONS.map((o) => [o.value, o.label])
) as Record<DocumentCategory, string>

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function EmployeeDocumentsSheet({
  membership,
  companyId,
  canUpload,
  canDelete,
  onOpenChange,
}: {
  membership: CompanyMembershipWithEmployee
  companyId?: string
  canUpload: boolean
  canDelete: boolean
  onOpenChange: (open: boolean) => void
}) {
  const queryClient = useQueryClient()
  const confirm = useConfirm()
  const [category, setCategory] = React.useState<DocumentCategory>("other")
  const [file, setFile] = React.useState<File | null>(null)
  const fileInputRef = React.useRef<HTMLInputElement>(null)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const { data: documents = [], isLoading } = useQuery(
    employeeDocumentsListQueryOptions(membership.employeeId, companyId)
  )

  const uploadMutation = useMutation({
    mutationFn: (form: FormData) => uploadEmployeeDocumentAction(form, companyId),
  })
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteEmployeeDocumentAction(id, companyId),
  })

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: employeeDocumentKeys.list(membership.employeeId, companyId),
    })

  const handleUpload = async () => {
    setFieldError(null)
    if (!file) {
      setFieldError("Choose a file to upload")
      return
    }
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      setFieldError("Documents must be a PDF, JPG, PNG, DOC, or DOCX file")
      return
    }
    if (file.size > MAX_SIZE_BYTES) {
      setFieldError("Document must be smaller than 10MB")
      return
    }

    const form = new FormData()
    form.set("employeeId", membership.employeeId)
    form.set("category", category)
    form.set("file", file)

    const result = await uploadMutation.mutateAsync(form)
    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success("Document uploaded")
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
    await invalidate()
  }

  const handleDelete = async (id: string, name: string) => {
    const confirmed = await confirm({
      title: `Delete "${name}"?`,
      description: "This removes the file permanently. This can't be undone.",
      confirmLabel: "Delete",
      variant: "destructive",
    })
    if (!confirmed) return

    const result = await deleteMutation.mutateAsync(id)
    if ("error" in result) {
      toast.error(result.error)
      return
    }
    toast.success("Document deleted")
    await invalidate()
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Documents — {membership.employeeName}</DialogTitle>
          <DialogDescription>
            Resume, ID proof, offer letter, contract, or certificate files for this employee.
          </DialogDescription>
        </DialogHeader>
        <div className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          {canUpload && (
            <div className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <Label>Category</Label>
                  <Select
                    value={category}
                    onValueChange={(value) => setCategory(value as DocumentCategory)}
                    items={CATEGORY_OPTIONS}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_OPTIONS.map((o) => (
                        <SelectItem key={o.value} value={o.value}>
                          {o.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="document-file">File</Label>
                  <input
                    ref={fileInputRef}
                    id="document-file"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,.doc,.docx"
                    onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    className="text-sm file:mr-2 file:rounded-md file:border-0 file:bg-secondary file:px-2 file:py-1 file:text-sm"
                  />
                </div>
              </div>
              {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
              <Button
                type="button"
                size="sm"
                className="self-end"
                onClick={() => void handleUpload()}
                disabled={uploadMutation.isPending || !file}
              >
                {uploadMutation.isPending ? "Uploading…" : "Upload"}
              </Button>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {isLoading && <p className="text-sm text-muted-foreground">Loading documents…</p>}
            {!isLoading && documents.length === 0 && (
              <p className="text-sm text-muted-foreground">No documents uploaded yet.</p>
            )}
            {documents.map((doc) => (
              <div
                key={doc.id}
                className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{doc.originalFileName}</span>
                  <span className="text-xs text-muted-foreground">
                    {CATEGORY_LABELS[doc.category]} · {formatFileSize(doc.sizeBytes)} ·{" "}
                    {new Date(doc.createdAt).toLocaleDateString()}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button variant="ghost" size="icon" nativeButton={false} render={
                    <a
                      href={`/api/employee-documents/${doc.id}/download${companyId ? `?companyId=${companyId}` : ""}`}
                    />
                  }>
                    <DownloadIcon />
                    <span className="sr-only">Download</span>
                  </Button>
                  {canDelete && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      onClick={() => void handleDelete(doc.id, doc.originalFileName)}
                      disabled={deleteMutation.isPending}
                    >
                      <TrashIcon />
                      <span className="sr-only">Delete</span>
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
