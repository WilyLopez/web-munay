"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { EditorBeneficio } from "./gestion";
import {
  AjusteRapidoCupos,
  ControlEstadoBeneficio,
  HistorialBeneficio,
  ModeracionBeneficio,
} from "./controles-beneficios";
import type { Beneficio } from "./tipos";

export function EditorBeneficioModal({
  beneficio,
  destinos,
  superadmin,
  volver,
  hoyPeru,
  enTreintaDiasPeru,
}: {
  beneficio?: Beneficio;
  destinos: Beneficio["destino"][];
  superadmin: boolean;
  volver: string;
  hoyPeru: string;
  enTreintaDiasPeru: string;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [dirty, cambiarDirty] = useState(false);
  const descartar = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (dialogo.current && !dialogo.current.open) dialogo.current.showModal();
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [dirty]);

  function cerrar() {
    if (dirty) descartar.current?.showModal();
    else router.replace(volver, { scroll: false });
  }

  return (
    <dialog
      ref={dialogo}
      onCancel={(e) => {
        if (e.target === e.currentTarget) {
          e.preventDefault();
          cerrar();
        }
      }}
      aria-labelledby="editor-beneficio-titulo"
      className="detalle-opinion-munay fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-none overflow-y-auto overscroll-contain border-0 bg-white p-0 text-[#14382e] shadow-2xl backdrop:bg-[#102e27]/45 sm:w-[min(46rem,95vw)]"
    >
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-[#dce3da] bg-white px-5 py-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526a60]">
            Programa de beneficios Munay
          </p>
          <h2
            id="editor-beneficio-titulo"
            className="mt-0.5 truncate font-serif text-xl font-bold"
          >
            {beneficio ? "Gestionar beneficio" : "Configurar nuevo beneficio"}
          </h2>
        </div>
        <button
          type="button"
          onClick={cerrar}
          className="min-h-10 rounded-xl border border-[#c7d7cb] px-3.5 text-xs font-semibold hover:bg-[#edf4ed]"
        >
          Cerrar
        </button>
      </header>

      <div className="space-y-6 p-5 sm:p-6">
        {beneficio && (
          <div className="space-y-3 rounded-2xl border border-[#dce3da] bg-[#fbfcf8] p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#14382e]">
                  {beneficio.nombre}
                </h3>
                <p className="mt-0.5 text-xs text-[#526a60]">
                  {beneficio.destino.nombre} · {beneficio.local}
                </p>
              </div>
              {!dirty && (
                <div className="flex flex-wrap items-center gap-2">
                  {superadmin && <ModeracionBeneficio beneficio={beneficio} />}
                  <AjusteRapidoCupos beneficio={beneficio} />
                  <ControlEstadoBeneficio beneficio={beneficio} />
                </div>
              )}
            </div>

            {beneficio.estado === "rechazado" && beneficio.motivoRechazo && (
              <div
                role="alert"
                className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-950"
              >
                <p className="font-bold">Observación de revisión:</p>
                <p className="mt-1 leading-relaxed">{beneficio.motivoRechazo}</p>
              </div>
            )}

            <p className="text-xs leading-relaxed text-[#526a60]">
              Pausar o ajustar cupos conserva la aprobación vigente y los
              comprobantes ya emitidos. Editar puntos, valor o condiciones
              requiere una nueva aprobación.
            </p>
          </div>
        )}

        <EditorBeneficio
          key={beneficio?.actualizadoEn ?? "nuevo"}
          beneficio={beneficio}
          destinos={destinos}
          superadmin={superadmin}
          hoyPeru={hoyPeru}
          enTreintaDiasPeru={enTreintaDiasPeru}
          onDirtyChange={cambiarDirty}
          onGuardado={() => {
            cambiarDirty(false);
            router.replace(volver, { scroll: false });
          }}
        />

        {beneficio && (
          <HistorialBeneficio key={beneficio.actualizadoEn} id={beneficio.id} />
        )}
      </div>

      <dialog
        ref={descartar}
        aria-labelledby="descartar-beneficio-titulo"
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl bg-white p-6 text-[#14382e] shadow-xl backdrop:bg-black/40"
      >
        <h3 id="descartar-beneficio-titulo" className="text-xl font-semibold">
          Tienes cambios sin guardar
        </h3>
        <p className="mt-3 text-sm text-[#465a50]">
          Puedes seguir configurando el beneficio o cerrar y descartar los
          cambios de este formulario.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => descartar.current?.close()}
            className="min-h-10 rounded-xl border border-[#c7d7cb] px-4 text-xs font-semibold"
          >
            Seguir editando
          </button>
          <button
            type="button"
            onClick={() => router.replace(volver, { scroll: false })}
            className="min-h-10 rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white"
          >
            Descartar y cerrar
          </button>
        </div>
      </dialog>
    </dialog>
  );
}
