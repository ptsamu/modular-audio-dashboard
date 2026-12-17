import { ArrowUpRight, LayoutDashboard, Plus, Settings2 } from "lucide-react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FeedbackForm, type FormFeedback } from "@/components/management/feedback-form";
import styles from "@/components/management/management.module.css";
import { WorkspaceShell } from "@/components/management/workspace-shell";
import { createDashboard, deleteDashboard, renameDashboard } from "@/features/dashboards/actions";
import { listDashboards } from "@/server/dashboards";
import { canEditWorkspace, getWorkspaceContext, requireUser } from "@/server/workspace-access";

const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default async function DashboardsPage({ params }: { params: Promise<{ workspaceSlug: string }> }) {
  const { workspaceSlug } = await params;
  const user = await requireUser();
  const workspace = await getWorkspaceContext(workspaceSlug, user.id);
  if (!workspace) notFound();

  const dashboards = await listDashboards(workspace);
  const editable = canEditWorkspace(workspace.role);
  const basePath = `/w/${encodeURIComponent(workspaceSlug)}/dashboards`;

  async function create(_previous: FormFeedback | null, fields: FormData): Promise<FormFeedback> {
    "use server";
    const name = fields.get("name");
    const result = await createDashboard(workspaceSlug, typeof name === "string" ? name : "");
    if (!result.ok) return result;
    redirect(`${basePath}/${result.id}`);
  }

  async function rename(id: string, _previous: FormFeedback | null, fields: FormData): Promise<FormFeedback> {
    "use server";
    const name = fields.get("name");
    const result = await renameDashboard(workspaceSlug, id, typeof name === "string" ? name : "");
    return result.ok ? { ok: true, message: "Dashboard renamed." } : result;
  }

  async function remove(id: string): Promise<FormFeedback> {
    "use server";
    const result = await deleteDashboard(workspaceSlug, id);
    return result.ok ? { ok: true, message: "Dashboard deleted." } : result;
  }

  return (
    <WorkspaceShell user={user} workspace={workspace} page="Dashboards">
      <div className={styles.pageHeading}>
        <div>
          <h1>Dashboards</h1>
          <p>Open a dashboard to explore your workspace activity.</p>
        </div>
        {editable && <a href="#create-dashboard" className={`${styles.button} ${styles.primary}`}><Plus size={17} /> New dashboard</a>}
      </div>

      {dashboards.length > 0 ? (
        <ul className={styles.dashboardCards}>
          {dashboards.map((dashboard) => (
            <li key={dashboard.id} className={styles.dashboardCard}>
              <Link href={`${basePath}/${dashboard.id}`} className={styles.dashboardCardLink}>
                <span className={styles.cardIcon}><LayoutDashboard size={18} aria-hidden="true" /></span>
                <div>
                  <h2>{dashboard.name}</h2>
                  <p>Updated {dateFormat.format(dashboard.updatedAt)}</p>
                </div>
                <ArrowUpRight className={styles.cardArrow} size={17} aria-hidden="true" />
              </Link>
              {editable && (
                <details className={styles.cardSettings}>
                  <summary><Settings2 size={16} aria-hidden="true" /> Manage dashboard</summary>
                  <div className={styles.cardActions}>
                    <FeedbackForm action={rename.bind(null, dashboard.id)} submitLabel="Rename" tone="quiet">
                      <label className={styles.field}>
                        <span>Dashboard name</span>
                        <input name="name" defaultValue={dashboard.name} required maxLength={100} />
                      </label>
                    </FeedbackForm>
                    <FeedbackForm
                      action={remove.bind(null, dashboard.id)}
                      submitLabel="Delete dashboard"
                      pendingLabel="Deleting…"
                      tone="danger"
                      confirmation={`Delete “${dashboard.name}” and its saved layouts?`}
                    />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ul>
      ) : <p className={styles.notice}>This workspace has no dashboards yet.</p>}

      {editable && (
        <section id="create-dashboard" className={styles.formPanel} aria-labelledby="create-dashboard-title">
          <h2 id="create-dashboard-title">Create a dashboard</h2>
          <p>Your new dashboard starts with all four widgets in place.</p>
          <FeedbackForm action={create} submitLabel="Create dashboard" pendingLabel="Creating…">
            <label className={styles.field}>
              <span>Dashboard name</span>
              <input name="name" placeholder="e.g. Sales overview" required maxLength={100} />
            </label>
          </FeedbackForm>
        </section>
      )}
    </WorkspaceShell>
  );
}
