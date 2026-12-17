import styles from "./dashboard-grid.module.css";

export function DashboardGridSkeleton() {
  return (
    <div className={styles.skeletonGrid} role="status" aria-label="Loading dashboard widgets">
      <span className={styles.skeletonMetrics} />
      <span />
      <span />
      <span className={styles.skeletonTable} />
    </div>
  );
}
