import { DashboardPreview } from "@/components/dashboard-preview";

import { requireUser } from "@/server/workspace-access";

export default async function DemoPage() {
  await requireUser();
  return <DashboardPreview />;
}
