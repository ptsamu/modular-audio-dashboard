"use client";

import {
  Activity,
  ArrowUpRight,
  CalendarDays,
  ChartNoAxesCombined,
  Check,
  ChevronDown,
  ChevronRight,
  Grip,
  LayoutDashboard,
  Menu,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Table2,
  X,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ActivityFeed, KpiRow, RevenueChart, TransactionsTable, type Range } from "./dashboard-widgets";
import { PreviewGrid } from "./preview-grid";

const navigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "revenue", label: "Revenue", icon: ChartNoAxesCombined },
  { id: "activity", label: "Activity", icon: Activity },
  { id: "transactions", label: "Transactions", icon: Table2 },
] as const;

const periods = {
  "7d": { label: "Last 7 days", dates: "Jun 24 – Jun 30, 2026", comparison: "previous 7 days" },
  "30d": { label: "Last 30 days", dates: "Jun 1 – Jun 30, 2026", comparison: "previous 30 days" },
  "90d": { label: "Last 90 days", dates: "Apr 2 – Jun 30, 2026", comparison: "previous 90 days" },
} satisfies Record<Range, { label: string; dates: string; comparison: string }>;

const periodOptions: Range[] = ["7d", "30d", "90d"];
type Section = (typeof navigation)[number]["id"];
type Theme = "light" | "dark";
const themeKey = "modular-preview-theme";

export function DashboardPreview() {
  const [range, setRange] = useState<Range>("30d");
  const [theme, setTheme] = useState<Theme>("light");
  const [editing, setEditing] = useState(false);
  const [resetVersion, setResetVersion] = useState(0);
  const [section, setSection] = useState<Section>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [dateMenuOpen, setDateMenuOpen] = useState(false);
  const dateMenu = useRef<HTMLDivElement>(null);
  const dateButton = useRef<HTMLButtonElement>(null);
  const period = periods[range];

  useEffect(() => {
    if (localStorage.getItem(themeKey) === "dark") setTheme("dark");
  }, []);

  useEffect(() => {
    if (!dateMenuOpen) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !dateMenu.current?.contains(event.target)) setDateMenuOpen(false);
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setDateMenuOpen(false);
        dateButton.current?.focus();
      }
    }

    document.addEventListener("pointerdown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [dateMenuOpen]);

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    localStorage.setItem(themeKey, nextTheme);
  }

  function navigate(nextSection: Section) {
    setSection(nextSection);
    setSidebarOpen(false);
    const target = nextSection === "overview"
      ? document.getElementById("overview")
      : document.querySelector(`[data-section="${nextSection}"]`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="dashboard-shell" data-theme={theme}>
      <a className="skip-link" href="#overview">Skip to dashboard</a>
      {sidebarOpen && (
        <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setSidebarOpen(false)} />
      )}
      <aside className="sidebar" id="workspace-navigation" data-open={sidebarOpen}>
        <div className="sidebar-top">
          <button className="wordmark" onClick={() => navigate("overview")} aria-label="Modular Audio dashboard home">
            <Image src="/brand/modular-wordmark-white.png" alt="" width={1267} height={257} unoptimized />
          </button>
          <button className="mobile-close icon-button" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="workspace">
          <span className="workspace-icon" aria-hidden="true">
            <Image src="/brand/modular-mark.svg" alt="" width={19} height={19} />
          </span>
          <div>
            <strong>Modular Audio</strong>
            <small>Workspace</small>
          </div>
        </div>

        <nav className="workspace-nav" aria-label="Dashboard sections">
          <p>Dashboard</p>
          {navigation.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className="nav-item"
              aria-current={section === id ? "location" : undefined}
              onClick={() => navigate(id)}
            >
              <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
              {label}
              {section === id && <ChevronRight className="nav-chevron" size={14} aria-hidden="true" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="avatar" aria-hidden="true">AM</div>
          <div>
            <strong>Alex Morgan</strong>
            <small>Workspace owner</small>
          </div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-start">
            <button
              className="mobile-menu icon-button"
              aria-label="Open navigation"
              aria-controls="workspace-navigation"
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={19} />
            </button>
            <div className="breadcrumbs" aria-label="Breadcrumb">
              <LayoutDashboard size={15} aria-hidden="true" />
              <span>Dashboard</span>
              <ChevronRight size={13} aria-hidden="true" />
              <strong>Overview</strong>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="sample-indicator"><span aria-hidden="true" />Sample data</span>
            <button
              className="icon-button theme-button"
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              onClick={toggleTheme}
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
          </div>
        </header>

        <main id="overview" className="dashboard-main" tabIndex={-1}>
          <section className="hero" aria-labelledby="overview-heading">
            <div className="hero-art" aria-hidden="true"><i /><i /><i /><i /></div>
            <div className="hero-content">
              <p className="hero-period"><CalendarDays size={13} aria-hidden="true" />{period.dates}</p>
              <h1 id="overview-heading">Workspace overview</h1>
              <p className="hero-description">Track revenue, orders, and customer activity.</p>
            </div>
            <div className="hero-actions">
              <div className="date-control" ref={dateMenu}>
                <button
                  ref={dateButton}
                  className="button button-subtle"
                  aria-expanded={dateMenuOpen}
                  aria-controls="period-options"
                  onClick={() => setDateMenuOpen(!dateMenuOpen)}
                >
                  <CalendarDays size={16} aria-hidden="true" />
                  {period.label}
                  <ChevronDown size={14} aria-hidden="true" />
                </button>
                {dateMenuOpen && (
                  <div className="date-options" id="period-options" aria-label="Reporting period">
                    {periodOptions.map((option) => (
                      <button
                        key={option}
                        aria-pressed={option === range}
                        onClick={() => {
                          setRange(option);
                          setDateMenuOpen(false);
                          dateButton.current?.focus();
                        }}
                      >
                        {periods[option].label}
                        {option === range && <Check size={15} aria-hidden="true" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button className="button button-primary" onClick={() => setEditing(!editing)}>
                {editing ? <Check size={16} aria-hidden="true" /> : <SlidersHorizontal size={16} aria-hidden="true" />}
                {editing ? "Done editing" : "Edit layout"}
              </button>
            </div>
          </section>

          {editing && (
            <div className="editing-bar">
              <span><Grip size={17} aria-hidden="true" /> Drag widgets to move them. Use a corner to resize.</span>
              <button className="button button-subtle" onClick={() => setResetVersion((version) => version + 1)}>
                <RotateCcw size={15} aria-hidden="true" /> Reset layout
              </button>
            </div>
          )}

          <div className="section-heading">
            <h2>Performance</h2>
            <span><ArrowUpRight size={14} aria-hidden="true" /> Compared to {period.comparison}</span>
          </div>
          <PreviewGrid editing={editing} resetVersion={resetVersion}>
            {{
              kpis: <KpiRow range={range} />,
              revenue: <RevenueChart range={range} />,
              activity: <ActivityFeed />,
              transactions: <TransactionsTable />,
            }}
          </PreviewGrid>
        </main>
      </div>
    </div>
  );
}
