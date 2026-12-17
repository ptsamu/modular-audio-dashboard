import Link from "next/link";
import { redirect } from "next/navigation";
import { signOut } from "@/auth";
import { AuthShell } from "@/components/management/auth-shell";
import { FeedbackForm, type FormFeedback } from "@/components/management/feedback-form";
import styles from "@/components/management/management.module.css";
import { roleLabel } from "@/components/management/workspace-shell";
import { acceptWorkspaceInvitation } from "@/features/workspaces/actions";
import { getInvitation } from "@/server/invitations";
import { getCurrentUser } from "@/server/workspace-access";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invitation = await getInvitation(token);

  if (!invitation || invitation.expiresAt <= new Date()) {
    return (
      <AuthShell title="Invitation unavailable" description="Ask a workspace admin to send you a fresh invitation.">
        <Link href="/sign-in" className={`${styles.button} ${styles.quiet}`}>Go to sign in</Link>
      </AuthShell>
    );
  }

  const user = await getCurrentUser();
  const returnTo = encodeURIComponent(`/invite/${token}`);

  async function accept(): Promise<FormFeedback> {
    "use server";
    const result = await acceptWorkspaceInvitation(token);
    if (!result.ok) return result;
    redirect(`/w/${encodeURIComponent(result.slug)}/dashboards`);
  }

  async function switchAccount() {
    "use server";
    await signOut({ redirectTo: `/sign-in?returnTo=${returnTo}` });
  }

  return (
    <AuthShell
      title={`Join ${invitation.workspaceName}`}
      description={`You’ve been invited to join this workspace as a workspace ${roleLabel(invitation.role).toLowerCase()}.`}
    >
      {user ? (
        <>
          <p className={styles.notice}>Signed in as <strong>{user.email}</strong></p>
          <FeedbackForm action={accept} submitLabel="Accept invitation" pendingLabel="Joining…" />
          <form action={switchAccount}>
            <button type="submit" className={`${styles.button} ${styles.quiet}`}>Use a different account</button>
          </form>
        </>
      ) : (
        <Link href={`/sign-in?returnTo=${returnTo}`} className={`${styles.button} ${styles.primary}`}>
          Sign in to accept
        </Link>
      )}
    </AuthShell>
  );
}
