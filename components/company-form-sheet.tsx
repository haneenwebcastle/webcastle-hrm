"use client"

import * as React from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import type { Company } from "@/lib/api"
import { createCompanyAction, updateCompanyAction } from "@/app/dashboard/companies/actions"
import { companyKeys } from "@/lib/queries/companies"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"

const ALLOWED_LOGO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"]
const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024
// Mirrors apis/src/modules/company/company.schema.ts's DOMAIN_REGEX — kept
// in sync manually since frontend and backend are separate packages here.
// This is just a fast-feedback client-side check; the backend re-validates
// regardless, so a mismatch here can only ever be "form let something
// through that the API then rejects," never a security gap.
const DOMAIN_REGEX = /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i

interface CompanyFormSheetProps {
  mode: "create" | "edit"
  company?: Company
  onOpenChange: (open: boolean) => void
}

export function CompanyFormSheet({ mode, company, onOpenChange }: CompanyFormSheetProps) {
  const queryClient = useQueryClient()
  const [name, setName] = React.useState(company?.name ?? "")
  const [address, setAddress] = React.useState(company?.address ?? "")
  const [prefix, setPrefix] = React.useState(company?.prefix ?? "")
  const [emailDomain, setEmailDomain] = React.useState(company?.emailDomain ?? "")
  const [logoFile, setLogoFile] = React.useState<File | null>(null)
  const [logoPreview, setLogoPreview] = React.useState<string | null>(company?.logoUrl ?? null)
  const [fieldError, setFieldError] = React.useState<string | null>(null)

  const createMutation = useMutation({ mutationFn: createCompanyAction })
  const updateMutation = useMutation({
    mutationFn: (form: FormData) => updateCompanyAction(company?.id ?? "", form),
  })
  const isSubmitting = createMutation.isPending || updateMutation.isPending
  // `isSubmitting` only reflects reality once React has re-rendered after
  // the first click — a fast double-click (or an Enter-key submit landing
  // right on top of a mouse click) can fire two requests before that render
  // happens. A plain ref, checked synchronously before any async work
  // starts, closes that gap outright: the second call sees it's already
  // true and bails immediately, regardless of render timing. Surfaced by a
  // real case — a company got created successfully on the first click, but
  // the near-simultaneous second click's "prefix already exists" error was
  // what the user actually saw, making a successful save look like a
  // failure.
  const isSubmittingRef = React.useRef(false)

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) {
      setLogoFile(null)
      setLogoPreview(company?.logoUrl ?? null)
      return
    }
    if (!ALLOWED_LOGO_TYPES.includes(file.type)) {
      setFieldError("Logo must be a JPG, PNG, WEBP, or SVG image")
      e.target.value = ""
      return
    }
    if (file.size > MAX_LOGO_SIZE_BYTES) {
      setFieldError("Logo must be smaller than 2MB")
      e.target.value = ""
      return
    }
    setFieldError(null)
    setLogoFile(file)
    setLogoPreview(URL.createObjectURL(file))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (isSubmittingRef.current) {
      // If you ever see this in the console, the guard IS catching a second
      // call — meaning the browser really did fire handleSubmit twice (stale
      // JS bundle from before a hot-reload, or a genuine double click). If
      // the "already exists" bug happens WITHOUT this ever logging, the
      // duplicate call isn't coming from this handler at all.
      console.warn("[CompanyFormSheet] Duplicate submit blocked")
      return
    }
    isSubmittingRef.current = true
    try {
      await submit()
    } finally {
      isSubmittingRef.current = false
    }
  }

  const submit = async () => {
    if (name.trim().length < 2) {
      setFieldError("Name must be at least 2 characters")
      return
    }
    if (!address.trim()) {
      setFieldError("Address is required")
      return
    }
    if (!/^[a-zA-Z0-9]{2,8}$/.test(prefix.trim())) {
      setFieldError("Prefix must be 2-8 alphanumeric characters")
      return
    }
    const trimmedDomain = emailDomain.trim().toLowerCase()
    if (trimmedDomain && !DOMAIN_REGEX.test(trimmedDomain)) {
      setFieldError("Email domain must be a valid domain, e.g. example.com")
      return
    }
    setFieldError(null)

    const form = new FormData()
    form.set("name", name.trim())
    form.set("address", address.trim())
    form.set("prefix", prefix.trim().toUpperCase())
    // Always sent, even empty — an empty string tells the backend to clear
    // a previously-set domain (see company.schema.ts's null-to-clear
    // semantics), same convention as every other field here.
    form.set("emailDomain", trimmedDomain)
    if (logoFile) form.set("logo", logoFile)

    const result =
      mode === "create" ? await createMutation.mutateAsync(form) : await updateMutation.mutateAsync(form)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? "Company created" : "Company updated")
    await queryClient.invalidateQueries({ queryKey: companyKeys.all })
    onOpenChange(false)
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{mode === "create" ? "Add Company" : "Edit Company"}</DialogTitle>
          <DialogDescription>
            {mode === "create"
              ? "Companies are managed by superadmins only."
              : `Editing ${company?.name}.`}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="scrollbar-thin flex flex-1 flex-col gap-4 overflow-y-auto px-6 pb-6">
          <div className="flex flex-col gap-3">
            <Label htmlFor="company-name">Name</Label>
            <Input id="company-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="company-address">Address</Label>
            <Textarea
              id="company-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="company-prefix">Prefix</Label>
            <Input
              id="company-prefix"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value.toUpperCase())}
              maxLength={8}
              required
            />
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="company-email-domain">
              Email domain (optional)
            </Label>
            <Input
              id="company-email-domain"
              placeholder="example.com"
              value={emailDomain}
              onChange={(e) => setEmailDomain(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              A Google sign-in from this domain automatically joins this company. Leave empty to
              only add users here manually.
            </p>
          </div>
          <div className="flex flex-col gap-3">
            <Label htmlFor="company-logo">
              Logo (optional{mode === "edit" && " — leave empty to keep current"})
            </Label>
            <div className="flex items-center gap-3">
              {logoPreview && (
                <Avatar size="lg">
                  <AvatarImage src={logoPreview} alt="Logo preview" />
                  <AvatarFallback>{name.slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
              )}
              <Input
                id="company-logo"
                type="file"
                accept={ALLOWED_LOGO_TYPES.join(",")}
                onChange={handleFileChange}
              />
            </div>
          </div>
          {fieldError && <p className="text-sm text-destructive">{fieldError}</p>}
        </form>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Cancel</DialogClose>
          <Button
            type="button"
            onClick={(e) => {
              // Belt-and-suspenders: disable the button in the DOM the
              // instant it's clicked, not just via React state (which needs
              // a re-render to take effect). Capture the node now — React
              // nulls out e.currentTarget once the handler returns, so it
              // can't be read later inside the .finally() below.
              const btn = e.currentTarget
              btn.disabled = true
              void handleSubmit(e).finally(() => {
                btn.disabled = isSubmitting
              })
            }}
            disabled={isSubmitting}
          >
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
