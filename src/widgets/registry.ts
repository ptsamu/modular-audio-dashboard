import { z } from "zod";
import { dataTableWidget } from "./data-table";
import { lineChartWidget } from "./line-chart";
import { recentActivityWidget } from "./recent-activity";
import { statCardWidget } from "./stat-card";

export const widgetRegistry = {
  "stat-card": statCardWidget,
  "line-chart": lineChartWidget,
  "data-table": dataTableWidget,
  "recent-activity": recentActivityWidget,
};

export type WidgetId = keyof typeof widgetRegistry;

export function isWidgetId(value: string): value is WidgetId {
  return Object.hasOwn(widgetRegistry, value);
}

export const widgetIdSchema = z.custom<WidgetId>(
  (value) => typeof value === "string" && isWidgetId(value),
  { message: "Unknown widget" },
);
