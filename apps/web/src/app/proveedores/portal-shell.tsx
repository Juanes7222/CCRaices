import type { ReactNode } from "react";
import { ArrowUpRight, CircleHelp, CircleUserRound } from "lucide-react";
import { StoreLink as Link } from "../store-link";
import { RootMark } from "../root-mark";
import styles from "./supplier.module.css";

export function PortalShell({ children }: { children: ReactNode }) {
  return <div className={styles.shell}>
    <header className={styles.header} data-portal-header>
      <Link href="/proveedores" className={styles.brand}><RootMark />Raíces <span>Proveedores</span></Link>
      <nav aria-label="Cuenta y tienda">
        <Link href="/">Ir a Raíces <ArrowUpRight aria-hidden /></Link>
        <Link href="/atencion-al-cliente" aria-label="Ayuda"><CircleHelp aria-hidden /><span>Ayuda</span></Link>
        <Link href="/mi-cuenta" aria-label="Mi cuenta"><CircleUserRound aria-hidden /><span>Mi cuenta</span></Link>
      </nav>
    </header>
    <main>{children}</main>
  </div>;
}
