"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  dashboardIdSchema,
  dashboardNameSchema,
  insertDashboard,
  removeDashboard,
  updateDashboardName,
  updatePrivateDashboardLayout,
} from "@/server/dashboards";
import { getCurrentUser, getWorkspaceContext } from "@/server/workspace-access";
import { layoutSchema, type DashboardLayout } from "@/widgets/layout";

type MutationFailure = { ok: false; message: string };
type MutationSuccess = { ok: true };
type CreateDashboardResult = (MutationSuccess & { id: string }) | MutationFailure;
type ChangeDashboardResult = MutationSuccess | MutationFailure;

export type SaveDashboardLayoutResult =
  | { ok: true; revision: number }
  | { ok: false; reason: "conflict"; revision: number; layout: DashboardLayout }
  | { ok: false; reason: "invalid" | "forbidden" | "error"; message: string };

const workspaceSlugSchema = z.string().min(1).max(150);
const saveLayoutSchema = z.object({
  layout: layoutSchema,
  revision: z.number().int().min(0).max(2_147_483_646),
});
const forbidden = { ok: false, message: "You don’t have permission to edit this dashboard." } as const;

async function resolveContext(slug: string) {
  if (!workspaceSlugSchema.safeParse(slug).success) return null;
  const user = await getCurrentUser();
  return user ? getWorkspaceContext(slug, user.id) : null;
}

export async function createDashboard(slug: string, name: string): Promise<CreateDashboardResult> {
  const validation = dashboardNameSchema.safeParse(name);
  if (!validation.success) return { ok: false, message: "Enter a dashboard name of 1–100 characters." };

  const context = await resolveContext(slug);
  if (!context) return forbidden;

  const dashboard = await insertDashboard(context, validation.data);
  if (!dashboard) return forbidden;
  revalidatePath(`/w/${context.slug}/dashboards`);

  return { ok: true, id: dashboard.id };
}

export async function renameDashboard(slug: string, dashboardId: string, name: string): Promise<ChangeDashboardResult> {
  const validation = dashboardNameSchema.safeParse(name);
  if (!validation.success) return { ok: false, message: "Enter a dashboard name of 1–100 characters." };
  if (!dashboardIdSchema.safeParse(dashboardId).success) return forbidden;

  const context = await resolveContext(slug);
  if (!context) return forbidden;

  const dashboard = await updateDashboardName(context, dashboardId, validation.data);
  if (!dashboard) return forbidden;
  revalidatePath(`/w/${context.slug}/dashboards`);
  revalidatePath(`/w/${context.slug}/dashboards/${dashboardId}`);

  return { ok: true };
}

export async function deleteDashboard(slug: string, dashboardId: string): Promise<ChangeDashboardResult> {
  if (!dashboardIdSchema.safeParse(dashboardId).success) return forbidden;

  const context = await resolveContext(slug);
  if (!context) return forbidden;

  const dashboard = await removeDashboard(context, dashboardId);
  if (!dashboard) return forbidden;
  revalidatePath(`/w/${context.slug}/dashboards`);
  revalidatePath(`/w/${context.slug}/dashboards/${dashboardId}`);

  return { ok: true };
}

export async function saveDashboardLayout(
  slug: string,
  dashboardId: string,
  input: { layout: DashboardLayout; revision: number },
): Promise<SaveDashboardLayoutResult> {
  const validation = saveLayoutSchema.safeParse(input);
  if (!validation.success || !dashboardIdSchema.safeParse(dashboardId).success) {
    return { ok: false, reason: "invalid", message: "The dashboard layout is invalid." };
  }

  try {
    const context = await resolveContext(slug);
    if (!context) return { ...forbidden, reason: "forbidden" };

    const result = await updatePrivateDashboardLayout(
      context,
      dashboardId,
      validation.data.layout,
      validation.data.revision,
    );
    return result ?? { ...forbidden, reason: "forbidden" };
  } catch (error) {
    console.error("Could not save a dashboard layout.", error instanceof Error ? error.name : "Unknown error");
    return { ok: false, reason: "error", message: "Could not save the layout. Try again." };
  }
}
