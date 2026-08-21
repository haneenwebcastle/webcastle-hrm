"use client"

import { useSyncExternalStore } from "react"

/**
 * A shared, hydration-safe clock for rendering relative times ("3h ago").
 *
 * Three problems this solves, all of which the obvious approaches hit:
 *
 * 1. Calling `Date.now()` during render is impure. The server and the client
 *    evaluate it at different instants, so a server-rendered "3h ago" hydrates
 *    against a different string on the client — a hydration mismatch — and then
 *    never updates as time passes.
 * 2. `useState` + `setState` inside an effect fixes the mismatch but triggers a
 *    cascading render on every mount (and is flagged as such by the React
 *    Compiler lint rules this project runs).
 * 3. One interval per component doesn't scale — a table of 30 rows each holding
 *    its own timer, all firing at slightly different moments, produces labels
 *    that disagree with each other.
 *
 * `useSyncExternalStore` is purpose-built for exactly this: an external mutable
 * source, with an explicit server snapshot. `getServerSnapshot` returns null so
 * SSR and hydration both render a stable fallback (callers show an absolute
 * date), and React then re-renders with the live value — no mismatch warning,
 * no cascading setState.
 *
 * The interval is module-scoped and reference-counted, so however many
 * components use this there is exactly one timer, and it's cleared entirely once
 * the last consumer unmounts.
 */
const TICK_MS = 60_000

let currentTick: number | null = null
let timer: ReturnType<typeof setInterval> | null = null
const listeners = new Set<() => void>()

const subscribe = (onStoreChange: () => void): (() => void) => {
  listeners.add(onStoreChange)
  if (currentTick === null) currentTick = Date.now()
  if (!timer) {
    timer = setInterval(() => {
      currentTick = Date.now()
      for (const listener of listeners) listener()
    }, TICK_MS)
  }
  return () => {
    listeners.delete(onStoreChange)
    // Last one out turns off the lights — otherwise a page that mounted this
    // once keeps a timer alive for the rest of the session.
    if (listeners.size === 0 && timer) {
      clearInterval(timer)
      timer = null
    }
  }
}

const getSnapshot = (): number | null => currentTick

// Deliberately null rather than a timestamp: it's what makes the server output
// deterministic. Callers must handle null by rendering something stable.
const getServerSnapshot = (): number | null => null

/** Current time in ms, refreshed every minute. `null` during SSR and hydration. */
export function useNow(): number | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
