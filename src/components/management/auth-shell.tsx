import { ArrowUpRight } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ManagementFrame, ManagementThemeButton } from "./management-frame";
import styles from "./management.module.css";

export function AuthShell({
  title,
  description,
  children,
}: Readonly<{ title: string; description: string; children: ReactNode }>) {
  return (
    <ManagementFrame auth>
      <div className={styles.authLayout}>
        <aside className={styles.authBrand} aria-label="Modular Audio">
          <Image src="/brand/modular-wordmark-white.png" alt="Modular" width={1267} height={257} unoptimized />
          <div className={styles.authArt} aria-hidden="true"><i /><i /><i /><i /></div>
          <div className={styles.authBrandBottom}>
            <Image src="/brand/modular-icon.svg" alt="" width={36} height={36} />
            <span>Modular Audio</span>
          </div>
        </aside>
        <main className={styles.authMain}>
          <div className={styles.authTools}><ManagementThemeButton /></div>
          <div className={styles.authCard}>
            <h1>{title}</h1>
            <p className={styles.lede}>{description}</p>
            {children}
            <Link href="/demo" className={styles.demoLink}>Explore the sample dashboard <ArrowUpRight size={14} /></Link>
          </div>
        </main>
      </div>
    </ManagementFrame>
  );
}
