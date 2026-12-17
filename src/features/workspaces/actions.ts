"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { invitationInputSchema, redeemInvitation, sendInvitation } from "@/server/invitations";
import { getCurrentUser, getWorkspaceContext } from "@/server/workspace-access";

const workspaceSlugSchema = z.string().min(1).max(150);

export async function inviteWorkspaceMember(slug: string, email: string, role: string) {
  const input = invitationInputSchema.safeParse({ email, role });
  if (!input.success) {
    return { ok: false, message: "Enter a valid email address and select a workspace role." } as const;
  }
  if (!workspaceSlugSchema.safeParse(slug).success) {
    return { ok: false, message: "Workspace not found." } as const;
  }

  try {
    const user = await getCurrentUser();
    const context = user ? await getWorkspaceContext(slug, user.id) : null;
    if (context?.role !== "ADMIN") {
      return { ok: false, message: "Only workspace admins can invite members." } as const;
    }

    return await sendInvitation(context, input.data);
  } catch (error) {
    console.error("Could not create a workspace invitation.", error instanceof Error ? error.name : "Unknown error");
    return { ok: false, message: "The invitation couldn’t be sent. Try again." } as const;
  }
}

export async function acceptWorkspaceInvitation(token: string) {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, message: "Sign in to accept this invitation." } as const;

    const result = await redeemInvitation(token, user.id);
    if (result.ok) revalidatePath(`/w/${result.slug}/members`);
    return result;
  } catch (error) {
    console.error("Could not accept a workspace invitation.", error instanceof Error ? error.name : "Unknown error");
    return { ok: false, message: "The invitation couldn’t be accepted. Try again." } as const;
  }
}
