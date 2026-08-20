# Responsive conventions

How this admin panel handles small screens. Written 2026-08-17 alongside the
responsive system pass, after an audit found 68 of 173 page/component files
contained no breakpoint at all.

Read this before adding a list screen, a dialog, or anything with columns.

## Breakpoints, and which one to reach for

Tailwind defaults, unchanged. Two of them carry meaning in this codebase:

| Breakpoint | Width | What changes |
|---|---|---|
| `sm` | 640px | Modals go from bottom sheet to centered dialog. Field grids go from stacked to multi-column. |
| `md` | 768px | Sidebar goes from drawer to rail. Data tables go from cards to real tables. Filter bars go from a sheet to inline. |

`md` is also `useIsMobile()`'s threshold (`hooks/use-mobile.ts`), so "the sidebar
is a drawer" and "tables are cards" are always true together. Don't introduce a
third mobile threshold — if something needs to change at a width, prefer these
two so the whole UI transitions in step rather than in a staggered cascade.

Use container queries (`@container`) instead of viewport breakpoints when a
component's layout depends on the space *it* was given rather than the window —
`section-cards.tsx` and `chart-area-interactive.tsx` do this well, and it's what
makes them work unchanged whether they're in a sidebar, a grid cell, or a dialog.

## Data tables

Never render a bare `<Table>` for a list screen. Use `ResponsiveDataTable`
(`components/ui/responsive-data-table.tsx`), which renders your existing
`ColumnDef[]` as a real table from `md` up and as stacked cards below it.

```tsx
<ResponsiveDataTable
  table={table}
  columns={columns}
  isPending={isPending}
  isFetching={isFetching}
  emptyMessage="No employees found."
  mobileCard={{
    title: "employee",        // the column a human uses to recognise the row
    subtitle: "department",   // optional, sits under the title
    actions: "actions",       // pinned top-right of the card
    hidden: ["directOverrides"], // omitted from the card entirely
    // meta defaults to every remaining column, as label/value rows
  }}
/>
```

Picking the card fields:

- **`title`** is required. It's the name/period/label — whatever identifies the
  row. If your identity column already renders a two-line stack (avatar + name +
  email), that whole cell becomes the title and the subtitle can be skipped.
- **`meta`** defaults to "everything left over", which is usually right. Override
  it to control ordering, or to drop columns that only make sense in a table.
- **`hidden`** is for columns that are noise on a phone — a redundant count, an
  ID, an internal flag.
- A column whose `header` is a function rather than a string renders with no
  label in the card. Give such a column a string header if it needs a label.

Pair it with `TablePagination` (`components/ui/table-pagination.tsx`) and
`ListToolbar` (`components/ui/list-toolbar.tsx`) rather than rebuilding the
count-plus-Prev/Next row and the search/filter row by hand.

### Wide-by-nature views

Some things are not tables and can't become cards — month calendars (7 columns
by definition), org/department trees (hierarchy via indentation), permission
matrices. These get a **purpose-built mobile presentation**, not a shrink:

- **Month calendars** → an agenda list for the visible month, with a
  calendar/list toggle. `attendance-self-view.tsx` already had this pattern
  before the pass; it's the reference.
- **Trees** → drill-down. Show one level at a time with a breadcrumb of the path,
  rather than indenting (depth × 24px eats the whole viewport by level 4, and
  the container is `overflow-hidden`, so it clips rather than scrolls).

## Dialogs and sheets

Just use `Dialog`/`DialogContent` from `components/ui/dialog.tsx`. It is already
a bottom sheet below `sm` and a centered dialog from `sm` up. There is no
separate mobile component to opt into and nothing to configure.

Notes:

- `ui/sheet.tsx` and `ui/drawer.tsx` exist but have **no importers**. Every
  `*-sheet.tsx` component in `components/` is actually a `Dialog`. Don't add new
  importers for those two without a reason; the mobile behaviour described here
  lives in `dialog.tsx`.
- Per-dialog width overrides must stay `sm:`-prefixed (`sm:max-w-2xl`, not
  `max-w-2xl`). An unprefixed `max-w-*` would constrain the mobile bottom sheet
  and break the full-bleed presentation.
- Field grids: always `grid-cols-1 sm:grid-cols-N`, never a bare `grid-cols-N`.
  A 3-column grid inside a dialog leaves ~87px per column on a 375px screen,
  which is narrower than a Select trigger can render its own label in.
- Dialogs are deliberately **not** drag-to-dismiss. A drag gesture on the body
  breaks Base UI's portaled `Select`/`Combobox` popups and fights nested scroll
  regions (`compose-mail-dialog.tsx` has both). Dismissal is the close button and
  backdrop tap.

## Touch targets

Every size variant in this design system is 24–36px tall. That's deliberate for
a dense desktop admin UI and it stays that way on desktop.

On touch-primary devices only — `@media (hover: none) and (pointer: coarse)` in
`app/globals.css` — buttons, select triggers, menu items, tab triggers and
sidebar rows grow to a 44px minimum. This is driven off the `data-slot`
attributes the primitives already emit, so it applies everywhere at once.

Two consequences worth knowing:

- You don't need to add anything per-component for touch sizing. It's automatic.
- Don't "fix" a small tap target by hand-expanding an invisible hit area with a
  pseudo-element. Adjacent icon buttons in this app sit at `gap-1` (4px), so
  44px invisible areas would overlap and the one later in the DOM would
  silently swallow taps meant for its neighbour. Growing the real box reflows
  instead, which is why the CSS does it that way.

## Anything hover-dependent is a bug

`hover` does not exist on touch. A control reachable *only* by hovering is
unreachable on a phone or tablet, which is a correctness bug, not a polish item.

This bit us once already: the collapsed sidebar's nav groups opened their item
flyout on `onMouseEnter` with no click handler, and the rail trigger had no
`href`. Because `useIsMobile()` is `<768px`, touch tablets from 768px up got the
desktop rail — so on those devices every nav group except Dashboard and
Approvals was completely unreachable. `nav-hover-flyout.tsx` now handles tap,
keyboard, outside-tap and Escape, and gates the hover path on
`pointerType === "mouse"` (iOS fires a synthetic `mouseenter` on tap, which
would otherwise race the click and cancel it).

If you add a hover affordance, give it a tap path too.

## Utilities

Defined in `app/globals.css`:

| Class | Use |
|---|---|
| `.no-scrollbar` | Hides the scrollbar on short horizontal strips (tab bars, chip rows). **Not** for tall vertical panes — there the scrollbar is the only cue content continues. |
| `.scrollbar-thin` | Thin visible scrollbar. Use for dialog bodies and long lists. |
| `.touch-scroll-x` | iOS momentum scrolling for horizontally scrollable regions. |
| `.pb-safe`, `.pt-safe`, `.pb-safe-offset-4` | Clears the iOS home bar / Android gesture strip. Needed on anything anchored to the bottom of the viewport. Inert on desktop. |
| `.touch-target` | Opt-in 44px minimum, for controls the automatic rule doesn't cover. |

## Checklist for a new screen

- [ ] List of records → `ResponsiveDataTable` + `TablePagination` + `ListToolbar`
- [ ] Every `grid-cols-N` has a `grid-cols-1` base and an `sm:`/`md:` step
- [ ] No unprefixed `max-w-*` on a `DialogContent`
- [ ] No fixed `w-[Npx]` that exceeds ~300px without a responsive escape
- [ ] Long or dynamic text has `truncate` and its flex parent has `min-w-0`
      (without `min-w-0` the parent refuses to shrink and `truncate` never fires)
- [ ] Anything bottom-anchored uses a `pb-safe*` utility
- [ ] Every hover interaction has a tap equivalent
- [ ] Checked at 375px, 768px and 1280px — not just by resizing a desktop window,
      since `(pointer: coarse)` rules won't apply there
