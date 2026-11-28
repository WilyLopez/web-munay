import type { Metadata } from "next";
import { Suspense } from "react";
import { IndicadorNavegacion } from "@/features/navegacion/indicador-navegacion";
import "./globals.css";

export const metadata: Metadata = {
  title: "Munay",
  description: "Explora los destinos turísticos de Lambayeque.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-PE">
      <body>
        <Suspense fallback={null}>
          <IndicadorNavegacion />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
