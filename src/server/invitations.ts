import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { Resend } from "resend";
import { z } from "zod";
import { getDatabase } from "@/server/db";
import {
  memberships,
  users,
  workspaceInvitations,
  workspaceRoles,
  workspaces,
} from "@/server/db/schema";
import { type WorkspaceContext, withWorkspaceRoles } from "@/server/workspace-access";

export const invitationInputSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  role: z.enum(workspaceRoles),
});

const inviteExpiryMs = 7 * 24 * 60 * 60 * 1000;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function inviteFilter(token: string) {
  if (typeof token !== "string") return null;
  const match = /^([a-zA-Z0-9_-]{1,150})\.[a-zA-Z0-9_-]{43}$/.exec(token);
  if (!match) return null;

  return and(
    eq(workspaces.slug, match[1]),
    eq(workspaceInvitations.tokenHash, hashToken(token)),
    isNull(workspaceInvitations.acceptedAt),
    gt(workspaceInvitations.expiresAt, sql`now()`),
  );
}

function getAppUrl() {
  const configuredUrl = process.env.APP_URL
    ?? process.env.AUTH_URL
    ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "http://localhost:3000");
  const url = new URL(configuredUrl);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("APP_URL must use HTTP or HTTPS.");
  }
  return url;
}

export async function getInvitation(token: string) {
  const filter = inviteFilter(token);
  if (!filter || !process.env.DATABASE_URL) return null;

  const [invitation] = await getDatabase()
    .select({
      workspaceName: workspaces.name,
      role: workspaceInvitations.role,
      expiresAt: workspaceInvitations.expiresAt,
    })
    .from(workspaceInvitations)
    .innerJoin(workspaces, eq(workspaces.id, workspaceInvitations.workspaceId))
    .where(filter)
    .limit(1);

  return invitation ?? null;
}

type InvitationMutationResult =
  | { ok: true }
  | { ok: false; message: string };

export async function sendInvitation(
  context: WorkspaceContext,
  input: z.infer<typeof invitationInputSchema>,
): Promise<InvitationMutationResult> {
  const apiKey = process.env.AUTH_RESEND_KEY;
  const from = process.env.AUTH_EMAIL_FROM;
  if (!apiKey || !from) {
    return { ok: false, message: "Invitation email is unavailable until a sender is configured." };
  }

  const token = `${context.slug}.${randomBytes(32).toString("base64url")}`;
  const link = new URL(`/invite/${token}`, getAppUrl()).href;
  const expiresAt = new Date(Date.now() + inviteExpiryMs);
  const response = await withWorkspaceRoles(context, ["ADMIN"], async (tx) => {
    // Serialize invitation replacement while allowing membership inserts.
    const [workspace] = await tx
      .select({ name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, context.workspaceId))
      .for("no key update");
    if (!workspace) return null;

    const [existingMember] = await tx
      .select({ userId: memberships.userId })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(and(eq(memberships.workspaceId, context.workspaceId), eq(users.email, input.email)))
      .limit(1);
    if (existingMember) return { status: "already-member" } as const;

    await tx
      .update(workspaceInvitations)
      .set({ expiresAt: new Date() })
      .where(and(
        eq(workspaceInvitations.workspaceId, context.workspaceId),
        eq(workspaceInvitations.email, input.email),
        isNull(workspaceInvitations.acceptedAt),
        gt(workspaceInvitations.expiresAt, sql`now()`),
      ));

    await tx.insert(workspaceInvitations).values({
      workspaceId: context.workspaceId,
      invitedBy: context.userId,
      email: input.email,
      role: input.role,
      tokenHash: hashToken(token),
      expiresAt,
    });

    return { status: "created", workspaceName: workspace.name } as const;
  });

  if (!response) return { ok: false, message: "Only workspace admins can invite members." };
  if (response.status === "already-member") {
    return { ok: false, message: "This address already belongs to a workspace member." };
  }

  const resend = new Resend(apiKey);
  const { error } = await resend.emails.send({
    from,
    to: input.email,
    subject: "You’ve been invited to Modular",
    text:
      `Join ${response.workspaceName} as a ${input.role.toLowerCase()} in Modular.\n\n`
      + `${link}\n\n`
      + "Sign in using this email address to accept the invitation. This link expires in seven days.",
  });

  if (error) {
    console.error("Workspace invitation delivery failed.", error.name);
    return { ok: false, message: "The invitation email couldn’t be sent. Check the address and try again." };
  }

  return { ok: true };
}

type AcceptInvitationResult =
  | { ok: true; slug: string }
  | { ok: false; message: string };

export async function redeemInvitation(token: string, userId: string): Promise<AcceptInvitationResult> {
  const filter = inviteFilter(token);
  const invalid: AcceptInvitationResult = { ok: false, message: "This invitation is invalid or has expired." };
  if (!filter) return invalid;

  return getDatabase().transaction(async (tx) => {
    const [account] = await tx
      .select({ email: users.email, emailVerified: users.emailVerified })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!account?.emailVerified) {
      return { ok: false, message: "Verify your email by signing in with an email link or a verified GitHub account." };
    }

    const [invitation] = await tx
      .select({
        id: workspaceInvitations.id,
        workspaceId: workspaceInvitations.workspaceId,
        slug: workspaces.slug,
        email: workspaceInvitations.email,
        role: workspaceInvitations.role,
      })
      .from(workspaceInvitations)
      .innerJoin(workspaces, eq(workspaces.id, workspaceInvitations.workspaceId))
      .where(filter)
      .limit(1)
      .for("update", { of: workspaceInvitations });

    if (!invitation) return invalid;
    if (invitation.email !== account.email.toLowerCase()) {
      return { ok: false, message: "Sign in with the email address that received this invitation." };
    }

    await tx
      .insert(memberships)
      .values({ workspaceId: invitation.workspaceId, userId, role: invitation.role })
      .onConflictDoNothing({ target: [memberships.workspaceId, memberships.userId] });
    await tx
      .update(workspaceInvitations)
      .set({ acceptedAt: new Date() })
      .where(and(
        eq(workspaceInvitations.workspaceId, invitation.workspaceId),
        eq(workspaceInvitations.id, invitation.id),
      ));

    return { ok: true, slug: invitation.slug };
  });
}
