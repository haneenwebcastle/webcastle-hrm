"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"

// next-themes renders its own inline <script> (inside NextThemesProvider)
// to set the theme class before hydration and avoid a flash of the wrong
// theme — that script only ever needs to run once, during the initial
// server-rendered HTML, and it does. But React 19's dev-only renderer now
// warns on *any* <script> tag found inside a component tree, since a script
// rendered by a client re-render never executes. That's a real, currently
// unfixed upstream issue (next-themes hasn't shipped a release addressing
// it — see github.com/pacocoursey/next-themes issues #337, #385, #387) with
// no functional impact: no flash, no hydration mismatch, nothing breaks in
// production (this warning doesn't appear in prod builds at all). Silencing
// just this one known-benign dev message, rather than the noisier
// alternative of disabling all console.error output in dev.
if (typeof window !== "undefined" && process.env.NODE_ENV !== "production") {
  const w = window as typeof window & { __nextThemesScriptWarningPatched?: boolean }
  if (!w.__nextThemesScriptWarningPatched) {
    w.__nextThemesScriptWarningPatched = true
    const originalConsoleError = console.error
    console.error = (...args: Parameters<typeof console.error>) => {
      if (
        typeof args[0] === "string" &&
        args[0].includes("Encountered a script tag while rendering React component")
      ) {
        return
      }
      originalConsoleError(...args)
    }
  }
}

function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      <ThemeHotkey />
      {children}
    </NextThemesProvider>
  )
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  )
}

function ThemeHotkey() {
  const { resolvedTheme, setTheme } = useTheme()

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat) {
        return
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      // event.key can be undefined for some synthetic/browser-injected
      // keydown events (observed here from Chrome's password-manager
      // autofill interaction on the login form) — guard rather than crash.
      if (!event.key || event.key.toLowerCase() !== "d") {
        return
      }

      if (isTypingTarget(event.target)) {
        return
      }

      setTheme(resolvedTheme === "dark" ? "light" : "dark")
    }

    window.addEventListener("keydown", onKeyDown)

    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [resolvedTheme, setTheme])

  return null
}

export { ThemeProvider }
