"use client";

import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { useTheme } from "@/components/theme-provider";
import styles from "./management.module.css";

export function ManagementFrame({
  children,
  auth = false,
}: Readonly<{ children: ReactNode; auth?: boolean }>) {
  const { theme } = useTheme();

  return (
    <div className={`dashboard-shell ${auth ? styles.authRoot : styles.workspaceRoot}`} data-theme={theme}>
      {children}
    </div>
  );
}

export function ManagementThemeButton() {
  const { theme, toggleTheme } = useTheme();
  const label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button className="icon-button theme-button" type="button" onClick={toggleTheme} aria-label={label} title={label}>
      {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
    </button>
  );
}
