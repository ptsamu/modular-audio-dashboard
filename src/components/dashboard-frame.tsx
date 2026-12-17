"use client";

import { CalendarDays, ChevronRight, LayoutDashboard, Menu, Moon, Sun, Users, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useTheme } from "@/components/theme-provider";
import type { Range } from "@/components/dashboard-widgets";
import { DashboardGrid, type DashboardGridProps } from "@/components/dashboard-grid";
import styles from "./dashboard-frame.module.css";

type DashboardFrameProps = Omit<DashboardGridProps, "range"> & {
  dashboardName: string;
  workspaceName: string;
  memberName: string;
  role: "ADMIN" | "EDITOR" | "VIEWER";
  logout: () => Promise<void>;
};

const ranges: { value: Range; label: string; comparison: string }[] = [
  { value: "7d", label: "Last 7 days", comparison: "previous 7 days" },
  { value: "30d", label: "Last 30 days", comparison: "previous 30 days" },
  { value: "90d", label: "Last 90 days", comparison: "previous 90 days" },
];

function isRange(value: string): value is Range {
  return ranges.some((range) => range.value === value);
}

export function DashboardFrame({ dashboardName, workspaceName, memberName, role, logout, ...grid }: DashboardFrameProps) {
  const { theme, toggleTheme } = useTheme();
  const [range, setRange] = useState<Range>("30d");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const workspacePath = `/w/${encodeURIComponent(grid.workspaceSlug)}`;
  const dashboardPath = `${workspacePath}/dashboards`;
  const initials = memberName.split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");

  return (
    <div className="dashboard-shell" data-theme={theme}>
      <a className="skip-link" href="#dashboard-content">Skip to dashboard</a>
      {sidebarOpen && (
        <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />
      )}
      <aside className="sidebar" id="dashboard-navigation" data-open={sidebarOpen}>
        <div className="sidebar-top">
          <Link className="wordmark" href={dashboardPath} aria-label="Modular Audio dashboards">
            <Image src="/brand/modular-wordmark-white.png" alt="" width={1267} height={257} unoptimized />
          </Link>
          <button className="mobile-close icon-button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>
        <div className="workspace">
          <span className="workspace-icon" aria-hidden="true">
            <Image src="/brand/modular-mark.svg" alt="" width={19} height={19} />
          </span>
          <div><strong>{workspaceName}</strong><small>Workspace</small></div>
        </div>

        <nav className="workspace-nav" aria-label="Workspace">
          <p>Workspace</p>
          <Link className="nav-item" href={dashboardPath}><LayoutDashboard size={17} aria-hidden="true" />Dashboards</Link>
          <span className="nav-item" aria-current="page">
            <ChevronRight size={16} aria-hidden="true" />
            <span className={styles.truncated}>{dashboardName}</span>
          </span>
          <Link className="nav-item" href={`${workspacePath}/members`}><Users size={17} aria-hidden="true" />Members</Link>
          {role === "ADMIN" && (
            <Link className="nav-item" href={`${workspacePath}/stripe`}>
              <span className={styles.stripeMark} aria-hidden="true">S</span>Stripe
            </Link>
          )}
        </nav>

        <div className="sidebar-footer">
          <div className="avatar" aria-hidden="true">{initials}</div>
          <div className={styles.account}><strong className={styles.truncated}>{memberName}</strong><small>{role.toLowerCase()}</small></div>
          <form action={logout} className={styles.logout}><button type="submit">Sign out</button></form>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-start">
            <button className="mobile-menu icon-button" aria-label="Open navigation" aria-controls="dashboard-navigation" aria-expanded={sidebarOpen} onClick={() => setSidebarOpen(true)}>
              <Menu size={19} />
            </button>
            <div className="breadcrumbs" aria-label="Breadcrumb">
              <LayoutDashboard size={15} aria-hidden="true" />
              <Link href={dashboardPath}>Dashboards</Link>
              <ChevronRight size={13} aria-hidden="true" />
              <strong className={styles.truncated}>{dashboardName}</strong>
            </div>
          </div>
          <div className="topbar-actions">
            {role === "VIEWER" && <span className={styles.viewOnly}>View only</span>}
            <button className="icon-button theme-button" aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"} onClick={toggleTheme}>
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>

        <main id="dashboard-content" className="dashboard-main" tabIndex={-1}>
          <section className="hero" aria-labelledby="dashboard-heading">
            <div className="hero-art" aria-hidden="true"><i /><i /><i /><i /></div>
            <div className={`hero-content ${styles.heroContent}`}>
              <p className="hero-period">{workspaceName}</p>
              <h1 id="dashboard-heading">{dashboardName}</h1>
              <p className="hero-description">Track revenue, orders, and customer activity.</p>
            </div>
            <div className="hero-actions">
              <label className={`button button-subtle ${styles.period}`}>
                <CalendarDays size={16} aria-hidden="true" />
                <select aria-label="Reporting period" value={range} onChange={(event) => {
                  if (isRange(event.target.value)) setRange(event.target.value);
                }}>
                  {ranges.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            </div>
          </section>
          <div className="section-heading">
            <h2>Performance</h2>
            <span>Compared to {ranges.find((option) => option.value === range)?.comparison}</span>
          </div>
          <DashboardGrid key={grid.dashboardId} {...grid} range={range} />
        </main>
      </div>
    </div>
  );
}
