import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NavigationInput } from "./store-link";
import "@fontsource-variable/fraunces/standard.css";
import "@fontsource-variable/dm-sans";
import "./globals.css";
import "./commerce.css";
import "./account.css";
import "./home.css";
import "./shipping.css";
import "./atencion-al-cliente/support.css";
import "./motion.css";

export const metadata: Metadata = {
  title: "Centro Comercial Raíces",
  description: "Descubre los talleres de Raíces y explora su catálogo de demostración de marroquinería, bordados, tejidos y más.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO" data-scroll-behavior="smooth">
      <body><NavigationInput />{children}</body>
    </html>
  );
}
