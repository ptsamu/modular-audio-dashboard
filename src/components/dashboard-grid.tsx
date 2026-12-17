"use client";

import dynamic from "next/dynamic";
import { Check, Grip, LayoutGrid, SlidersHorizontal } from "lucide-react";
import { useRef, useState } from "react";
import {
  getWidgetSize,
  gridColumns,
  maxGridRows,
  maxWidgets,
  type DashboardLayout,
} from "@/widgets/layout";
import { widgetRegistry, type WidgetId } from "@/widgets/registry";
import { DashboardWidgetDataProvider } from "./dashboard-widget";
import type { Range } from "./dashboard-widgets";
import { DashboardGridSkeleton } from "./dashboard-grid-skeleton";
import { Button } from "./ui/button";
import { useDashboardAutosave, type SaveLayout } from "./use-dashboard-autosave";
import { AddWidgetDialog, WidgetSettingsDialog } from "./widget-dialogs";
import styles from "./dashboard-grid.module.css";
import gridStyles from "./preview-grid.module.css";

const DashboardGridClient = dynamic(() => import("./dashboard-grid-client"), {
  ssr: false,
  loading: DashboardGridSkeleton,
});

type Breakpoint = keyof DashboardLayout["placements"];
type Placement = DashboardLayout["placements"][Breakpoint][number];

export type DashboardGridProps = {
  layout: DashboardLayout;
  revision: number;
  editable: boolean;
  saveLayout?: SaveLayout;
  workspaceSlug: string;
  dashboardId: string;
  range?: Range;
};

function findPlacement(layout: DashboardLayout, breakpoint: Breakpoint, widgetId: WidgetId, id: string): Placement | undefined {
  const { w, h } = getWidgetSize(widgetId, breakpoint);
  const items = layout.placements[breakpoint];
  const bottom = items.reduce((edge, item) => Math.max(edge, item.y + item.h), 0);
  if (bottom + h <= maxGridRows) return { i: id, x: 0, y: bottom, w, h };

  for (let y = 0; y + h <= maxGridRows; y += 1) {
    for (let x = 0; x + w <= gridColumns[breakpoint]; x += 1) {
      const free = items.every((item) => x + w <= item.x || item.x + item.w <= x || y + h <= item.y || item.y + item.h <= y);
      if (free) return { i: id, x, y, w, h };
    }
  }
}

export function DashboardGrid({
  layout: initialLayout,
  revision,
  editable,
  saveLayout,
  workspaceSlug,
  dashboardId,
  range = "30d",
}: DashboardGridProps) {
  const canEdit = editable && Boolean(saveLayout);
  const { layout, status, update, flush, retry, keepMine, useSaved } = useDashboardAutosave(initialLayout, revision, canEdit ? saveLayout : undefined);
  const [editing, setEditing] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [settingsId, setSettingsId] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const lastFocused = useRef<HTMLElement | null>(null);
  const widgetToConfigure = canEdit && editing ? layout.widgets.find(({ id }) => id === settingsId) : undefined;

  function addWidget(widgetId: WidgetId) {
    if (layout.widgets.length >= maxWidgets) return `This dashboard can hold up to ${maxWidgets} widgets.`;

    const id = crypto.randomUUID();
    const lg = findPlacement(layout, "lg", widgetId, id);
    const md = findPlacement(layout, "md", widgetId, id);
    const sm = findPlacement(layout, "sm", widgetId, id);
    if (!lg || !md || !sm) return "Resize or remove a widget to make room in this layout.";

    update((current) => ({
      widgets: [...current.widgets, { id, widgetId, config: widgetRegistry[widgetId].defaultConfig }],
      placements: {
        lg: [...current.placements.lg, lg],
        md: [...current.placements.md, md],
        sm: [...current.placements.sm, sm],
      },
    }));
    return null;
  }

  function removeWidget(id: string) {
    update((current) => ({
      widgets: current.widgets.filter((widget) => widget.id !== id),
      placements: {
        lg: current.placements.lg.filter((item) => item.i !== id),
        md: current.placements.md.filter((item) => item.i !== id),
        sm: current.placements.sm.filter((item) => item.i !== id),
      },
    }));
    editButton.current?.focus();
  }

  function updatePlacement(breakpoint: Breakpoint, placements: Placement[]) {
    update((current) => {
      const previous = current.placements[breakpoint];
      const unchanged = placements.length === previous.length && placements.every((item, index) => {
        const other = previous[index];
        return item.i === other.i && item.x === other.x && item.y === other.y && item.w === other.w && item.h === other.h;
      });
      return unchanged ? current : { ...current, placements: { ...current.placements, [breakpoint]: placements } };
    });
  }

  function configureWidget(id: string) {
    lastFocused.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setSettingsId(id);
  }

  async function toggleEditing() {
    if (!editing) {
      setEditing(true);
      return;
    }

    setFinishing(true);
    if (await flush()) setEditing(false);
    setFinishing(false);
  }

  return (
    <section className={`${styles.editor} ${gridStyles.frame}`} aria-label="Dashboard widgets">
      {canEdit && (
        <div className={styles.toolbar}>
          <div className={styles.editingStatus}>
            {editing && (
              <>
                <span className={styles.editHelp}><Grip size={15} aria-hidden="true" /> Drag widgets to move them. Use a corner to resize.</span>
                <span role="status" className={styles.saveStatus}>
                  {status.phase === "saving" || finishing ? "Saving layout…"
                    : status.phase === "pending" ? "Changes pending"
                    : status.phase === "saved" ? <><Check size={14} aria-hidden="true" /> Layout saved</>
                    : null}
                </span>
              </>
            )}
          </div>
          <div className={styles.actions}>
            {editing && !finishing && <AddWidgetDialog onAdd={addWidget} />}
            <Button ref={editButton} onClick={toggleEditing} disabled={finishing}>
              {editing ? <Check size={16} aria-hidden="true" /> : <SlidersHorizontal size={16} aria-hidden="true" />}
              {editing ? "Done editing" : "Edit layout"}
            </Button>
          </div>
        </div>
      )}
      {status.phase === "error" && (
        <div className={styles.feedback}>
          <p role="alert">{status.message}</p>
          <Button variant="outline" size="sm" onClick={retry}>Retry</Button>
        </div>
      )}
      {status.phase === "conflict" && (
        <div className={styles.feedback}>
          <p role="alert">Your layout was updated in another session.</p>
          <div className={styles.actions}>
            <Button variant="outline" size="sm" onClick={useSaved}>Use saved layout</Button>
            <Button size="sm" onClick={keepMine}>Save my changes</Button>
          </div>
        </div>
      )}

      {layout.widgets.length ? (
        <DashboardWidgetDataProvider workspaceSlug={workspaceSlug} dashboardId={dashboardId} range={range}>
          <DashboardGridClient
            layout={layout}
            editing={canEdit && editing && !finishing}
            range={range}
            onPlacementChange={updatePlacement}
            onConfigure={configureWidget}
            onRemove={removeWidget}
          />
        </DashboardWidgetDataProvider>
      ) : (
        <div className={styles.empty}>
          <LayoutGrid size={25} aria-hidden="true" />
          <p>This dashboard has no widgets.</p>
        </div>
      )}

      {widgetToConfigure && (
        <WidgetSettingsDialog
          key={widgetToConfigure.id}
          widget={widgetToConfigure}
          onClose={() => setSettingsId(null)}
          onReturnFocus={() => (lastFocused.current?.isConnected ? lastFocused.current : editButton.current)?.focus()}
          onSave={(config) => {
            update((current) => ({
              ...current,
              widgets: current.widgets.map((widget) => widget.id === widgetToConfigure.id ? { ...widget, config } : widget),
            }));
            setSettingsId(null);
          }}
        />
      )}
    </section>
  );
}
