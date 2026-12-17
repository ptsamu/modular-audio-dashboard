"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { FormFeedback } from "@/components/management/feedback-form";
import { stripeConnections } from "@/server/db/schema";
import { isStripeCurrency, verifyAndEncryptStripeKey } from "@/server/stripe";
import { getCurrentUser, getWorkspaceContext, withWorkspaceRoles } from "@/server/workspace-access";

async function getAdminContext(slug: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const context = await getWorkspaceContext(slug, user.id);
  return context?.role === "ADMIN" ? context : null;
}

export async function connectStripe(
  slug: string,
  _previousState: FormFeedback | null,
  fields: FormData,
): Promise<FormFeedback> {
  const context = await getAdminContext(slug);
  if (!context) return { ok: false, message: "Only workspace admins can connect Stripe." };

  const secret = fields.get("restrictedKey");
  const currency = fields.get("currency");
  if (typeof secret !== "string" || typeof currency !== "string") {
    return { ok: false, message: "Enter a restricted key and a currency." };
  }
  const currencyCode = currency.trim().toLowerCase();
  if (!isStripeCurrency(currencyCode)) {
    return { ok: false, message: "Enter a valid three-letter currency code such as USD." };
  }

  const verified = await verifyAndEncryptStripeKey(context.workspaceId, secret.trim());
  if (!verified.ok) return { ok: false, message: verified.message };

  try {
    const saved = await withWorkspaceRoles(context, ["ADMIN"], async (tx) => {
      const values = {
        encryptedKey: verified.encryptedKey,
        currency: currencyCode,
        updatedAt: new Date(),
      };
      await tx.insert(stripeConnections)
        .values({ workspaceId: context.workspaceId, ...values })
        .onConflictDoUpdate({ target: stripeConnections.workspaceId, set: values });
      return true;
    });
    if (!saved) return { ok: false, message: "Only workspace admins can connect Stripe." };
  } catch {
    return { ok: false, message: "The connection could not be saved. Try again." };
  }

  revalidatePath(`/w/${encodeURIComponent(context.slug)}/stripe`);
  return { ok: true, message: "Stripe connection saved." };
}

export async function disconnectStripe(slug: string): Promise<FormFeedback> {
  const context = await getAdminContext(slug);
  if (!context) return { ok: false, message: "Only workspace admins can disconnect Stripe." };
  try {
    const removed = await withWorkspaceRoles(context, ["ADMIN"], async (tx) => {
      await tx.delete(stripeConnections).where(eq(stripeConnections.workspaceId, context.workspaceId));
      return true;
    });
    if (!removed) return { ok: false, message: "Only workspace admins can disconnect Stripe." };
  } catch {
    return { ok: false, message: "The connection could not be removed. Try again." };
  }

  revalidatePath(`/w/${encodeURIComponent(context.slug)}/stripe`);
  return { ok: true, message: "Stripe disconnected." };
}
