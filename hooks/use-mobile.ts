import * as React from "react"

const MOBILE_BREAKPOINT = 768

export function useIsMobile() {
  // Computed once in the initializer (which still runs safely under SSR —
  // `typeof window` guards it) instead of via a separate synchronous
  // setState call inside the effect body below — that extra call is what
  // react-hooks/set-state-in-effect flagged. The effect now only calls
  // setState from the "change" callback, which is the supported "subscribe
  // to an external system" shape (https://react.dev/learn/you-might-not-need-an-effect).
  const [isMobile, setIsMobile] = React.useState<boolean>(() =>
    typeof window !== "undefined" ? window.innerWidth < MOBILE_BREAKPOINT : false
  )

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px)`)
    const onChange = () => {
      setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    }
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
  }, [])

  return isMobile
}
