"use client";

import dynamic from "next/dynamic";
import { createContext, useContext, type ReactNode } from "react";
import styles from "./preview-grid.module.css";

const sectionIds = ["kpis", "revenue", "activity", "transactions"] as const;

export type GridSectionId = (typeof sectionIds)[number];
export type GridSection = Readonly<{ id: GridSectionId; content: ReactNode }>;

type PreviewGridProps = {
  children: Readonly<Record<GridSectionId, ReactNode>>;
  editing: boolean;
  resetVersion: number;
};

const GridFallback = createContext<ReactNode>(null);

function StaticFallback() {
  return useContext(GridFallback);
}

const InteractiveGrid = dynamic(() => import("./preview-grid-client"), {
  ssr: false,
  loading: StaticFallback,
});

export function PreviewGrid({ children, editing, resetVersion }: PreviewGridProps) {
  const sections = sectionIds.map((id) => ({ id, content: children[id] }));
  const fallback = (
    <div className={styles.staticGrid}>
      {sections.map(({ id, content }) => (
        <div key={id} className={styles.panel} data-section={id}>
          <div className={styles.content}>{content}</div>
        </div>
      ))}
    </div>
  );

  return (
    <div className={styles.frame}>
      <GridFallback.Provider value={fallback}>
        <InteractiveGrid
          sections={sections}
          editing={editing}
          resetVersion={resetVersion}
          fallback={fallback}
        />
      </GridFallback.Provider>
    </div>
  );
}
