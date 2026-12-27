import type { ReactNode } from "react";
import Link from "next/link";
import { logoutStaff } from "./actions";
import { inboxPath, readStaff } from "./staff-api";
import styles from "./inbox.module.css";

export const metadata = { title: "Central de PQRS | Raíces", robots: { index: false, follow: false } };

export default async function InboxLayout({ children }: { children: ReactNode }) {
  const staff = await readStaff();
  return <div className={styles.shell}>
    <header className={styles.header}>
      <Link href={inboxPath} className={styles.wordmark}>Raíces <span>Central de PQRS</span></Link>
      {"data" in staff ? <form action={logoutStaff} className={styles.session}>
        <span>{staff.data.name}</span>
        <button type="submit">Cerrar sesión</button>
      </form> : <Link href="/">Volver a Raíces</Link>}
    </header>
    <main className={styles.main}>{children}</main>
  </div>;
}
