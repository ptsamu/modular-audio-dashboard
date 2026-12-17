import { ChevronRight, LayoutDashboard, LogOut, Plug, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { signOut } from "@/auth";
import { listWorkspaces, type getWorkspaceContext, type requireUser } from "@/server/workspace-access";
import { ManagementFrame, ManagementThemeButton } from "./management-frame";
import styles from "./management.module.css";

type WorkspaceContext = NonNullable<Awaited<ReturnType<typeof getWorkspaceContext>>>;
type WorkspaceUser = Awaited<ReturnType<typeof requireUser>>;

export function roleLabel(role: string) {
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
}

export async function WorkspaceShell({
  user,
  workspace,
  page,
  children,
}: Readonly<{ user: WorkspaceUser; workspace: WorkspaceContext; page: "Dashboards" | "Members" | "Stripe"; children: ReactNode }>) {
  const basePath = `/w/${encodeURIComponent(workspace.slug)}`;
  const workspaces = await listWorkspaces(user.id);
  const displayName = user.name ?? user.email;
  const initials = displayName.trim().split(/\s+/).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("");
  const sections = [
    { label: "Dashboards", href: `${basePath}/dashboards`, icon: LayoutDashboard },
    { label: "Members", href: `${basePath}/members`, icon: Users },
    ...(workspace.role === "ADMIN" ? [{ label: "Stripe", href: `${basePath}/stripe`, icon: Plug }] : []),
  ];

  async function logOut() {
    "use server";
    await signOut({ redirectTo: "/sign-in" });
  }

  return (
    <ManagementFrame>
      <a className="skip-link" href="#management-main">Skip to content</a>
      <aside className="sidebar" aria-label="Workspace navigation">
        <div className="sidebar-top">
          <Link className="wordmark" href="/" aria-label="Modular Audio dashboard home">
            <Image src="/brand/modular-wordmark-white.png" alt="" width={1267} height={257} unoptimized />
          </Link>
        </div>
        <div className="workspace">
          <span className="workspace-icon">
            <Image src="/brand/modular-mark.svg" alt="" width={19} height={19} />
          </span>
          <div className={styles.railName}>
            <strong>{workspace.name}</strong>
            <small>{roleLabel(workspace.role)}</small>
          </div>
        </div>
        <nav className="workspace-nav" aria-label="Workspace pages">
          <p>Workspace</p>
          {sections.map(({ label, href, icon: Icon }) => (
            <Link key={href} href={href} className="nav-item" aria-current={label === page ? "page" : undefined}>
              <Icon size={17} strokeWidth={1.8} aria-hidden="true" /> {label}
              {label === page && <ChevronRight className="nav-chevron" size={14} aria-hidden="true" />}
            </Link>
          ))}
        </nav>
        {workspaces.length > 1 && (
          <nav className="workspace-nav" aria-label="Switch workspace">
            <p>Workspaces</p>
            {workspaces.map((item) => (
              <Link
                className="nav-item"
                key={item.slug}
                href={`/w/${encodeURIComponent(item.slug)}/dashboards`}
                aria-current={item.slug === workspace.slug ? "location" : undefined}
              >
                <span className={styles.railName}>{item.name}</span>
              </Link>
            ))}
          </nav>
        )}
        <div className="sidebar-footer">
          <div className="avatar" aria-hidden="true">{initials}</div>
          <div className={styles.railName}><strong>{displayName}</strong><small>{roleLabel(workspace.role)}</small></div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>{workspace.name}</span><ChevronRight size={13} aria-hidden="true" /><strong>{page}</strong>
          </div>
          <div className="topbar-actions">
            <ManagementThemeButton />
            <form action={logOut}>
              <button type="submit" aria-label="Sign out" className={`${styles.button} ${styles.quiet} ${styles.logout}`}>
                <LogOut size={15} aria-hidden="true" /> <span>Sign out</span>
              </button>
            </form>
          </div>
        </header>
        <nav className={styles.mobileNav} aria-label="Workspace pages">
          {sections.map(({ label, href }) => (
            <Link key={href} href={href} aria-current={label === page ? "page" : undefined}>{label}</Link>
          ))}
          {workspaces.length > 1 && (
            <details>
              <summary>Workspaces</summary>
              <div>
                {workspaces.map((item) => (
                  <Link key={item.slug} href={`/w/${encodeURIComponent(item.slug)}/dashboards`}>
                    {item.name}
                  </Link>
                ))}
              </div>
            </details>
          )}
        </nav>
        <main id="management-main" className="dashboard-main" tabIndex={-1}>
          {children}
        </main>
      </div>
    </ManagementFrame>
  );
}
