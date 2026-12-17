"use client";

import { Button } from "@/components/ui/button";

export default function DashboardError({ reset }: { reset: () => void }) {
  return (
    <main className="dashboard-main">
      <h1 className="text-2xl font-bold">Dashboard unavailable</h1>
      <p className="my-3 text-sm">Refresh the dashboard to try again.</p>
      <Button onClick={reset}>Try again</Button>
    </main>
  );
}
