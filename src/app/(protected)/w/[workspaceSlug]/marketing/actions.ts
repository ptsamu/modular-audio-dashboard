"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import type { FormFeedback } from "@/components/management/feedback-form";
import { marketingConnections } from "@/server/db/schema";
import { marketingProblem, prepareMarketingConnection } from "@/server/marketing/connections";
import { marketingNames, marketingSettings, marketingSource } from "@/server/marketing/types";
import { getCurrentUser, getWorkspaceContext, withWorkspaceRoles } from "@/server/workspace-access";

async function adminContext(slug: string) {
  const user = await getCurrentUser();
  if (!user) return null;
  const context = await getWorkspaceContext(slug, user.id);
  return context?.role === "ADMIN" ? context : null;
}

const denied: FormFeedback = { ok: false, message: "Sign in as the dashboard owner to change connections." };

export async function connectMarketing(
  slug: string,
  source: string,
  _previous: FormFeedback | null,
  form: FormData,
): Promise<FormFeedback> {
  const context = await adminContext(slug);
  if (!context) return denied;

  const settings = marketingSettings.safeParse({ ...Object.fromEntries(form), source });
  if (!settings.success) return { ok: false, message: "Check the account identifier and credential fields." };

  const id = settings.data.source;
  let encryptedSettings: string;
  try {
    encryptedSettings = await prepareMarketingConnection(context.workspaceId, settings.data);
  } catch (error) {
    return { ok: false, message: marketingProblem(error) };
  }

  try {
    const result = await withWorkspaceRoles(context, ["ADMIN"], async (tx) => {
      const values = { encryptedSettings, updatedAt: new Date() };
      await tx.insert(marketingConnections)
        .values({ workspaceId: context.workspaceId, source: id, ...values })
        .onConflictDoUpdate({ target: [marketingConnections.workspaceId, marketingConnections.source], set: values });
      return true;
    });
    if (!result) return denied;
  } catch {
    return { ok: false, message: "The verified connection could not be saved. Try again." };
  }

  revalidatePath(`/w/${encodeURIComponent(context.slug)}/marketing`);
  return { ok: true, message: `${marketingNames[id]} connection verified and saved.` };
}

export async function disconnectMarketing(slug: string, source: string): Promise<FormFeedback> {
  const context = await adminContext(slug);
  if (!context) return denied;

  const id = marketingSource.safeParse(source);
  if (!id.success) return { ok: false, message: "Choose a supported provider." };

  try {
    const result = await withWorkspaceRoles(context, ["ADMIN"], async (tx) => {
      await tx.delete(marketingConnections).where(and(
        eq(marketingConnections.workspaceId, context.workspaceId),
        eq(marketingConnections.source, id.data),
      ));
      return true;
    });
    if (!result) return denied;
  } catch {
    return { ok: false, message: "The connection could not be removed. Try again." };
  }

  revalidatePath(`/w/${encodeURIComponent(context.slug)}/marketing`);
  return { ok: true, message: `${marketingNames[id.data]} disconnected.` };
}
