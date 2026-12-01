"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { FavoritoDestino } from "./favorito-destino";
import { CreditoFoto } from "./credito-foto";
import { categorias, enlaceFicha, type Destino } from "./catalogo";
import { Icono } from "@/features/ui/iconos";

const formatoCalificacion = new Intl.NumberFormat("es-PE", {
  maximumFractionDigits: 2,
});

export function TarjetaDestino({
  destino,
  tieneSesion,
  enlaceMapa,
  volver,
}: {
  destino: Destino;
  tieneSesion: boolean;
  enlaceMapa: string;
  volver: string;
}) {
  const [imagenFallida, marcarImagenFallida] = useState<string | null>(null);
  const mostrarImagen =
    destino.imagenUrl && imagenFallida !== destino.imagenUrl;
  const ficha = enlaceFicha(destino.slug, volver);
  const enlace =
    "inline-flex min-h-12 items-center rounded-lg px-3.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 transition-colors";
  const enlaceSecundario =
    "inline-flex min-h-12 items-center rounded-lg px-3.5 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-95 transition-transform";

  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#dedacf] bg-[#fffdf6] shadow-sm transition-all duration-300 hover:border-[#b9c4b9] hover:shadow-md cursor-pointer lg:hover:-translate-y-1">
      <div className="relative aspect-[16/9] bg-teal-950 overflow-hidden">
        {mostrarImagen && destino.imagenUrl ? (
          <Image
            src={destino.imagenUrl}
            alt={destino.nombre}
            fill
            unoptimized={
              !destino.imagenUrl.startsWith("/") &&
              !destino.imagenUrl.includes("wikimedia.org")
            }
            sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
            className="object-cover transition-transform duration-500 group-hover:scale-105"
            onError={() => marcarImagenFallida(destino.imagenUrl)}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-linear-to-br from-teal-900 to-emerald-700 px-5 text-center text-sm font-medium text-white">
            Sin fotografía
          </div>
        )}
        {destino.verificado && (
          <span className="relative z-10 absolute left-3 top-3 rounded-full bg-white px-3 py-1 text-xs font-semibold text-teal-900 shadow-xs">
            Verificado
          </span>
        )}
        <FavoritoDestino destino={destino} tieneSesion={tieneSesion} compacto />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="font-semibold text-[#8d402d]">
            {categorias[destino.categoria]}
          </p>
          {destino.calificacionPromedio !== null && (
            <p className="inline-flex items-center gap-1 font-medium text-[#465a50]">
              <Icono nombre="star-filled" tamano={14} className="text-amber-600" />
              <span>
                {formatoCalificacion.format(destino.calificacionPromedio)} de 5
              </span>
              {Boolean(destino.totalResenas) && (
                <span className="ms-1">
                  ({destino.totalResenas}{" "}
                  {destino.totalResenas === 1 ? "reseña" : "reseñas"})
                </span>
              )}
            </p>
          )}
        </div>
        <h2 className="wrap-anywhere font-serif text-2xl leading-tight transition-colors duration-200 group-hover:text-[#174238]">
          {destino.nombre}
        </h2>
        <p className="text-sm text-[#465a50]">{destino.ubicacion}</p>
        <p className="mb-2 line-clamp-3 text-sm leading-relaxed text-[#465a50]">
          {destino.descripcion}
        </p>
        <div className="mt-auto flex flex-wrap gap-2 border-t border-[#dedacf] pt-3">
          <Link
            href={ficha}
            prefetch={true}
            aria-label={`Ver detalles de ${destino.nombre}`}
            className={`${enlace} bg-[#174238] text-white hover:bg-[#23574a] group-hover:bg-[#23574a] after:absolute after:inset-0 after:content-['']`}
          >
            <span>Ver detalles</span>
          </Link>
          <Link
            href={enlaceMapa}
            aria-label={`Ver ${destino.nombre} en el mapa`}
            className={`relative z-10 ${enlaceSecundario} border border-[#b9c4b9] bg-white/80 hover:bg-[#e8eee6]`}
            onClick={(e) => e.stopPropagation()}
          >
            Ver en el mapa
          </Link>
        </div>
        {mostrarImagen && <CreditoFoto imagenUrl={destino.imagenUrl} />}
      </div>
    </article>
  );
}
