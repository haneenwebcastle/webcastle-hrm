// Plain string constant only — no `next/headers` import here, so this file
// is safe to import from both Server Components and "use client" files.
// The cookie itself holds nothing sensitive: just which company id the
// Super Admin's sidebar switcher is currently scoped to (a UI preference,
// not an authorization grant — every server-side read still re-checks
// `user.isSuperAdmin` before this value has any effect; see
// employee.service.ts's listEmployees).
export const COMPANY_COOKIE_NAME = "wc_company_id"
