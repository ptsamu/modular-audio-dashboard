import { z } from "zod";
import { widgetIdSchema, widgetRegistry, type WidgetId } from "./registry";
import type { Breakpoint } from "./types";

export const gridColumns = { lg: 12, md: 8, sm: 4 } as const;
export const gridBreakpoints = { lg: 959, md: 719, sm: 0 } as const;
export const maxWidgets = 24;
export const maxGridRows = 1000;

const breakpoints: Breakpoint[] = ["lg", "md", "sm"];
const instanceId = z.string().min(1).max(64).regex(/^[a-zA-Z0-9_-]+$/);

const widgetSchema = z.strictObject({
  id: instanceId,
  widgetId: widgetIdSchema,
  config: z.record(z.string(), z.unknown()),
}).transform((widget, context) => {
  const parsed = widgetRegistry[widget.widgetId].configSchema.safeParse(widget.config);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      context.addIssue({ code: "custom", path: ["config", ...issue.path], message: issue.message });
    }
    return z.NEVER;
  }

  const config: Record<string, unknown> = parsed.data;
  return { ...widget, config };
});

const placementSchema = z.strictObject({
  i: instanceId,
  x: z.int().min(0).max(gridColumns.lg - 1),
  y: z.int().min(0).max(maxGridRows - 1),
  w: z.int().min(1).max(gridColumns.lg),
  h: z.int().min(1).max(maxGridRows),
});

export const layoutSchema = z.strictObject({
  widgets: z.array(widgetSchema).max(maxWidgets),
  placements: z.strictObject({
    lg: z.array(placementSchema).max(maxWidgets),
    md: z.array(placementSchema).max(maxWidgets),
    sm: z.array(placementSchema).max(maxWidgets),
  }),
}).superRefine(({ widgets, placements }, context) => {
  const widgetMap = new Map<string, WidgetId>();
  widgets.forEach(({ id, widgetId }, index) => {
    if (widgetMap.has(id)) {
      context.addIssue({ code: "custom", path: ["widgets", index, "id"], message: "Duplicate widget instance" });
    }
    widgetMap.set(id, widgetId);
  });

  for (const breakpoint of breakpoints) {
    const placed = new Set<string>();
    const entries = placements[breakpoint];
    entries.forEach(({ i, x, y, w, h }, index) => {
      const path = ["placements", breakpoint, index];
      const widgetId = widgetMap.get(i);
      if (!widgetId || placed.has(i)) {
        context.addIssue({ code: "custom", path, message: "Placement must reference a unique widget instance" });
        return;
      }
      placed.add(i);
      const { minW, minH } = getWidgetSize(widgetId, breakpoint);
      if (w < minW || h < minH || x + w > gridColumns[breakpoint] || y + h > maxGridRows) {
        context.addIssue({ code: "custom", path, message: "Widget is outside the grid or below its minimum size" });
      }
    });
    if (placed.size !== widgetMap.size) {
      context.addIssue({ code: "custom", path: ["placements", breakpoint], message: "Every widget needs a placement" });
    }
  }
});

export type DashboardLayout = z.infer<typeof layoutSchema>;

export function getWidgetSize(widgetId: WidgetId, breakpoint: Breakpoint) {
  const entry = widgetRegistry[widgetId];
  const size = entry.responsiveSizes?.[breakpoint]?.size ?? entry.defaultSize;
  const minSize = entry.responsiveSizes?.[breakpoint]?.minSize ?? entry.minSize ?? { w: 1, h: 1 };
  return {
    w: Math.min(gridColumns[breakpoint], size.w),
    h: size.h,
    minW: Math.min(gridColumns[breakpoint], minSize.w),
    minH: minSize.h,
  };
}

export const starterLayout: DashboardLayout = layoutSchema.parse({
  widgets: [
    { id: "kpis", widgetId: "stat-card", config: {} },
    { id: "revenue", widgetId: "line-chart", config: {} },
    { id: "activity", widgetId: "recent-activity", config: {} },
    { id: "transactions", widgetId: "data-table", config: {} },
  ],
  placements: {
    lg: [
      { i: "kpis", x: 0, y: 0, w: 12, h: 4 },
      { i: "revenue", x: 0, y: 4, w: 8, h: 11 },
      { i: "activity", x: 8, y: 4, w: 4, h: 11 },
      { i: "transactions", x: 0, y: 15, w: 12, h: 10 },
    ],
    md: [
      { i: "kpis", x: 0, y: 0, w: 8, h: 4 },
      { i: "revenue", x: 0, y: 4, w: 5, h: 11 },
      { i: "activity", x: 5, y: 4, w: 3, h: 11 },
      { i: "transactions", x: 0, y: 15, w: 8, h: 10 },
    ],
    sm: [
      { i: "kpis", x: 0, y: 0, w: 4, h: 8 },
      { i: "revenue", x: 0, y: 8, w: 4, h: 11 },
      { i: "activity", x: 0, y: 19, w: 4, h: 11 },
      { i: "transactions", x: 0, y: 30, w: 4, h: 10 },
    ],
  },
});
