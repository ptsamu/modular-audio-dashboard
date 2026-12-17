"use client";

import { Grip } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import {
  ResponsiveGridLayout,
  getBreakpointFromWidth,
  useContainerWidth,
  type Layout,
} from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import styles from "./preview-grid.module.css";
import type { GridSection } from "./preview-grid";

const breakpoints = { lg: 959, md: 719, sm: 0 } as const;
const columns = { lg: 12, md: 8, sm: 4 } as const;
type Breakpoint = keyof typeof breakpoints;
type Layouts = Record<Breakpoint, Layout>;

const defaultLayouts: Layouts = {
  lg: [
    { i: "kpis", x: 0, y: 0, w: 12, h: 4, minW: 12, minH: 4 },
    { i: "revenue", x: 0, y: 4, w: 8, h: 11, minW: 5, minH: 9 },
    { i: "activity", x: 8, y: 4, w: 4, h: 11, minW: 3, minH: 8 },
    { i: "transactions", x: 0, y: 15, w: 12, h: 10, minW: 6, minH: 7 },
  ],
  md: [
    { i: "kpis", x: 0, y: 0, w: 8, h: 4, minW: 8, minH: 4 },
    { i: "revenue", x: 0, y: 4, w: 5, h: 11, minW: 4, minH: 9 },
    { i: "activity", x: 5, y: 4, w: 3, h: 11, minW: 3, minH: 8 },
    { i: "transactions", x: 0, y: 15, w: 8, h: 10, minW: 5, minH: 7 },
  ],
  sm: [
    { i: "kpis", x: 0, y: 0, w: 4, h: 8, minW: 4, minH: 8 },
    { i: "revenue", x: 0, y: 8, w: 4, h: 11, minW: 4, minH: 9 },
    { i: "activity", x: 0, y: 19, w: 4, h: 11, minW: 4, minH: 8 },
    { i: "transactions", x: 0, y: 30, w: 4, h: 10, minW: 4, minH: 7 },
  ],
};

const storageKey = "modular.dashboard.preview.layouts.v1";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

function restoreLayout(layout: unknown, breakpoint: Breakpoint): Layout {
  const preset = defaultLayouts[breakpoint];
  if (!Array.isArray(layout)) return preset;

  return preset.map((item) => {
    const saved: unknown = layout.find((entry: unknown) => isRecord(entry) && entry.i === item.i);
    if (!isRecord(saved)) return item;

    const { x, y, w, h } = saved;
    if (
      !isInteger(x) || !isInteger(y) || !isInteger(w) || !isInteger(h) ||
      x < 0 || y < 0 || w < (item.minW ?? 1) || h < (item.minH ?? 1) ||
      x + w > columns[breakpoint]
    ) {
      return item;
    }

    return { ...item, x, y, w, h };
  });
}

function readSavedLayouts(): Layouts {
  try {
    const stored = window.localStorage.getItem(storageKey);
    const parsed: unknown = stored ? JSON.parse(stored) : null;
    if (isRecord(parsed)) {
      return {
        lg: restoreLayout(parsed.lg, "lg"),
        md: restoreLayout(parsed.md, "md"),
        sm: restoreLayout(parsed.sm, "sm"),
      };
    }
  } catch {
    return defaultLayouts;
  }

  return defaultLayouts;
}

type PreviewGridClientProps = {
  sections: readonly GridSection[];
  editing: boolean;
  resetVersion: number;
  fallback: ReactNode;
};

export default function PreviewGridClient({ sections, editing, resetVersion, fallback }: PreviewGridClientProps) {
  const { width, containerRef, mounted } = useContainerWidth({ measureBeforeMount: true });
  const [preview, setPreview] = useState(() => ({ resetVersion, layouts: readSavedLayouts() }));

  if (preview.resetVersion !== resetVersion) {
    setPreview({ resetVersion, layouts: defaultLayouts });
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(preview.layouts));
    } catch {
      // The preview layout still works when storage is unavailable.
    }
  }, [preview.layouts]);

  const breakpoint = getBreakpointFromWidth(breakpoints, width);

  function savePlacement(layout: Layout) {
    setPreview((current) => ({
      ...current,
      layouts: { ...current.layouts, [breakpoint]: layout },
    }));
  }

  return (
    <div ref={containerRef}>
      {mounted && width > 0 ? (
        <ResponsiveGridLayout
          className={styles.interactiveGrid}
          width={width}
          breakpoint={breakpoint}
          breakpoints={breakpoints}
          cols={columns}
          rowHeight={16}
          margin={[16, 16]}
          containerPadding={[0, 0]}
          layouts={preview.layouts}
          dragConfig={{ enabled: editing, handle: ".widget-drag-handle" }}
          resizeConfig={{ enabled: editing, handles: ["se"] }}
          onDragStop={savePlacement}
          onResizeStop={savePlacement}
        >
          {sections.map(({ id, content }) => (
            <div
              key={id}
              className={styles.panel}
              data-section={id}
              data-editing={editing ? "true" : undefined}
            >
              <div className={styles.content}>{content}</div>
              {editing && (
                <span className={`${styles.handle} widget-drag-handle`} title="Drag to move widget" aria-hidden="true">
                  <Grip size={15} />
                </span>
              )}
            </div>
          ))}
        </ResponsiveGridLayout>
      ) : fallback}
    </div>
  );
}
