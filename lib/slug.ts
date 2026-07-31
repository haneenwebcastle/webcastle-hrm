/**
 * Turns a human-readable label (a department's full breadcrumb path, or a
 * job position/role name) into a URL-safe slug — lowercase, every run of
 * non-alphanumeric characters collapsed to a single hyphen, no leading or
 * trailing hyphens.
 *
 * Used so employee-directory filters (task #67) never put a raw Mongo
 * ObjectId in the visible URL: `components/employees-table.tsx` and
 * `app/dashboard/employees/page.tsx` put `?department=<slug>` in the address
 * bar instead of `?departmentId=<objectid>`, and resolve the slug back to
 * the real id by matching it against the already-loaded department/job
 * position/job role options list (not via a persisted `slug` field on any
 * schema — none of those models have one, and adding one would need a
 * migration for a purely cosmetic problem).
 *
 * Collision note: a department's `path` already has to be unique per
 * company (siblings can't share a name under the same parent — see
 * department.mongoose.ts's `{companyId, parentId, name}` unique index), and
 * job position/role names are only ever slugified within an already
 * department/position-scoped list (see the options queries in
 * employees-table.tsx), where the same per-parent uniqueness applies. So in
 * practice a slug collision here would require two completely different
 * ancestor chains to produce byte-identical concatenated path text — not
 * something this filter UI needs to guard against.
 */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
}
