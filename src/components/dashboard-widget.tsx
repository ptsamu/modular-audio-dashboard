"use client";

import {
  Component,
  createContext,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { DashboardLayout } from "../widgets/layout";
import { widgetRegistry } from "../widgets/registry";
import { stripeDashboardDataSchema, type StripeDashboardData } from "../widgets/stripe-data";
import type { Range, WidgetSources } from "../widgets/types";
import { WidgetFallback } from "./widget-resource";

const SourcesContext = createContext<WidgetSources | undefined>(undefined);

export function DashboardWidgetDataProvider({
  workspaceSlug,
  dashboardId,
  range,
  children,
}: {
  workspaceSlug: string;
  dashboardId: string;
  range: Range;
  children: ReactNode;
}) {
  const [retryVersion, setRetryVersion] = useState(0);
  const sources = useMemo<WidgetSources>(() => {
    let stripeRequest: Promise<StripeDashboardData> | undefined;

    async function loadStripe() {
      const path = `/api/w/${encodeURIComponent(workspaceSlug)}/dashboards/${encodeURIComponent(dashboardId)}/data?range=${range}`;
      const response = await fetch(path, { cache: "no-store" });
      if (!response.ok) throw new Error("Widget data unavailable");
      const payload: unknown = await response.json();
      const data = stripeDashboardDataSchema.parse(payload);
      if (data.status === "unavailable") throw new Error("Widget data unavailable");
      return data;
    }

    return {
      stripe: () => stripeRequest ??= loadStripe(),
      retry: () => setRetryVersion(retryVersion + 1),
    };
  }, [workspaceSlug, dashboardId, range, retryVersion]);

  return <SourcesContext.Provider value={sources}>{children}</SourcesContext.Provider>;
}

class WidgetErrorBoundary extends Component<{ title: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <WidgetFallback title={this.props.title} error="Couldn’t display this widget." />
      : this.props.children;
  }
}

export function DashboardWidget({
  widget,
  range,
}: {
  widget: DashboardLayout["widgets"][number];
  range: Range;
}) {
  const sources = useContext(SourcesContext);
  const { Component: Content, title } = widgetRegistry[widget.widgetId];

  return (
    <WidgetErrorBoundary key={JSON.stringify([widget.widgetId, range, widget.config])} title={title}>
      <Content config={widget.config} range={range} sources={sources} />
    </WidgetErrorBoundary>
  );
}
