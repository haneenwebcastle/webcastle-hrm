"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { SearchIcon } from "lucide-react"

import { useDebouncedValue } from "@/hooks/use-debounced-value"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

type UrlModeProps = {
  mode?: "url"
  // Server-rendered searchParams value for this page's very first paint —
  // same "trust the server prop until the client takes over" convention
  // used elsewhere in this app (see lib/company-cookie.ts) so the input
  // doesn't flash empty-then-populated on load.
  initialValue?: string
  // Defaults to "search" — every management page's list query already reads
  // this same param name (see companiesListQueryOptions/membershipsListQueryOptions
  // /rolesListQueryOptions). Override only if a page needs more than one
  // independent search box.
  paramKey?: string
}

type ValueModeProps = {
  mode: "value"
  value: string
  onChange: (value: string) => void
}

type SearchInputProps = (UrlModeProps | ValueModeProps) & {
  placeholder?: string
  className?: string
  debounceMs?: number
  "aria-label"?: string
}

/**
 * One search box, used everywhere a management page needs one (Companies,
 * Employees, Roles, Permissions, ...) instead of every table hand-rolling its
 * own <form> + explicit "Search" button. Debounces locally as the user
 * types, then either:
 *
 *  - "url" mode (default): pushes the debounced value into this page's
 *    `?search=` query param via `router.replace` (no history spam per
 *    keystroke, unlike `router.push`). The page's TanStack Query
 *    `listParams` already reads that same param and forwards it to the
 *    API's `search` filter — this is what makes the search "server-driven"
 *    for Companies/Employees/Roles without this component knowing anything
 *    about queries. Also clears `page` on every change so a new search
 *    always lands back on page 1.
 *
 *  - "value" mode: fully controlled, for a page whose entire dataset is
 *    already loaded client-side in one query (the Permissions catalog) —
 *    routing every keystroke through the URL/API there would just be a
 *    slower way to filter an array that's already sitting in memory.
 */
export function SearchInput(props: SearchInputProps) {
  const { placeholder = "Search…", className, debounceMs = 350 } = props
  const isUrlMode = props.mode !== "value"

  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const paramKey = isUrlMode ? ((props as UrlModeProps).paramKey ?? "search") : null

  const [inputValue, setInputValue] = React.useState(() =>
    isUrlMode ? ((props as UrlModeProps).initialValue ?? "") : (props as ValueModeProps).value
  )
  const debouncedValue = useDebouncedValue(inputValue, debounceMs)
  const lastAppliedRef = React.useRef(inputValue)

  React.useEffect(() => {
    if (debouncedValue === lastAppliedRef.current) return
    lastAppliedRef.current = debouncedValue

    if (!isUrlMode) {
      ;(props as ValueModeProps).onChange(debouncedValue)
      return
    }

    const next = new URLSearchParams(searchParams.toString())
    if (debouncedValue) next.set(paramKey!, debouncedValue)
    else next.delete(paramKey!)
    next.delete("page")
    router.replace(`${pathname}?${next.toString()}`, { scroll: false })
    // Only the debounced value should re-trigger this — re-running it for
    // every router/searchParams identity change (which happens on every
    // navigation, including the one this effect itself causes) would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedValue])

  return (
    <div className={cn("relative w-full sm:max-w-xs", className)}>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={inputValue}
        onChange={(e) => setInputValue(e.target.value)}
        placeholder={placeholder}
        aria-label={props["aria-label"] ?? placeholder}
        className="pl-8"
      />
    </div>
  )
}
