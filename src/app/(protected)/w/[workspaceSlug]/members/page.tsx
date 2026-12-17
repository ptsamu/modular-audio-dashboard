import { notFound } from "next/navigation";
import { FeedbackForm, type FormFeedback } from "@/components/management/feedback-form";
import styles from "@/components/management/management.module.css";
import { roleLabel, WorkspaceShell } from "@/components/management/workspace-shell";
import { inviteWorkspaceMember } from "@/features/workspaces/actions";
import { getWorkspaceContext, listWorkspaceMembers, requireUser } from "@/server/workspace-access";

export default async function MembersPage({ params }: { params: Promise<{ workspaceSlug: string }> }) {
  const { workspaceSlug } = await params;
  const user = await requireUser();
  const workspace = await getWorkspaceContext(workspaceSlug, user.id);
  if (!workspace) notFound();
  const members = await listWorkspaceMembers(workspace);

  async function invite(_previous: FormFeedback | null, fields: FormData): Promise<FormFeedback> {
    "use server";
    const email = fields.get("email");
    const role = fields.get("role");
    if (role !== "ADMIN" && role !== "EDITOR" && role !== "VIEWER") {
      return { ok: false, message: "Choose a workspace role." };
    }
    const result = await inviteWorkspaceMember(workspaceSlug, typeof email === "string" ? email : "", role);
    return result.ok ? { ok: true, message: "Invitation sent." } : result;
  }

  return (
    <WorkspaceShell user={user} workspace={workspace} page="Members">
      <div className={styles.pageHeading}>
        <div><h1>Members</h1><p>See who can access this workspace.</p></div>
        {workspace.role === "ADMIN" && <a href="#invite-member" className={`${styles.button} ${styles.primary}`}>Invite member</a>}
      </div>

      <div className={styles.memberPanel}>
        <table className={styles.memberTable}>
          <caption className="sr-only">Workspace members</caption>
          <thead><tr><th scope="col">Member</th><th scope="col">Role</th></tr></thead>
          <tbody>
            {members.map((member) => (
              <tr key={member.id}>
                <td>
                  <strong>{member.name ?? member.email}</strong>
                  {member.name && <small>{member.email}</small>}
                </td>
                <td><span className={styles.role}>{roleLabel(member.role)}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {workspace.role === "ADMIN" && (
        <section id="invite-member" className={styles.formPanel} aria-labelledby="invite-member-title">
          <h2 id="invite-member-title">Invite a member</h2>
          <p>Send an email invitation with the appropriate workspace role.</p>
          <FeedbackForm action={invite} submitLabel="Send invitation" pendingLabel="Sending…">
            <label className={styles.field}>
              <span>Email address</span>
              <input type="email" name="email" autoComplete="email" placeholder="teammate@example.com" required maxLength={254} />
            </label>
            <label className={styles.field}>
              <span>Role</span>
              <select name="role" defaultValue="VIEWER">
                <option value="VIEWER">Viewer</option>
                <option value="EDITOR">Editor</option>
                <option value="ADMIN">Admin</option>
              </select>
            </label>
          </FeedbackForm>
        </section>
      )}
    </WorkspaceShell>
  );
}
