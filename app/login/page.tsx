import Image from "next/image"
import { redirect } from "next/navigation"
import { GoogleSignInButton } from "@/components/google-sign-in-button"
import { PasswordAuthForm } from "@/components/password-auth-form"
import { getCurrentUser } from "@/lib/session"

export default async function LoginPage() {
  // Already signed in (valid session cookie) — no reason to show the
  // button again. Mirrors the redirect middleware.ts does for /login.
  const user = await getCurrentUser()
  if (user) {
    redirect("/dashboard")
  }

  return (
    <div className="relative flex min-h-svh flex-col items-center justify-center overflow-hidden bg-[#0a0a0c] p-6 selection:bg-emerald-500/30">
      {/* Deep green ambient lighting background glow matching reference image */}
      <div className="pointer-events-none absolute -bottom-36 -left-36 -z-10 size-[650px] rounded-full bg-emerald-950/40 blur-[150px]" />
      <div className="pointer-events-none absolute -top-36 -right-36 -z-10 size-[650px] rounded-full bg-emerald-900/25 blur-[150px]" />
      <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(circle_at_center,rgba(0,0,0,0)_0%,rgba(0,0,0,0.85)_100%)]" />

      {/* Main card matching reference UI container */}
      <div className="flex w-full max-w-[400px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#0d0d0f]/90 px-8 py-8 shadow-2xl backdrop-blur-xl">
        {/* Logo directly on card without background or filters */}
        <div className="flex items-center justify-center">
          <Image
            src="/webcastle-logo.png"
            alt="Web Castle Logo"
            width={160}
            height={160}
            className="h-28 w-auto object-contain"
            priority
          />
        </div>

        {/* Header Title */}
        <h1 className="mb-4 text-center text-lg font-semibold tracking-tight text-white/90 md:text-xl">
          Web Castle HRM
        </h1>

        {/* Google Sign In Button */}
        <GoogleSignInButton />

        <div className="my-4 flex w-full max-w-[340px] items-center gap-3">
          <div className="h-px flex-1 bg-white/10" />
          <span className="text-xs text-white/30">or</span>
          <div className="h-px flex-1 bg-white/10" />
        </div>

        {/* Email/password — mainly for testing (e.g. domain-based company
            auto-join with a disposable @yourcompany.com address, no real
            Google account needed) */}
        <PasswordAuthForm />

        {/* Authorized Notice */}
        <p className="mt-4 text-center text-xs font-normal text-white/40">
          Authorized administrative access only.
        </p>
      </div>
    </div>
  )
}


