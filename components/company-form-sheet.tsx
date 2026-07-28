"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type { Company } from "@/lib/api"
import { createCompanyAction, updateCompanyAction } from "@/app/dashboard/companies/actions"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Textarea } from "@/components/ui/textarea"

const ALLOWED_LOGO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/svg+xml"]
const MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024

interface CompanyFormSheetProps {
  mode: "create" | "edit"
  company?: Company
  onOpenChange: (open: boolean) => void
}

export function CompanyFormSheet({ mode, company, onOpenChange }: CompanyFormSheetProps) {
  const router = useRouter()
  const [name, setName] = React.useState(company?.name ?? "")
  const [address, setAddress] = React.useState(company?.address ?? "")
  const [prefix, setPrefix] = React.useState(company?.prefix ?? "")
  const [logoFile, setLogoFile] = React.useState<File | null>(null)
  const [logoPreview, setLogoPreview] = React.useState<string | null>(company?.logoUrl ?? null)
  const [fieldError, setFieldError] = React.useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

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
    setFieldError(null)

    const form = new FormData()
    form.set("name", name.trim())
    form.set("address", address.trim())
    form.set("prefix", prefix.trim().toUpperCase())
    if (logoFile) form.set("logo", logoFile)

    setIsSubmitting(true)
    const result =
      mode === "create"
        ? await createCompanyAction(form)
        : await updateCompanyAction(company?.id ?? "", form)
    setIsSubmitting(false)

    if ("error" in result) {
      toast.error(result.error)
      return
    }

    toast.success(mode === "create" ? "Company created" : "Company updated")
    router.refresh()
    onOpenChange(false)
  }

  return (
    <Sheet open onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{mode === "create" ? "Add Company" : "Edit Company"}</SheetTitle>
          <SheetDescription>
            {mode === "create"
              ? "Companies are managed by superadmins only."
              : `Editing ${company?.name}.`}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-1 flex-col gap-4 overflow-y-auto px-6">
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
        <SheetFooter>
          <Button onClick={(e) => void handleSubmit(e)} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
