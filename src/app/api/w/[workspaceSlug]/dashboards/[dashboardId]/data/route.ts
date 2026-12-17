import { NextResponse, type NextRequest } from "next/server";
import { getDashboard } from "@/server/dashboards";
import { getStripeDashboardData } from "@/server/stripe";
import { getCurrentUser, getWorkspaceContext } from "@/server/workspace-access";
import { rangeSchema } from "@/widgets/types";

export const runtime = "nodejs";
export const maxDuration = 30;

const headers = { "Cache-Control": "private, no-store" };

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ workspaceSlug: string; dashboardId: string }> },
) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401, headers });

  const { workspaceSlug, dashboardId } = await params;
  const context = await getWorkspaceContext(workspaceSlug, user.id);
  if (!context || !await getDashboard(context, dashboardId)) {
    return NextResponse.json({ error: "Dashboard not found" }, { status: 404, headers });
  }

  const range = rangeSchema.safeParse(request.nextUrl.searchParams.get("range") ?? "30d");
  if (!range.success) {
    return NextResponse.json({ error: "Unsupported reporting period" }, { status: 400, headers });
  }
  const data = await getStripeDashboardData(context.workspaceId, range.data);
  return NextResponse.json(data, { status: data.status === "unavailable" ? 503 : 200, headers });
}
