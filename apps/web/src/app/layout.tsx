import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import "./motion.css";

export const metadata: Metadata = {
  title: "Centro Comercial Raíces",
  description: "Descubre las siete tiendas de Raíces, conoce los oficios de Cartago y explora su catálogo de demostración.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="es-CO">
      <body>{children}</body>
    </html>
  );
}
