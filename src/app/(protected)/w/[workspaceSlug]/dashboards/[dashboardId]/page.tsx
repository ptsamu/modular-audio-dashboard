import { notFound } from "next/navigation";
import { signOut } from "@/auth";
import { DashboardFrame } from "@/components/dashboard-frame";
import { saveDashboardLayout } from "@/features/dashboards/actions";
import { getDashboard } from "@/server/dashboards";
import { getWorkspaceContext, requireUser } from "@/server/workspace-access";

export default async function DashboardPage({ params }: { params: Promise<{ workspaceSlug: string; dashboardId: string }> }) {
  const { workspaceSlug, dashboardId } = await params;
  const user = await requireUser();
  const workspace = await getWorkspaceContext(workspaceSlug, user.id);
  if (!workspace) notFound();

  const dashboard = await getDashboard(workspace, dashboardId);
  if (!dashboard) notFound();

  async function logout() {
    "use server";
    await signOut({ redirectTo: "/sign-in" });
  }

  return (
    <DashboardFrame
      dashboardId={dashboard.id}
      dashboardName={dashboard.name}
      workspaceSlug={workspace.slug}
      workspaceName={workspace.name}
      memberName={user.name || user.email || "Workspace member"}
      role={workspace.role}
      layout={dashboard.layout}
      revision={dashboard.revision}
      editable={workspace.role !== "VIEWER"}
      saveLayout={saveDashboardLayout.bind(null, workspace.slug, dashboard.id)}
      logout={logout}
    />
  );
}
