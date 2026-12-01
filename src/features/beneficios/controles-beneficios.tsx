"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/use-toast";
import {
  ajustarCuposBeneficio,
  cambiarEstadoBeneficio,
  consultarHistorialBeneficio,
} from "./acciones";
import type { AuditoriaBeneficio, Beneficio } from "./tipos";

const boton =
  "inline-flex min-h-10 items-center justify-center rounded-xl border border-[#c7d7cb] bg-white px-3.5 text-xs font-semibold text-[#174238] transition-colors hover:bg-[#edf4ed] disabled:opacity-50";

const campo =
  "min-h-10 w-full rounded-xl border border-[#c7d7cb] bg-white px-3 text-sm text-[#14382e] outline-none focus:border-[#174238]";

const fecha = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Lima",
});

function fechaPeruInput(valor?: string) {
  return valor
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Lima" }).format(
        new Date(valor),
      )
    : "";
}

export function ControlEstadoBeneficio({
  beneficio,
}: {
  beneficio: Beneficio;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [error, cambiarError] = useState("");
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const puedeReanudar =
    beneficio.estado === "pausado" &&
    beneficio.aprobadoRevision === beneficio.revision &&
    beneficio.estadoVista !== "vencido";
  if (!beneficio.activo && !puedeReanudar) return null;
  const pausar = beneficio.activo;

  return (
    <>
      <button
        type="button"
        className={boton}
        onClick={() => {
          cambiarError("");
          dialogo.current?.showModal();
        }}
      >
        {pausar ? "Pausar oferta" : "Reanudar oferta"}
      </button>
      <dialog
        ref={dialogo}
        aria-labelledby={`estado-${beneficio.id}`}
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl border border-[#c7d7cb] bg-white p-6 text-[#14382e] shadow-xl backdrop:bg-black/40"
        onCancel={(e) => {
          if (pendiente) e.preventDefault();
        }}
      >
        <h3 id={`estado-${beneficio.id}`} className="text-xl font-semibold">
          {pausar
            ? "¿Pausar este beneficio?"
            : "¿Reanudar esta oferta aprobada?"}
        </h3>
        <p className="mt-3 text-sm leading-relaxed text-[#465a50]">
          {pausar
            ? "Dejará de aceptar nuevos canjes inmediatamente. Los comprobantes que ya entregaste seguirán siendo válidos con sus condiciones originales."
            : "Los visitantes podrán volver a canjear esta oferta si tiene cupos y está vigente. Se mantienen las condiciones aprobadas."}
        </p>
        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-900">
            {error}
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={pendiente}
            className={boton}
            onClick={() => dialogo.current?.close()}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={pendiente}
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
            onClick={() =>
              iniciar(async () => {
                try {
                  const resultado = await cambiarEstadoBeneficio(
                    beneficio.id,
                    pausar ? "pausar" : "reanudar",
                    beneficio.revision,
                  );
                  if (resultado.ok) {
                    dialogo.current?.close();
                    toast.info(
                      pausar
                        ? "Beneficio pausado. Ya no acepta nuevos canjes."
                        : "Beneficio reanudado y visible para visitantes.",
                    );
                    router.refresh();
                  } else {
                    cambiarError(resultado.mensaje);
                    toast.error(resultado.mensaje);
                  }
                } catch {
                  const msg =
                    "No pudimos confirmar el cambio. Actualiza para comprobar su estado antes de reintentar.";
                  cambiarError(msg);
                  toast.error(msg);
                }
              })
            }
          >
            {pendiente
              ? "Guardando…"
              : pausar
                ? "Sí, pausar oferta"
                : "Sí, reanudar oferta"}
          </button>
        </div>
      </dialog>
    </>
  );
}

export function ModeracionBeneficio({
  beneficio,
  compacto = false,
}: {
  beneficio: Beneficio;
  compacto?: boolean;
}) {
  const dialogoAprobar = useRef<HTMLDialogElement>(null);
  const dialogoRechazar = useRef<HTMLDialogElement>(null);
  const [motivo, cambiarMotivo] = useState("");
  const [error, cambiarError] = useState("");
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  const toast = useToast();

  if (beneficio.estado !== "pendiente") return null;

  function ejecutar(accion: "aprobar" | "rechazar") {
    if (accion === "rechazar" && motivo.trim().length < 5) {
      cambiarError("Indica un motivo de al menos 5 caracteres.");
      return;
    }
    iniciar(async () => {
      try {
        const res = await cambiarEstadoBeneficio(
          beneficio.id,
          accion,
          beneficio.revision,
          accion === "rechazar" ? motivo.trim() : undefined,
        );
        if (res.ok) {
          dialogoAprobar.current?.close();
          dialogoRechazar.current?.close();
          cambiarMotivo("");
          cambiarError("");
          if (accion === "aprobar") {
            toast.exito("Beneficio aprobado y publicado en el catálogo.");
          } else {
            toast.info("Beneficio rechazado. Se notificó la observación al encargado.");
          }
          router.refresh();
        } else {
          cambiarError(res.mensaje);
          toast.error(res.mensaje);
        }
      } catch {
        toast.error("No se pudo registrar la revisión del beneficio.");
      }
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            cambiarError("");
            dialogoAprobar.current?.showModal();
          }}
          className={`inline-flex items-center justify-center rounded-xl bg-[#174238] font-semibold text-white transition-colors hover:bg-[#23574a] ${
            compacto ? "min-h-8 px-3 text-xs" : "min-h-10 px-3.5 text-xs"
          }`}
        >
          Aprobar
        </button>
        <button
          type="button"
          onClick={() => {
            cambiarError("");
            dialogoRechazar.current?.showModal();
          }}
          className={`inline-flex items-center justify-center rounded-xl border border-rose-200 bg-rose-50 font-semibold text-rose-900 transition-colors hover:bg-rose-100 ${
            compacto ? "min-h-8 px-3 text-xs" : "min-h-10 px-3.5 text-xs"
          }`}
        >
          Rechazar
        </button>
      </div>

      <dialog
        ref={dialogoAprobar}
        aria-labelledby={`aprobar-${beneficio.id}`}
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-[#c7d7cb] bg-white p-6 text-[#14382e] shadow-xl backdrop:bg-black/40"
        onCancel={(e) => {
          if (pendiente) e.preventDefault();
        }}
      >
        <h3 id={`aprobar-${beneficio.id}`} className="text-lg font-bold">
          ¿Aprobar y publicar beneficio?
        </h3>
        <p className="mt-2 text-sm text-[#465a50]">
          El beneficio <strong>{beneficio.nombre}</strong> ({beneficio.costo}{" "}
          puntos) quedará visible inmediatamente para los visitantes en{" "}
          {beneficio.destino.nombre}.
        </p>
        {error && (
          <p role="alert" className="mt-3 text-xs font-semibold text-rose-900">
            {error}
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            disabled={pendiente}
            onClick={() => dialogoAprobar.current?.close()}
            className={boton}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={pendiente}
            onClick={() => ejecutar("aprobar")}
            className="inline-flex min-h-10 items-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
          >
            {pendiente ? "Publicando…" : "Confirmar publicación"}
          </button>
        </div>
      </dialog>

      <dialog
        ref={dialogoRechazar}
        aria-labelledby={`rechazar-${beneficio.id}`}
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl border border-rose-200 bg-white p-6 text-[#14382e] shadow-xl backdrop:bg-black/40"
        onCancel={(e) => {
          if (pendiente) e.preventDefault();
        }}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ejecutar("rechazar");
          }}
          className="space-y-4"
        >
          <h3 id={`rechazar-${beneficio.id}`} className="text-lg font-bold text-rose-950">
            Rechazar propuesta de beneficio
          </h3>
          <p className="text-xs leading-relaxed text-[#465a50]">
            Indica al encargado qué debe corregir (por ejemplo: costo en puntos,
            claridad de condiciones o vigencia) para que pueda volver a enviarla.
          </p>
          <label className="grid gap-1.5 text-xs font-semibold text-[#14382e]">
            Motivo / observación para el encargado
            <textarea
              required
              minLength={5}
              maxLength={500}
              rows={3}
              value={motivo}
              onChange={(e) => cambiarMotivo(e.target.value)}
              placeholder="Ej. Especifica si el descuento aplica solo en entradas generales..."
              className="w-full rounded-xl border border-rose-300 bg-white p-3 text-xs outline-none focus:border-rose-600"
            />
          </label>
          {error && (
            <p role="alert" className="text-xs font-semibold text-rose-900">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2.5 border-t border-[#edf3ec] pt-3">
            <button
              type="button"
              disabled={pendiente}
              onClick={() => dialogoRechazar.current?.close()}
              className={boton}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pendiente || motivo.trim().length < 5}
              className="inline-flex min-h-10 items-center rounded-xl bg-rose-800 px-4 text-xs font-semibold text-white hover:bg-rose-900 disabled:opacity-50"
            >
              {pendiente ? "Rechazando…" : "Confirmar rechazo"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

export function AjusteRapidoCupos({
  beneficio,
  compacto = false,
}: {
  beneficio: Beneficio;
  compacto?: boolean;
}) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const [cupos, cambiarCupos] = useState(beneficio.disponibles);
  const [vigencia, cambiarVigencia] = useState(
    fechaPeruInput(beneficio.venceEn),
  );
  const [error, cambiarError] = useState("");
  const [pendiente, iniciar] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const aprobado =
    beneficio.aprobadoRevision === beneficio.revision &&
    ["publicado", "pausado"].includes(beneficio.estado);

  if (!aprobado) return null;

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    const venceIso = vigencia
      ? new Date(`${vigencia}T23:59:59-05:00`).toISOString()
      : undefined;
    iniciar(async () => {
      try {
        const res = await ajustarCuposBeneficio(
          beneficio.id,
          cupos,
          beneficio.revision,
          venceIso,
        );
        if (res.ok) {
          dialogo.current?.close();
          toast.exito("Cupos y vigencia actualizados sin perder aprobación.");
          router.refresh();
        } else {
          cambiarError(res.mensaje);
          toast.error(res.mensaje);
        }
      } catch {
        toast.error("No se pudieron actualizar los cupos.");
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          cambiarCupos(beneficio.disponibles);
          cambiarVigencia(fechaPeruInput(beneficio.venceEn));
          cambiarError("");
          dialogo.current?.showModal();
        }}
        className={`inline-flex items-center justify-center rounded-xl border border-[#c7d7cb] bg-white font-semibold text-[#174238] transition-colors hover:bg-[#edf4ed] ${
          compacto ? "min-h-8 px-2.5 text-xs" : "min-h-10 px-3.5 text-xs"
        }`}
      >
        Ajustar cupos
      </button>

      <dialog
        ref={dialogo}
        aria-labelledby={`cupos-${beneficio.id}`}
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-md rounded-2xl border border-[#c7d7cb] bg-white p-6 text-[#14382e] shadow-xl backdrop:bg-black/40"
        onCancel={(e) => {
          if (pendiente) e.preventDefault();
        }}
      >
        <form onSubmit={guardar} className="space-y-4">
          <div>
            <h3 id={`cupos-${beneficio.id}`} className="text-lg font-bold">
              Ajustar cupos y vigencia
            </h3>
            <p className="mt-1 text-xs text-[#526a60]">
              Repón unidades disponibles o extiende el vencimiento de{" "}
              <strong>{beneficio.nombre}</strong> sin necesidad de volver a
              revisión.
            </p>
          </div>

          <div className="space-y-2">
            <label className="grid gap-1 text-xs font-semibold">
              Cupos disponibles actuales
              <input
                type="number"
                min={0}
                max={1000000}
                required
                value={cupos}
                onChange={(e) => cambiarCupos(Number(e.target.value))}
                className={campo}
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {[5, 10, 25, 50].map((extra) => (
                <button
                  key={extra}
                  type="button"
                  onClick={() => cambiarCupos((actual) => actual + extra)}
                  className="rounded-lg border border-[#d5e0d6] bg-[#f4f7f4] px-2.5 py-1 text-xs font-semibold text-[#174238] hover:bg-[#e5eee7]"
                >
                  +{extra} cupos
                </button>
              ))}
            </div>
          </div>

          <label className="grid gap-1 text-xs font-semibold">
            Fecha límite de vigencia
            <input
              type="date"
              required
              value={vigencia}
              onChange={(e) => cambiarVigencia(e.target.value)}
              className={campo}
            />
          </label>

          {error && (
            <p role="alert" className="text-xs font-semibold text-rose-900">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5 border-t border-[#edf3ec] pt-3">
            <button
              type="button"
              disabled={pendiente}
              onClick={() => dialogo.current?.close()}
              className={boton}
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={pendiente}
              className="inline-flex min-h-10 items-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
            >
              {pendiente ? "Guardando…" : "Guardar cupos"}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}

const etiquetas: Record<string, string> = {
  nombre: "Nombre",
  costo: "Costo en puntos",
  disponibles: "Cupos disponibles",
  estado: "Estado",
  condiciones: "Condiciones",
  tipo: "Tipo",
  valor: "Valor configurado",
  exclusiones: "Exclusiones",
  horario: "Horario",
  iniciaEn: "Inicio",
  venceEn: "Vencimiento",
  limitePorPersona: "Límite por visitante",
  consumoMinimo: "Consumo mínimo",
  reservaPrevia: "Reserva previa",
  acumulable: "Acumulable",
  dias: "Días de uso",
  motivo: "Motivo de rechazo",
};

const soles = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

function mostrarCambio(
  clave: string,
  valor: unknown,
  contexto: Record<string, unknown>,
) {
  if (clave === "consumoMinimo" && typeof valor === "number")
    return soles.format(valor / 100);
  if (clave === "valor" && typeof valor === "number")
    return contexto.tipo === "IMPORTE"
      ? soles.format(valor / 100)
      : `${valor} %`;
  if (["iniciaEn", "venceEn"].includes(clave) && typeof valor === "string")
    return fecha.format(new Date(valor));
  if (clave === "dias" && Array.isArray(valor))
    return valor.length
      ? valor
          .map(
            (dia) =>
              [
                "domingo",
                "lunes",
                "martes",
                "miércoles",
                "jueves",
                "viernes",
                "sábado",
              ][Number(dia)],
          )
          .join(", ")
      : "Todos los días";
  if (clave === "tipo" && typeof valor === "string")
    return (
      (
        {
          PORCENTAJE: "Descuento porcentual",
          IMPORTE: "Descuento en soles",
          ENTRADA: "Entrada",
          EXPERIENCIA: "Experiencia",
          OBSEQUIO: "Obsequio o recuerdo",
        } as Record<string, string>
      )[valor] ?? valor
    );
  if (typeof valor === "boolean") return valor ? "Sí" : "No";
  return valor === null ? "Sin límite / no aplica" : String(valor);
}

function CambiosAuditoria({ cambios }: { cambios: unknown }) {
  if (!cambios || typeof cambios !== "object") return null;
  const objeto = cambios as {
    antes?: unknown;
    despues?: unknown;
    motivo?: string;
  };
  if (typeof objeto.despues === "string")
    return (
      <div className="space-y-1 text-xs text-[#526a60]">
        <p>
          Estado: {String(objeto.antes)} → {objeto.despues}
        </p>
        {objeto.motivo && (
          <p className="rounded-lg bg-rose-50 p-2 text-rose-900">
            <strong>Motivo:</strong> {objeto.motivo}
          </p>
        )}
      </div>
    );
  if (!objeto.despues || typeof objeto.despues !== "object") return null;
  const antes =
    objeto.antes && typeof objeto.antes === "object"
      ? (objeto.antes as Record<string, unknown>)
      : {};
  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer py-2 font-semibold">
        Ver cambios registrados
      </summary>
      <dl className="mt-2 space-y-2">
        {Object.entries(objeto.despues)
          .filter(
            ([clave, valor]) =>
              etiquetas[clave] &&
              JSON.stringify(antes[clave]) !== JSON.stringify(valor),
          )
          .map(([clave, valor]) => (
            <div key={clave}>
              <dt className="font-semibold">{etiquetas[clave]}</dt>
              <dd className="mt-1 whitespace-pre-wrap wrap-anywhere text-[#526a60]">
                {mostrarCambio(
                  clave,
                  valor,
                  objeto.despues as Record<string, unknown>,
                )}
              </dd>
            </div>
          ))}
      </dl>
    </details>
  );
}

export function HistorialBeneficio({ id }: { id: string }) {
  const [datos, cambiarDatos] = useState<AuditoriaBeneficio>();
  const [pagina, cambiarPagina] = useState(1);
  const [error, cambiarError] = useState("");
  const [pendiente, iniciar] = useTransition();

  function cargar(numero: number) {
    iniciar(async () => {
      try {
        const resultado = await consultarHistorialBeneficio(id, numero);
        if (resultado.ok) {
          cambiarDatos(resultado.datos);
          cambiarPagina(numero);
          cambiarError("");
        } else cambiarError(resultado.mensaje);
      } catch {
        cambiarError("No pudimos cargar el historial. Inténtalo de nuevo.");
      }
    });
  }

  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open && !datos && !pendiente) cargar(1);
      }}
      className="border-t border-[#e5ebe2] pt-2"
    >
      <summary className="cursor-pointer py-2 text-sm font-semibold">
        Historial de cambios y entregas
      </summary>
      {pendiente && (
        <p role="status" className="py-3 text-sm">
          Cargando historial…
        </p>
      )}
      {datos && (
        <ul className="mt-2 divide-y divide-[#e5ebe2]">
          {datos.registros.map((fila) => (
            <li key={fila.id} className="py-3">
              <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
                <p className="font-semibold">
                  {{
                    crear: "Propuesta creada",
                    editar: "Condiciones modificadas",
                    aprobar: "Oferta aprobada",
                    rechazar: "Oferta rechazada",
                    pausar: "Oferta pausada",
                    reanudar: "Oferta reanudada",
                    ajustar_cupos: "Cupos o vigencia actualizados",
                    entregar: "Beneficio entregado",
                  }[fila.accion] ?? fila.accion}
                </p>
                <time
                  className="text-xs text-[#526a60]"
                  dateTime={fila.creadaEn}
                >
                  {fecha.format(new Date(fila.creadaEn))}
                </time>
              </div>
              <p className="mt-1 text-xs text-[#526a60]">
                Por {fila.actor.nombreCompleto}
              </p>
              <CambiosAuditoria cambios={fila.cambios} />
            </li>
          ))}
        </ul>
      )}
      {datos?.registros.length === 0 && (
        <p className="py-3 text-sm text-[#526a60]">
          Aún no hay cambios registrados desde la activación de este historial.
        </p>
      )}
      {datos && (pagina > 1 || datos.hayMas) && (
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <button
            type="button"
            disabled={pendiente || pagina === 1}
            className={boton}
            onClick={() => cargar(pagina - 1)}
          >
            Anterior
          </button>
          <span>Página {pagina}</span>
          <button
            type="button"
            disabled={pendiente || !datos.hayMas}
            className={boton}
            onClick={() => cargar(pagina + 1)}
          >
            Siguiente
          </button>
        </div>
      )}
      {error && (
        <div>
          <p role="alert" className="text-sm text-rose-900">
            {error}
          </p>
          <button
            type="button"
            className={boton}
            disabled={pendiente}
            onClick={() => cargar(pagina)}
          >
            Reintentar
          </button>
        </div>
      )}
    </details>
  );
}
