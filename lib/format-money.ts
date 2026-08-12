// Every payroll amount in lib/api.ts is an integer minor unit (paise) on the
// wire — this is the one shared display-time conversion every payroll
// component should import instead of reinventing Intl.NumberFormat calls.

export function formatMinorUnits(paise: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(paise / 100);
}
