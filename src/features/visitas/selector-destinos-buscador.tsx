"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icono } from "@/features/ui/iconos";
import type { DestinoVisita } from "./tipos";

function normalizarTexto(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function SelectorDestinosBuscador({
  destinos,
  slugSeleccionado,
  esSuperAdmin = false,
}: {
  destinos: DestinoVisita[];
  slugSeleccionado: string;
  esSuperAdmin?: boolean;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [indiceActivo, setIndiceActivo] = useState(0);
  const contenedorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listaId = useId();

  useEffect(() => {
    function manejarClicExterior(e: MouseEvent) {
      if (
        contenedorRef.current &&
        !contenedorRef.current.contains(e.target as Node)
      ) {
        setAbierto(false);
      }
    }
    document.addEventListener("mousedown", manejarClicExterior);
    return () => document.removeEventListener("mousedown", manejarClicExterior);
  }, []);

  const resultados = useMemo(() => {
    const q = normalizarTexto(busqueda);
    if (!q) return destinos;
    return destinos.filter(
      (d) =>
        normalizarTexto(d.nombre).includes(q) ||
        normalizarTexto(d.slug).includes(q),
    );
  }, [destinos, busqueda]);

  const preseleccionCinco = useMemo(() => {
    const fuente = busqueda.trim() ? resultados : destinos;
    return fuente.slice(0, 5);
  }, [destinos, resultados, busqueda]);

  const destinoActual = useMemo(
    () => destinos.find((d) => d.slug === slugSeleccionado) ?? destinos[0],
    [destinos, slugSeleccionado],
  );

  const indiceSeguro = Math.min(
    indiceActivo,
    Math.max(0, resultados.length - 1),
  );

  function seleccionarDestino(slug: string) {
    setAbierto(false);
    setBusqueda("");
    router.push(`/administracion/visitas?destino=${encodeURIComponent(slug)}`);
  }

  return (
    <section
      aria-label="Buscador de destinos turísticos"
      className="rounded-3xl border border-stone-200 bg-white p-4 sm:p-5 shadow-xs space-y-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-xl bg-teal-950/10 text-teal-900">
            <Icono nombre="map-pin" tamano={16} />
          </span>
          <div>
            <h2 className="text-sm font-bold text-teal-950">
              {esSuperAdmin
                ? "Buscar destino turístico (Super Administrador)"
                : "Destinos administrados"}
            </h2>
            <p className="text-xs text-stone-600">
              Activo:{" "}
              <strong className="text-teal-950">
                {destinoActual?.nombre || "Ninguno"}
              </strong>{" "}
              · {destinos.length} destino{destinos.length === 1 ? "" : "s"}
            </p>
          </div>
        </div>
      </div>

      {/* Barra de búsqueda interactiva */}
      <div ref={contenedorRef} className="relative">
        <div className="relative flex items-center">
          <span className="pointer-events-none absolute left-3.5 text-stone-500">
            <Icono nombre="search" tamano={16} />
          </span>
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={abierto}
            aria-controls={listaId}
            aria-autocomplete="list"
            value={busqueda}
            onFocus={() => setAbierto(true)}
            onChange={(e) => {
              setBusqueda(e.target.value);
              setIndiceActivo(0);
              setAbierto(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setAbierto(true);
                setIndiceActivo((prev) =>
                  Math.min(prev + 1, Math.max(0, resultados.length - 1)),
                );
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setIndiceActivo((prev) => Math.max(prev - 1, 0));
              } else if (e.key === "Enter" && abierto && resultados[indiceSeguro]) {
                e.preventDefault();
                seleccionarDestino(resultados[indiceSeguro].slug);
              } else if (e.key === "Escape") {
                setAbierto(false);
                inputRef.current?.blur();
              }
            }}
            placeholder="Buscar destino turístico por nombre o elegir de los 5 preseleccionados…"
            className="w-full min-h-11 rounded-2xl border border-stone-300 bg-[#fafaf7] pl-10 pr-20 text-sm text-stone-900 placeholder:text-stone-400 focus:border-teal-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-900/15 transition-all"
          />
          <div className="absolute right-2 flex items-center gap-1">
            {busqueda && (
              <button
                type="button"
                onClick={() => {
                  setBusqueda("");
                  setIndiceActivo(0);
                  inputRef.current?.focus();
                }}
                aria-label="Limpiar búsqueda"
                className="flex size-8 items-center justify-center rounded-xl text-stone-500 hover:bg-stone-200/70 hover:text-stone-800 cursor-pointer"
              >
                <Icono nombre="x" tamano={14} />
              </button>
            )}
            <button
              type="button"
              onClick={() => setAbierto((v) => !v)}
              aria-label={abierto ? "Ocultar lista" : "Mostrar destinos"}
              className="flex size-8 items-center justify-center rounded-xl text-stone-600 hover:bg-stone-200/70 cursor-pointer"
            >
              <Icono
                nombre="chevron-down"
                tamano={15}
                className={`transition-transform duration-150 ${abierto ? "rotate-180" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* Desplegable con los destinos (5 preseleccionados inicialmente o filtrados) */}
        {abierto && (
          <div
            id={listaId}
            role="listbox"
            className="absolute left-0 right-0 z-40 mt-2 max-h-72 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-xl"
          >
            <p className="px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-stone-500">
              {busqueda.trim()
                ? `Resultados (${resultados.length})`
                : `Preselección (${Math.min(5, destinos.length)} destinos turísticos)`}
            </p>
            {resultados.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-stone-500">
                No se encontraron destinos que coincidan con “{busqueda}”.
              </p>
            ) : (
              <div className="mt-1 space-y-1">
                {resultados.map((dest, idx) => {
                  const activo = dest.slug === slugSeleccionado;
                  const enfocado = idx === indiceSeguro;
                  return (
                    <button
                      key={dest.id}
                      type="button"
                      role="option"
                      aria-selected={activo}
                      onMouseEnter={() => setIndiceActivo(idx)}
                      onClick={() => seleccionarDestino(dest.slug)}
                      className={`flex w-full min-h-10 items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        activo
                          ? "bg-[#174238] text-white font-semibold"
                          : enfocado
                            ? "bg-teal-50 text-teal-950 font-semibold"
                            : "text-stone-800 hover:bg-stone-100"
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icono
                          nombre={activo ? "check-circle" : "landmark"}
                          tamano={14}
                          className={activo ? "text-emerald-300" : "text-teal-800"}
                        />
                        <span className="truncate">{dest.nombre}</span>
                      </span>
                      <span
                        className={`shrink-0 text-[10px] font-mono ${
                          activo ? "text-emerald-200" : "text-stone-400"
                        }`}
                      >
                        {activo ? "Seleccionado" : "Abrir QR"}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Preselección rápida visible de los 5 destinos turísticos */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
          {busqueda.trim()
            ? "Coincidencias rápidas"
            : `Preselección rápida (${preseleccionCinco.length} destinos turísticos)`}
        </p>
        <nav
          aria-label="Preselección de destinos turísticos"
          className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5"
        >
          {preseleccionCinco.map((d) => {
            const seleccionado = slugSeleccionado === d.slug;
            return (
              <Link
                key={d.id}
                href={`?destino=${encodeURIComponent(d.slug)}`}
                aria-current={seleccionado ? "page" : undefined}
                className={`flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                  seleccionado
                    ? "border-teal-950 bg-teal-950 text-white shadow-xs"
                    : "border-stone-200 bg-[#fafaf7] text-teal-950 hover:border-teal-700 hover:bg-teal-50/70"
                }`}
              >
                <Icono
                  nombre={seleccionado ? "check" : "landmark"}
                  tamano={14}
                  className={
                    seleccionado ? "text-emerald-300" : "text-teal-800"
                  }
                />
                <span className="line-clamp-2 leading-snug">{d.nombre}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </section>
  );
}
