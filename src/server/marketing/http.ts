import "server-only";

import { z } from "zod";

export async function readProvider<T>(
  url: URL,
  schema: z.ZodType<T>,
  authorization: string,
): Promise<T> {
  const response = await fetch(url, {
    headers: { Authorization: authorization, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8500),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new ProviderError("Check the credential, API permissions, and account access.");
    }
    if (response.status === 402) throw new ProviderError("The provider requires API billing or credits for this request.");
    if (response.status === 429) throw new ProviderError("The provider rate limit was reached. Try again shortly.");
    if (response.status === 404) throw new ProviderError("The provider couldn’t find the account or reporting endpoint.");
    throw new ProviderError("The provider couldn’t return this report. Check the connection and try again.");
  }
  const payload: unknown = await response.json();
  const parsed = schema.safeParse(payload);
  if (!parsed.success) throw new ProviderError("The provider returned an unexpected report. Try again shortly.");
  return parsed.data;
}

export class ProviderError extends Error {}

export const metric = z.union([z.number().nonnegative(), z.string().regex(/^\d+(\.\d+)?$/)])
  .transform(Number).pipe(z.number().nonnegative());

export const count = metric.nullish().transform((value) => value ?? null);
export const currencyCode = z.string().regex(/^[A-Za-z]{3}$/).transform((currency) => currency.toUpperCase());
export const days = { "7d": 7, "30d": 30, "90d": 90 } as const;
