"use client"

import * as React from "react"
import { Loader2Icon } from "lucide-react"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/**
 * Email/password sign-in and sign-up, meant primarily for testing —
 * Google was the only sign-in path wired into /login before this, which
 * made it impossible to test domain-based company auto-join
 * (Company.emailDomain — see auth.service.ts's register/loginWithGoogle)
 * with anything other than a real Google account on that exact domain.
 * With this, any made-up address at a registered domain (e.g.
 * someone@webcastle.in, someone@zoople.in) works immediately — no working
 * inbox required, since there's no email verification step in this app.
 */
export function PasswordAuthForm() {
  const [mode, setMode] = React.useState<"login" | "signup">("login")
  const [email, setEmail] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [name, setName] = React.useState("")
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setIsSubmitting(true)

    try {
      const res = await fetch(mode === "login" ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          mode === "login"
            ? { email: email.trim().toLowerCase(), password }
            : { email: email.trim().toLowerCase(), password, name: name.trim() }
        ),
      })
      const body = (await res.json().catch(() => null)) as {
        message?: string
        user?: { companyId: string | null }
      } | null

      if (!res.ok) {
        throw new Error(body?.message ?? (mode === "login" ? "Login failed" : "Registration failed"))
      }

      // Same cross-account leakage fix as google-sign-in-button.tsx — point
      // the sidebar switcher at *this* account's own company rather than
      // whatever was last selected on this browser.
      useCompanyContextStore.getState().setSelectedCompanyId(body?.user?.companyId ?? null)
      window.location.href = "/dashboard"
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong")
      setIsSubmitting(false)
    }
  }

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="flex w-full max-w-[340px] flex-col gap-3">
      {mode === "signup" && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="auth-name" className="text-white/70">
            Name
          </Label>
          <Input
            id="auth-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="border-white/10 bg-white/5 text-white"
          />
        </div>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="auth-email" className="text-white/70">
          Email
        </Label>
        <Input
          id="auth-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="border-white/10 bg-white/5 text-white"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="auth-password" className="text-white/70">
          Password
        </Label>
        <Input
          id="auth-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={mode === "signup" ? 8 : undefined}
          className="border-white/10 bg-white/5 text-white"
        />
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <Button type="submit" disabled={isSubmitting} className="w-full">
        {isSubmitting ? (
          <span className="flex items-center gap-2">
            <Loader2Icon className="size-4 animate-spin" />
            {mode === "login" ? "Signing in…" : "Creating account…"}
          </span>
        ) : mode === "login" ? (
          "Sign in"
        ) : (
          "Create account"
        )}
      </Button>
      <button
        type="button"
        onClick={() => {
          setMode(mode === "login" ? "signup" : "login")
          setError(null)
        }}
        className="text-center text-xs text-white/40 hover:text-white/60"
      >
        {mode === "login" ? "Need a test account? Create one" : "Already have an account? Sign in"}
      </button>
    </form>
  )
}
