import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/fraunces/standard.css";
import "@fontsource-variable/dm-sans";
import "./panel.css";
import "./expediente.css";

export const metadata: Metadata = { title: { default: "Panel interno | Raíces", template: "%s | Panel interno de Raíces" }, robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="es-CO"><body>{children}</body></html>;
}
