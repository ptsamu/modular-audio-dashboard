"use client";

import { Grip, Settings2, X } from "lucide-react";
import { type KeyboardEvent, useMemo, useState } from "react";
import {
  ResponsiveGridLayout,
  cloneLayout,
  getBreakpointFromWidth,
  moveElement,
  useContainerWidth,
  verticalCompactor,
  type Layout,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import {
  getWidgetSize,
  gridBreakpoints,
  gridColumns,
  maxGridRows,
  type DashboardLayout,
} from "@/widgets/layout";
import { widgetRegistry } from "@/widgets/registry";
import { DashboardWidget } from "./dashboard-widget";
import type { Range } from "./dashboard-widgets";
import { DashboardGridSkeleton } from "./dashboard-grid-skeleton";
import styles from "./dashboard-grid.module.css";
import gridStyles from "./preview-grid.module.css";

type Breakpoint = keyof DashboardLayout["placements"];
type Placement = DashboardLayout["placements"][Breakpoint][number];

type DashboardGridClientProps = {
  layout: DashboardLayout;
  editing: boolean;
  range: Range;
  onPlacementChange: (breakpoint: Breakpoint, placements: Placement[]) => void;
  onConfigure: (id: string) => void;
  onRemove: (id: string) => void;
};

const directions: Record<string, [x: number, y: number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function bound(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function withConstraints(layout: DashboardLayout, breakpoint: Breakpoint): Layout {
  const widgets = new Map(layout.widgets.map((widget) => [widget.id, widget.widgetId]));
  return layout.placements[breakpoint].map((item) => {
    const widgetId = widgets.get(item.i);
    if (!widgetId) return item;
    const { minW, minH } = getWidgetSize(widgetId, breakpoint);
    return { ...item, minW, minH };
  });
}

export default function DashboardGridClient({
  layout,
  editing,
  range,
  onConfigure,
  onRemove,
  onPlacementChange,
}: DashboardGridClientProps) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const [announcement, setAnnouncement] = useState("");
  const breakpoint = getBreakpointFromWidth(gridBreakpoints, width);
  const layouts = useMemo(() => ({
    lg: withConstraints(layout, "lg"),
    md: withConstraints(layout, "md"),
    sm: withConstraints(layout, "sm"),
  }), [layout]);

  function updatePlacements(items: Layout) {
    onPlacementChange(breakpoint, items.map(({ i, x, y, w, h }) => ({ i, x, y, w, h })));
  }

  function positionWithKeyboard(event: KeyboardEvent<HTMLButtonElement>, id: string, title: string) {
    const direction = directions[event.key];
    if (!direction) return;

    event.preventDefault();
    const [dx, dy] = direction;
    const items = cloneLayout(layouts[breakpoint]);
    const item = items.find(({ i }) => i === id);
    if (!item) return;

    const cols = gridColumns[breakpoint];
    let updated: Layout = items;
    if (event.shiftKey) {
      item.w = bound(item.w + dx, item.minW ?? 1, cols - item.x);
      item.h = bound(item.h + dy, item.minH ?? 1, maxGridRows - item.y);
    } else {
      const x = bound(item.x + dx, 0, cols - item.w);
      const y = bound(item.y + dy, 0, maxGridRows - item.h);
      updated = moveElement(items, item, x, y, true, false, "vertical", cols);
    }

    const compacted = verticalCompactor.compact(updated, cols);
    const placement = compacted.find(({ i }) => i === id);
    if (placement && compacted.every(({ y, h }) => y + h <= maxGridRows)) {
      updatePlacements(compacted);
      setAnnouncement(`${title}. Column ${placement.x + 1}, row ${placement.y + 1}. Width ${placement.w}, height ${placement.h}.`);
    }
  }

  return (
    <div ref={containerRef}>
      <div className="sr-only" role="status">{announcement}</div>
      {mounted && width > 0 ? (
        <ResponsiveGridLayout
          className={gridStyles.interactiveGrid}
          width={width}
          breakpoint={breakpoint}
          breakpoints={gridBreakpoints}
          cols={gridColumns}
          maxRows={maxGridRows}
          rowHeight={16}
          margin={[16, 16]}
          containerPadding={[0, 0]}
          layouts={layouts}
          dragConfig={{ enabled: editing, handle: ".dashboard-drag-handle" }}
          resizeConfig={{ enabled: editing, handles: ["se"] }}
          onDragStop={updatePlacements}
          onResizeStop={updatePlacements}
        >
          {layout.widgets.map((widget) => {
            const title = widgetRegistry[widget.widgetId].title;
            return (
              <div key={widget.id} className={gridStyles.panel} data-editing={editing ? "true" : undefined}>
                <div className={gridStyles.content}>
                  <DashboardWidget widget={widget} range={range} />
                </div>
                {editing && (
                  <div className={styles.widgetTools}>
                    <button
                      className={`${styles.dragHandle} dashboard-drag-handle`}
                      type="button"
                      title="Drag to move. Use the arrow keys to move, or Shift and the arrow keys to resize."
                      aria-label={`Move or resize ${title}`}
                      aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Shift+ArrowLeft Shift+ArrowRight Shift+ArrowUp Shift+ArrowDown"
                      onKeyDown={(event) => positionWithKeyboard(event, widget.id, title)}
                    >
                      <Grip size={15} aria-hidden="true" />
                    </button>
                    <button type="button" aria-label={`Settings for ${title}`} title="Widget settings" onClick={() => onConfigure(widget.id)}>
                      <Settings2 size={14} aria-hidden="true" />
                    </button>
                    <button type="button" aria-label={`Remove ${title}`} title="Remove widget" onClick={() => onRemove(widget.id)}>
                      <X size={15} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </ResponsiveGridLayout>
      ) : <DashboardGridSkeleton />}
    </div>
  );
}
