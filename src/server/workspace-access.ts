import "server-only";

import { randomUUID } from "node:crypto";
import { and, asc, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth, isAuthConfigured } from "@/auth";
import { getDatabase, type DatabaseTransaction } from "@/server/db";
import {
  dashboards,
  memberships,
  users,
  workspaces,
  type WorkspaceRole,
} from "@/server/db/schema";
import { starterLayout } from "@/widgets/layout";

export type WorkspaceContext = {
  workspaceId: string;
  userId: string;
  role: WorkspaceRole;
  slug: string;
  name: string;
};

export type CurrentUser = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
};

export const editingWorkspaceRoles = ["ADMIN", "EDITOR"] as const;

export function canEditWorkspace(role: WorkspaceRole) {
  return role === "ADMIN" || role === "EDITOR";
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  await connection();
  if (!isAuthConfigured()) return null;

  const session = await auth();
  if (!session?.user?.id || !session.user.email) return null;
  const { id, name, email, image } = session.user;
  return { id, name: name ?? null, email, image: image ?? null };
}

export async function requireUser(redirectTo?: string) {
  const user = await getCurrentUser();
  if (!user) redirect(redirectTo ?? "/sign-in");
  return user;
}

export async function getWorkspaceContext(slug: string, userId: string): Promise<WorkspaceContext | null> {
  const [context] = await getDatabase()
    .select({
      workspaceId: workspaces.id,
      slug: workspaces.slug,
      name: workspaces.name,
      role: memberships.role,
      userId: memberships.userId,
    })
    .from(workspaces)
    .innerJoin(memberships, eq(memberships.workspaceId, workspaces.id))
    .where(and(eq(workspaces.slug, slug), eq(memberships.userId, userId)))
    .limit(1);

  return context ?? null;
}

export async function listWorkspaces(userId: string): Promise<WorkspaceContext[]> {
  return getDatabase()
    .select({
      workspaceId: workspaces.id,
      slug: workspaces.slug,
      name: workspaces.name,
      role: memberships.role,
      userId: memberships.userId,
    })
    .from(memberships)
    .innerJoin(workspaces, eq(memberships.workspaceId, workspaces.id))
    .where(eq(memberships.userId, userId))
    .orderBy(asc(workspaces.createdAt), asc(workspaces.id));
}

export async function ensurePersonalWorkspace(userId: string) {
  return getDatabase().transaction(async (tx) => {
    const workspaceFields = { workspaceId: workspaces.id, slug: workspaces.slug, name: workspaces.name };
    const [created] = await tx
      .insert(workspaces)
      .values({ slug: randomUUID(), name: "Personal workspace", personalOwnerId: userId })
      .onConflictDoNothing({ target: workspaces.personalOwnerId })
      .returning(workspaceFields);

    if (created) {
      await tx.insert(memberships).values({
        workspaceId: created.workspaceId,
        userId,
        role: "ADMIN",
      });

      const [dashboard] = await tx
        .insert(dashboards)
        .values({
          workspaceId: created.workspaceId,
          name: "Overview",
          layout: starterLayout,
          createdBy: userId,
        })
        .returning({ id: dashboards.id });

      return { ...created, dashboardId: dashboard.id };
    }

    const [workspace] = await tx
      .select(workspaceFields)
      .from(workspaces)
      .innerJoin(memberships, eq(memberships.workspaceId, workspaces.id))
      .where(and(eq(workspaces.personalOwnerId, userId), eq(memberships.userId, userId)))
      .limit(1);
    if (!workspace) throw new Error("Personal workspace membership is missing.");

    const [dashboard] = await tx
      .select({ id: dashboards.id })
      .from(dashboards)
      .where(eq(dashboards.workspaceId, workspace.workspaceId))
      .orderBy(asc(dashboards.createdAt), asc(dashboards.id))
      .limit(1);

    return { ...workspace, dashboardId: dashboard?.id ?? null };
  });
}

export async function listWorkspaceMembers(context: WorkspaceContext) {
  return getDatabase()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      image: users.image,
      role: memberships.role,
    })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.workspaceId, context.workspaceId))
    .orderBy(asc(users.name), asc(users.email));
}

export async function withWorkspaceRoles<T>(
  context: WorkspaceContext,
  roles: readonly WorkspaceRole[],
  operation: (tx: DatabaseTransaction, role: WorkspaceRole) => Promise<T>,
): Promise<T | null> {
  return getDatabase().transaction(async (tx) => {
    const [membership] = await tx
      .select({ role: memberships.role })
      .from(memberships)
      .where(and(
        eq(memberships.workspaceId, context.workspaceId),
        eq(memberships.userId, context.userId),
      ))
      .for("share");

    if (!membership || !roles.includes(membership.role)) return null;
    return operation(tx, membership.role);
  });
}
