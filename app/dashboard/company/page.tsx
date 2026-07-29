import { redirect } from "next/navigation"

// This standalone "My Company" page was an earlier, superseded approach —
// the /dashboard/companies page itself is now permission-gated and
// tenant-scoped (see that page + companies-table.tsx), so anyone with
// company.view lands there directly instead of a separate route. Kept as a
// redirect, not deleted outright, because this sandbox's mounted
// filesystem can't delete files (EPERM) — safe to remove this whole
// app/dashboard/company/ directory by hand later.
export default function MyCompanyRedirectPage() {
  redirect("/dashboard/companies")
}
