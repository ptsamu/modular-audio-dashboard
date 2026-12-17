import { redirect } from "next/navigation";
import { ensurePersonalWorkspace, requireUser } from "@/server/workspace-access";

export default async function HomePage() {
  const user = await requireUser();
  const workspace = await ensurePersonalWorkspace(user.id);
  const path = `/w/${encodeURIComponent(workspace.slug)}/dashboards`;

  redirect(workspace.dashboardId ? `${path}/${workspace.dashboardId}` : path);
}
