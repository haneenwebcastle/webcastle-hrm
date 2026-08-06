"use client"

import * as React from "react"
import Script from "next/script"
import { toast } from "sonner"
import { Loader2Icon } from "lucide-react"
import { useCompanyContextStore } from "@/lib/stores/company-context-store"

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: { credential: string }) => void
            ux_mode?: "popup" | "redirect"
          }) => void
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: "standard" | "icon"
              theme?: "outline" | "filled_blue" | "filled_black"
              size?: "large" | "medium" | "small"
              shape?: "rectangular" | "pill" | "circle" | "square"
              text?: "signin_with" | "signup_with" | "continue_with" | "signin"
              width?: number
            }
          ) => void
        }
      }
    }
  }
}

const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID

export function GoogleSignInButton() {
  const buttonHostRef = React.useRef<HTMLDivElement>(null)
  const [isSubmitting, setIsSubmitting] = React.useState(false)

  const handleCredential = React.useCallback(
    (response: { credential: string }) => {
      setIsSubmitting(true)

      fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken: response.credential }),
      })
        .then(async (res) => {
          const body = (await res.json().catch(() => null)) as {
            message?: string
            user?: { companyId: string | null }
          } | null

          if (!res.ok) {
            throw new Error(body?.message ?? "Google sign-in failed")
          }

          // Point the sidebar switcher at *this* account's own company
          // instead of leaving whatever was last selected. Both the Zustand
          // store and its cookie mirror persist per *browser*, not per
          // account, so without this a second employee signing in on the
          // same machine/browser would inherit the previous session's
          // selection — including, confusingly, a company that isn't even
          // one of theirs. Using the login response's own `companyId`
          // (already correctly set for domain-matched auto-assignment, see
          // auth.service.ts's loginWithGoogle) keeps that first-time
          // auto-scoping behavior intact; `null` (a Super Admin with no
          // domain match) still correctly falls back to "All Companies"
          // rather than carrying over someone else's selection.
          useCompanyContextStore
            .getState()
            .setSelectedCompanyId(body?.user?.companyId ?? null)
          window.location.href = "/dashboard"
        })
        .catch((error: unknown) => {
          toast.error(
            error instanceof Error ? error.message : "Google sign-in failed"
          )
          setIsSubmitting(false)
        })
    },
    []
  )

  const handleScriptLoad = React.useCallback(() => {
    if (!GOOGLE_CLIENT_ID || !window.google || !buttonHostRef.current) return

    window.google.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: handleCredential,
      ux_mode: "popup",
    })

    window.google.accounts.id.renderButton(buttonHostRef.current, {
      type: "standard",
      theme: "filled_black",
      size: "large",
      shape: "rectangular",
      text: "signin_with",
      width: 320,
    })
  }, [handleCredential])

  return (
    <div className="relative flex w-full max-w-[340px] flex-col items-center gap-3">
      {/* Custom styled dark button exact match with reference UI */}
      <div className="relative flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-[#18181b] px-4 text-white font-medium shadow-md transition-all hover:bg-[#242428] active:scale-[0.99] cursor-pointer">
        <svg className="size-5 shrink-0" viewBox="0 0 24 24">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
          />
        </svg>
        <span className="text-sm font-semibold text-white tracking-wide">
          Sign in with Google
        </span>

        {/* Overlay Google Identity Services native button for seamless GIS click */}
        {GOOGLE_CLIENT_ID && (
          <div
            ref={buttonHostRef}
            className="absolute inset-0 z-10 opacity-0 cursor-pointer overflow-hidden rounded-xl [&_iframe]:!w-full [&_iframe]:!h-full [&_iframe]:!scale-110"
          />
        )}
      </div>

      {GOOGLE_CLIENT_ID && (
        <Script
          src="https://accounts.google.com/gsi/client"
          strategy="afterInteractive"
          onLoad={handleScriptLoad}
        />
      )}

      {!GOOGLE_CLIENT_ID && (
        <span className="text-[11px] text-muted-foreground/60 text-center">
          (Set NEXT_PUBLIC_GOOGLE_CLIENT_ID in .env.local to enable live auth)
        </span>
      )}

      {isSubmitting && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <Loader2Icon className="size-4 animate-spin" />
          Signing you in…
        </p>
      )}
    </div>
  )
}


