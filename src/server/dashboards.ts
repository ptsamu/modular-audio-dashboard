import "server-only";

import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase } from "@/server/db";
import { dashboardLayouts, dashboards } from "@/server/db/schema";
import {
  canEditWorkspace,
  editingWorkspaceRoles,
  type WorkspaceContext,
  withWorkspaceRoles,
} from "@/server/workspace-access";
import { starterLayout, type DashboardLayout } from "@/widgets/layout";

export const dashboardIdSchema = z.uuid();
export const dashboardNameSchema = z.string().trim().min(1).max(100);

export async function listDashboards(context: WorkspaceContext) {
  return getDatabase()
    .select({
      id: dashboards.id,
      name: dashboards.name,
      createdAt: dashboards.createdAt,
      updatedAt: dashboards.updatedAt,
    })
    .from(dashboards)
    .where(eq(dashboards.workspaceId, context.workspaceId))
    .orderBy(asc(dashboards.createdAt), asc(dashboards.id));
}

export async function getDashboard(context: WorkspaceContext, dashboardId: string) {
  if (!dashboardIdSchema.safeParse(dashboardId).success) return null;

  const query = getDatabase()
    .select({
      id: dashboards.id,
      name: dashboards.name,
      createdAt: dashboards.createdAt,
      updatedAt: dashboards.updatedAt,
      defaultLayout: dashboards.layout,
      personalLayout: dashboardLayouts.layout,
      revision: dashboardLayouts.revision,
    })
    .from(dashboards)
    .leftJoin(
      dashboardLayouts,
      and(
        eq(dashboardLayouts.workspaceId, context.workspaceId),
        eq(dashboardLayouts.dashboardId, dashboards.id),
        eq(dashboardLayouts.userId, context.userId),
      ),
    )
    .where(and(eq(dashboards.workspaceId, context.workspaceId), eq(dashboards.id, dashboardId)))
    .limit(1);
  const [dashboard] = await query;
  if (!dashboard) return null;

  const { defaultLayout, personalLayout, revision, ...metadata } = dashboard;
  const canEdit = canEditWorkspace(context.role);

  return {
    ...metadata,
    layout: canEdit && personalLayout ? personalLayout : defaultLayout,
    revision: canEdit ? revision ?? 0 : 0,
  };
}

export async function insertDashboard(context: WorkspaceContext, name: string) {
  return withWorkspaceRoles(context, editingWorkspaceRoles, async (tx) => {
    const [dashboard] = await tx
      .insert(dashboards)
      .values({
        workspaceId: context.workspaceId,
        createdBy: context.userId,
        name,
        layout: starterLayout,
      })
      .returning({ id: dashboards.id });

    return dashboard;
  });
}

export async function updateDashboardName(context: WorkspaceContext, dashboardId: string, name: string) {
  return withWorkspaceRoles(context, editingWorkspaceRoles, async (tx) => {
    const [dashboard] = await tx
      .update(dashboards)
      .set({ name, updatedAt: new Date() })
      .where(and(eq(dashboards.workspaceId, context.workspaceId), eq(dashboards.id, dashboardId)))
      .returning({ id: dashboards.id });

    return dashboard ?? null;
  });
}

export async function removeDashboard(context: WorkspaceContext, dashboardId: string) {
  return withWorkspaceRoles(context, editingWorkspaceRoles, async (tx) => {
    const [dashboard] = await tx
      .delete(dashboards)
      .where(and(eq(dashboards.workspaceId, context.workspaceId), eq(dashboards.id, dashboardId)))
      .returning({ id: dashboards.id });

    return dashboard ?? null;
  });
}

type UpdateLayoutResult =
  | { ok: true; revision: number }
  | { ok: false; reason: "conflict"; revision: number; layout: DashboardLayout };

export async function updatePrivateDashboardLayout(
  context: WorkspaceContext,
  dashboardId: string,
  layout: DashboardLayout,
  expectedRevision: number,
): Promise<UpdateLayoutResult | null> {
  return withWorkspaceRoles(context, editingWorkspaceRoles, async (tx) => {
    const [dashboard] = await tx
      .select({ layout: dashboards.layout })
      .from(dashboards)
      .where(and(eq(dashboards.workspaceId, context.workspaceId), eq(dashboards.id, dashboardId)))
      .for("share");

    if (!dashboard) return null;

    const key = {
      workspaceId: context.workspaceId,
      dashboardId,
      userId: context.userId,
    };
    const privateLayoutFilter = and(
      eq(dashboardLayouts.workspaceId, key.workspaceId),
      eq(dashboardLayouts.dashboardId, key.dashboardId),
      eq(dashboardLayouts.userId, key.userId),
    );
    const result = expectedRevision === 0
      ? await tx
        .insert(dashboardLayouts)
        .values({ ...key, layout, revision: 1 })
        .onConflictDoNothing({
          target: [dashboardLayouts.workspaceId, dashboardLayouts.dashboardId, dashboardLayouts.userId],
        })
        .returning({ revision: dashboardLayouts.revision })
      : await tx
        .update(dashboardLayouts)
        .set({ layout, revision: sql`${dashboardLayouts.revision} + 1`, updatedAt: new Date() })
        .where(and(privateLayoutFilter, eq(dashboardLayouts.revision, expectedRevision)))
        .returning({ revision: dashboardLayouts.revision });

    if (result[0]) return { ok: true, revision: result[0].revision };

    const [current] = await tx
      .select({ layout: dashboardLayouts.layout, revision: dashboardLayouts.revision })
      .from(dashboardLayouts)
      .where(privateLayoutFilter)
      .limit(1);

    return {
      ok: false,
      reason: "conflict",
      revision: current?.revision ?? 0,
      layout: current?.layout ?? dashboard.layout,
    };
  });
}
