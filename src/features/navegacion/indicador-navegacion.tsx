"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Icono } from "@/features/ui/iconos";

export function IndicadorNavegacion() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const claveRutaActual = `${pathname}?${searchParams.toString()}`;

  const [navegandoDesde, setNavegandoDesde] = useState<string | null>(null);
  const [destinoTexto, setDestinoTexto] = useState("Cargando destino…");

  const navegando = navegandoDesde !== null && navegandoDesde === claveRutaActual;

  // Escuchar clics globales en enlaces internos para dar feedback instantáneo (0ms)
  useEffect(() => {
    let temporizadorSeguridad: NodeJS.Timeout | null = null;

    const manejarClic = (evento: MouseEvent) => {
      // Ignorar si el usuario presionó teclas modificadoras (abrir en nueva pestaña)
      if (
        evento.defaultPrevented ||
        evento.button !== 0 ||
        evento.metaKey ||
        evento.ctrlKey ||
        evento.shiftKey ||
        evento.altKey
      ) {
        return;
      }

      const enlace = (evento.target as HTMLElement).closest("a");
      if (!enlace || !enlace.href) return;

      // Ignorar enlaces que abren en otra pestaña o descargas
      if (enlace.target === "_blank" || enlace.hasAttribute("download")) return;

      try {
        const urlActual = new URL(window.location.href);
        const urlDestino = new URL(enlace.href, window.location.href);

        // Ignorar enlaces externos
        if (urlDestino.origin !== urlActual.origin) return;

        // Ignorar si solo cambia el hash (#seccion) dentro de la misma página
        if (
          urlDestino.pathname === urlActual.pathname &&
          urlDestino.search === urlActual.search &&
          urlDestino.hash
        ) {
          return;
        }

        // Si es la misma URL exacta sin hash, no mostrar
        if (
          urlDestino.pathname === urlActual.pathname &&
          urlDestino.search === urlActual.search
        ) {
          return;
        }

        // Extraer un nombre descriptivo del destino si existe
        const ariaLabel = enlace.getAttribute("aria-label") || "";
        const textoEnlace = enlace.textContent?.trim() || "";

        let texto = "Cargando destino…";
        if (ariaLabel.toLowerCase().includes("ver detalles de")) {
          texto = `Abriendo ${ariaLabel.replace(/ver detalles de /i, "").trim()}…`;
        } else if (urlDestino.pathname.startsWith("/destinos/")) {
          texto = "Abriendo ficha del destino…";
        } else if (urlDestino.pathname === "/destinos") {
          texto = "Cargando catálogo…";
        } else if (urlDestino.pathname.startsWith("/administracion")) {
          texto = "Cargando administración…";
        } else if (textoEnlace && textoEnlace.length > 2 && textoEnlace.length < 35) {
          texto = `Cargando ${textoEnlace}…`;
        }

        const rutaOrigen = `${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`;
        setDestinoTexto(texto);
        setNavegandoDesde(rutaOrigen);

        if (temporizadorSeguridad) clearTimeout(temporizadorSeguridad);
        temporizadorSeguridad = setTimeout(() => {
          setNavegandoDesde(null);
        }, 8000);
      } catch {
        // En caso de URLs no parseables, no intervenir
      }
    };

    document.addEventListener("click", manejarClic, { capture: true });

    return () => {
      document.removeEventListener("click", manejarClic, { capture: true });
      if (temporizadorSeguridad) clearTimeout(temporizadorSeguridad);
    };
  }, []);

  if (!navegando) return null;

  return (
    <>
      {/* Barra de progreso superior discreta y ultrarrápida */}
      <div
        aria-hidden="true"
        className="fixed top-0 inset-x-0 z-[9999] h-[2.5px] pointer-events-none overflow-hidden bg-transparent"
      >
        <div className="h-full w-full bg-linear-to-r from-emerald-500 via-teal-400 to-[#174238] animacion-progreso-superior shadow-xs" />
      </div>

      {/* Mini pantalla / cápsula de carga inferior (no invasiva, da feedback inmediato) */}
      <aside
        role="status"
        aria-live="polite"
        className="fixed bottom-[calc(1.5rem+env(safe-area-inset-bottom))] inset-x-0 mx-auto z-[9999] flex w-fit max-w-[92vw] items-center gap-3.5 rounded-full bg-[#174238]/95 px-5 py-3 text-white shadow-2xl backdrop-blur-md border border-white/20 pointer-events-none transition-all duration-300"
      >
        {/* Indicador de pulso activo */}
        <span className="relative flex h-3.5 w-3.5 shrink-0" aria-hidden="true">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
          <span className="relative inline-flex h-3.5 w-3.5 rounded-full bg-emerald-400" />
        </span>

        {/* Texto informativo */}
        <span className="text-xs sm:text-sm font-semibold tracking-wide text-white truncate max-w-[15rem] sm:max-w-xs drop-shadow-xs">
          {destinoTexto}
        </span>

        {/* Mini animación de ida: pista con elemento viajero */}
        <div
          aria-hidden="true"
          className="relative h-1.5 w-16 sm:w-24 overflow-hidden rounded-full bg-white/25"
        >
          <div className="absolute inset-y-0 w-8 rounded-full bg-emerald-300 shadow-sm animacion-viaje-ida" />
        </div>

        <Icono nombre="arrow-right" tamano={14} className="text-emerald-300" />
      </aside>
    </>
  );
}
