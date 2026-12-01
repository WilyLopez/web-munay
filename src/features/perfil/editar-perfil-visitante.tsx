"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { actualizarPerfilVisitante } from "./acciones";

export function EditarPerfilVisitante({
  nombre,
  correo,
}: {
  nombre: string;
  correo: string;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [valor, cambiarValor] = useState(nombre);
  const [estado, cambiarEstado] = useState<{ ok: boolean; mensaje: string }>({
    ok: false,
    mensaje: "",
  });
  const [pendiente, iniciar] = useTransition();

  const nombreNormalizado = valor.trim().replace(/\s+/g, " ");
  const formatoValido =
    nombreNormalizado.length >= 2 &&
    nombreNormalizado.length <= 120 &&
    /\p{L}/u.test(nombreNormalizado);

  function abrir() {
    cambiarValor(nombre);
    cambiarEstado({ ok: false, mensaje: "" });
    modal.current?.showModal();
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!formatoValido || pendiente || nombreNormalizado === nombre) return;
    const datos = new FormData();
    datos.set("nombreCompleto", nombreNormalizado);
    iniciar(async () => {
      const res = await actualizarPerfilVisitante(
        { ok: false, mensaje: "" },
        datos,
      );
      cambiarEstado(res);
      if (res.ok) {
        router.refresh();
        setTimeout(() => {
          modal.current?.close();
        }, 700);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="inline-flex min-h-10 items-center justify-center rounded-xl border border-[#b7ccbc] bg-white px-4 text-xs font-semibold text-[#174238] transition-colors hover:bg-[#edf4ed] focus-visible:outline-2 focus-visible:outline-offset-2"
      >
        Editar perfil
      </button>

      <dialog
        ref={modal}
        aria-labelledby="editar-perfil-visitante"
        onCancel={(evento) => {
          if (pendiente) evento.preventDefault();
        }}
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl border border-[#d5e0d6] bg-white p-5 text-[#14382e] shadow-xl backdrop:bg-black/45 sm:p-7"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#edf3ec] pb-3">
          <div>
            <h2
              id="editar-perfil-visitante"
              className="font-serif text-2xl font-bold"
            >
              Tu perfil en Munay
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#526a60]">
              Este nombre se muestra junto a tus reseñas y respuestas públicas.
            </p>
          </div>
          <button
            type="button"
            disabled={pendiente}
            onClick={() => modal.current?.close()}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1.5 text-[#526a60] hover:bg-[#edf4ed]"
          >
            <svg
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              className="size-4"
              aria-hidden="true"
            >
              <path d="m6 6 8 8m0-8-8 8" />
            </svg>
          </button>
        </div>

        <form onSubmit={enviar} className="mt-5 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs font-semibold">
              <label htmlFor="campo-nombre-visitante" className="text-[#174238]">
                Nombre y apellidos
              </label>
              <span className="text-[#526a60] tabular-nums">
                {nombreNormalizado.length} / 120
              </span>
            </div>
            <input
              id="campo-nombre-visitante"
              name="nombreCompleto"
              autoComplete="name"
              required
              minLength={2}
              maxLength={120}
              value={valor}
              onChange={(evento) => cambiarValor(evento.target.value)}
              readOnly={pendiente}
              className="min-h-11 w-full rounded-xl border border-[#b7ccbc] bg-white px-3 text-sm font-normal text-[#14382e] outline-none focus:border-[#174238]"
            />
            {valor.length > 0 && !formatoValido && (
              <p className="text-xs text-rose-800">
                Usa entre 2 y 120 caracteres e incluye al menos una letra.
              </p>
            )}
          </div>

          <div className="space-y-2 rounded-2xl border border-[#dce3da] bg-[#f7faf7] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#174238]">
                Correo de acceso
              </p>
              <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#526a60] border border-[#dce3da]">
                Privado
              </span>
            </div>
            <p className="wrap-anywhere text-sm font-medium text-[#14382e]">
              {correo}
            </p>
            <div className="border-t border-[#e5eee7] pt-2">
              <Link
                href="/recuperar"
                className="text-xs font-semibold text-[#174238] underline underline-offset-4 hover:text-[#23574a]"
              >
                Cambiar o restablecer contraseña
              </Link>
            </div>
          </div>

          {estado.mensaje && (
            <p
              role={estado.ok ? "status" : "alert"}
              className={`rounded-xl border p-3 text-xs font-semibold ${
                estado.ok
                  ? "border-emerald-200 bg-emerald-50 text-emerald-950"
                  : "border-rose-200 bg-rose-50 text-rose-950"
              }`}
            >
              {estado.mensaje}
            </p>
          )}

          <div className="flex flex-col-reverse gap-2 border-t border-[#edf3ec] pt-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              disabled={pendiente}
              onClick={() => modal.current?.close()}
              className="min-h-10 rounded-xl border border-[#b7ccbc] px-4 text-xs font-semibold text-[#174238] hover:bg-[#edf4ed] disabled:opacity-60"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                pendiente || !formatoValido || nombreNormalizado === nombre
              }
              className="min-h-10 rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
            >
              {pendiente ? "Guardando…" : "Guardar cambios"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
