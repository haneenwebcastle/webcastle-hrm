import * as React from "react"

/**
 * Debounces a fast-changing value (typically every keystroke) so an effect
 * keyed off it — firing a server search request, pushing a URL param — only
 * runs once the value has settled for `delayMs`, instead of once per
 * keystroke. Generic and UI-agnostic on purpose: components/search-input.tsx
 * is the only consumer today, but this has no dependency on it.
 */
export function useDebouncedValue<T>(value: T, delayMs = 350): T {
  const [debounced, setDebounced] = React.useState(value)

  React.useEffect(() => {
    const timeout = setTimeout(() => setDebounced(value), delayMs)
    return () => clearTimeout(timeout)
  }, [value, delayMs])

  return debounced
}
