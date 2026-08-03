import { queryOptions } from "@tanstack/react-query"

import { listEmailTemplatesQuery } from "@/app/dashboard/email-templates/actions"

export const emailTemplateKeys = {
  all: ["email-templates"] as const,
  list: (companyId?: string) => [...emailTemplateKeys.all, "list", companyId ?? null] as const,
}

export const emailTemplatesListQueryOptions = (companyId?: string) =>
  queryOptions({
    queryKey: emailTemplateKeys.list(companyId),
    queryFn: () => listEmailTemplatesQuery(companyId),
  })
