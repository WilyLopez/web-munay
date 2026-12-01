"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/lib/use-toast";
import { guardarBeneficio, comprobarCanje } from "./acciones";
import { LectorComprobante } from "./lector-comprobante";
import { CondicionesBeneficio, valorBeneficio } from "./condiciones";
import {
  categoriasBeneficio,
  type DetalleBeneficio,
  type Beneficio,
} from "./tipos";

const campo =
  "min-h-10 w-full rounded-xl border border-[#c7d7cb] bg-white px-3 py-2 text-sm font-normal text-[#14382e] outline-none focus:border-[#174238]";
const boton =
  "inline-flex min-h-10 items-center justify-center rounded-xl border border-[#c7d7cb] bg-white px-4 text-xs font-semibold text-[#174238] transition-colors hover:bg-[#edf4ed] disabled:opacity-50";

type Plantilla = {
  id: string;
  titulo: string;
  subtitulo: string;
  nombre: string;
  categoria: string;
  tipo: Beneficio["tipo"];
  valor?: number;
  costo: number;
  disponibles: number;
  condiciones: string;
  horario: string;
};

const plantillas: Plantilla[] = [
  {
    id: "foto",
    titulo: "Fotografía de recuerdo",
    subtitulo: "30 pts · Obsequio",
    nombre: "Fotografía impresa o digital de recuerdo",
    categoria: "RECUERDOS",
    tipo: "OBSEQUIO",
    costo: 30,
    disponibles: 25,
    condiciones:
      "Incluye una fotografía conmemorativa de tu visita tomada en el punto oficial del atractivo.",
    horario: "Presentar comprobante en el módulo de atención al visitante.",
  },
  {
    id: "entrada",
    titulo: "Descuento en entrada",
    subtitulo: "80 pts · 20 % desc.",
    nombre: "20 % de descuento en boleto de ingreso",
    categoria: "ENTRADAS",
    tipo: "PORCENTAJE",
    valor: 20,
    costo: 80,
    disponibles: 30,
    condiciones:
      "Válido sobre la tarifa general de ingreso presencial para una persona por comprobante.",
    horario: "Presentar en boletería antes de emitir el ticket de acceso.",
  },
  {
    id: "gastronomia",
    titulo: "Consumo gastronómico",
    subtitulo: "50 pts · S/ 10 desc.",
    nombre: "S/ 10 de descuento en carta local",
    categoria: "GASTRONOMIA",
    tipo: "IMPORTE",
    valor: 1000,
    costo: 50,
    disponibles: 15,
    condiciones:
      "Descuento aplicable en platos típicos o bebidas artesanales del local autorizado.",
    horario: "Canjear directamente con el encargado antes de pedir la cuenta.",
  },
  {
    id: "experiencia",
    titulo: "Experiencia guiada",
    subtitulo: "60 pts · Actividad",
    nombre: "Recorrido temático o taller cultural",
    categoria: "EXPERIENCIAS",
    tipo: "EXPERIENCIA",
    costo: 60,
    disponibles: 12,
    condiciones:
      "Acceso a una sesión guiada o demostración cultural programada dentro del atractivo.",
    horario: "Coordinar horario de turno en la recepción del recinto.",
  },
];

const fechaCompleta = new Intl.DateTimeFormat("es-PE", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Lima",
});

function fechaPeru(valor?: string) {
  return valor
    ? new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Lima" }).format(
        new Date(valor),
      )
    : undefined;
}

export function EditorBeneficio({
  beneficio,
  destinos,
  superadmin,
  hoyPeru,
  enTreintaDiasPeru,
  onDirtyChange,
  onGuardado,
}: {
  beneficio?: Beneficio;
  destinos: Beneficio["destino"][];
  superadmin: boolean;
  hoyPeru: string;
  enTreintaDiasPeru: string;
  onDirtyChange?: (dirty: boolean) => void;
  onGuardado?: () => void;
}) {
  const [paso, cambiarPaso] = useState(0);
  const [plantilla, cambiarPlantilla] = useState<Plantilla | null>(null);
  const [tipo, cambiarTipo] = useState<Beneficio["tipo"]>(
    beneficio?.tipo ?? "EXPERIENCIA",
  );
  const [categoriaSeleccionada, cambiarCategoria] = useState(
    beneficio?.categoria ?? "EXPERIENCIAS",
  );
  const [nombreVista, cambiarNombreVista] = useState(beneficio?.nombre ?? "");
  const [localVista, cambiarLocalVista] = useState(
    beneficio?.local ?? destinos[0]?.nombre ?? "",
  );
  const [costoVista, cambiarCostoVista] = useState(beneficio?.costo ?? 30);
  const [valorVista, cambiarValorVista] = useState<number | undefined>(
    beneficio?.valor
      ? beneficio.tipo === "IMPORTE"
        ? beneficio.valor / 100
        : beneficio.valor
      : undefined,
  );
  const [cuposVista, cambiarCuposVista] = useState(
    beneficio?.disponibles ?? 10,
  );

  const [mensaje, cambiarMensaje] = useState("");
  const [error, cambiarError] = useState("");
  const [pendiente, iniciar] = useTransition();
  const confirmacion = useRef<HTMLDialogElement>(null);
  const formulario = useRef<HTMLFormElement>(null);
  const datosPendientes = useRef<Record<string, unknown>>(null);
  const router = useRouter();
  const toast = useToast();

  function aplicarPlantilla(p: Plantilla) {
    cambiarPlantilla(p);
    cambiarTipo(p.tipo);
    cambiarCategoria(p.categoria);
    cambiarNombreVista(p.nombre);
    cambiarCostoVista(p.costo);
    cambiarCuposVista(p.disponibles);
    cambiarValorVista(
      p.valor ? (p.tipo === "IMPORTE" ? p.valor / 100 : p.valor) : undefined,
    );
    if (!localVista && destinos[0]?.nombre) {
      cambiarLocalVista(destinos[0].nombre);
    }
    onDirtyChange?.(true);
    toast.info(`Plantilla "${p.titulo}" aplicada. Puedes ajustar cualquier campo.`);
  }

  function validar(soloPaso: boolean) {
    const campos = formulario.current?.querySelectorAll<
      HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
    >(
      soloPaso
        ? `[data-paso="${paso}"] input, [data-paso="${paso}"] select, [data-paso="${paso}"] textarea`
        : "input, select, textarea",
    );
    const invalido = Array.from(campos ?? []).find(
      (control) => !control.checkValidity(),
    );
    if (!invalido) return true;
    cambiarPaso(
      Number((invalido.closest("[data-paso]") as HTMLElement).dataset.paso),
    );
    requestAnimationFrame(() => {
      invalido.focus();
      invalido.reportValidity();
    });
    return false;
  }

  function preparar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!validar(false)) return;
    const datos = new FormData(evento.currentTarget);
    const venceEn = new Date(`${datos.get("venceEn")}T23:59:59-05:00`);
    const iniciaEn = new Date(`${datos.get("iniciaEn")}T00:00:00-05:00`);
    if (
      !Number.isFinite(venceEn.getTime()) ||
      !Number.isFinite(iniciaEn.getTime()) ||
      iniciaEn >= venceEn
    ) {
      const msg = "Revisa las fechas: el inicio debe ser anterior al vencimiento.";
      cambiarError(msg);
      toast.error(msg);
      return;
    }
    const intencion = (
      (evento.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    )?.value;
    datosPendientes.current = {
      nombre: datos.get("nombre"),
      destinoId: datos.get("destinoId"),
      categoria: datos.get("categoria"),
      local: datos.get("local"),
      condiciones: datos.get("condiciones"),
      horario: datos.get("horario"),
      tipo,
      valor:
        tipo === "PORCENTAJE"
          ? Number(datos.get("valor"))
          : tipo === "IMPORTE"
            ? Math.round(Number(datos.get("valor")) * 100)
            : null,
      costo: Number(datos.get("costo")),
      disponibles: Number(datos.get("disponibles")),
      limitePorPersona: Number(datos.get("limitePorPersona")) || null,
      dias: datos.getAll("dias").map(Number),
      horaInicio: datos.get("horaInicio") || null,
      horaFin: datos.get("horaFin") || null,
      consumoMinimo: Math.round(Number(datos.get("consumoMinimo")) * 100),
      exclusiones: datos.get("exclusiones"),
      reservaPrevia: datos.get("reservaPrevia") === "on",
      acumulable: datos.get("acumulable") === "on",
      estado: intencion === "borrador" ? "borrador" : "pendiente",
      activo: intencion !== "borrador" && datos.get("activo") === "on",
      venceEn: venceEn.toISOString(),
      iniciaEn: iniciaEn.toISOString(),
      ...(beneficio && {
        revision: beneficio.revision,
        stockActual: beneficio.disponibles,
      }),
    };
    cambiarError("");
    confirmacion.current?.showModal();
  }

  function guardar() {
    if (!datosPendientes.current) return;
    iniciar(async () => {
      try {
        const resultado = await guardarBeneficio(
          datosPendientes.current!,
          beneficio?.id,
        );
        if (resultado.ok) {
          onDirtyChange?.(false);
          const textoExito =
            datosPendientes.current?.estado === "borrador"
              ? "Borrador guardado. No está visible para los visitantes."
              : superadmin
                ? "Beneficio guardado y publicado correctamente."
                : "Propuesta enviada al SuperAdmin para su aprobación.";
          cambiarMensaje(textoExito);
          cambiarError("");
          confirmacion.current?.close();
          toast.exito(textoExito);
          router.refresh();
          onGuardado?.();
        } else {
          cambiarError(resultado.mensaje);
          confirmacion.current?.close();
          toast.error(resultado.mensaje);
        }
      } catch {
        const msg =
          "No pudimos guardar. Mantuvimos los datos para que puedas reintentar.";
        cambiarError(msg);
        confirmacion.current?.close();
        toast.error(msg);
      }
    });
  }

  const previewValor = valorBeneficio({
    tipo,
    valor:
      tipo === "PORCENTAJE"
        ? valorVista ?? null
        : tipo === "IMPORTE" && valorVista
          ? Math.round(valorVista * 100)
          : null,
  });

  const claveFormulario = `${beneficio?.actualizadoEn ?? "nuevo"}-${plantilla?.id ?? "base"}`;

  return (
    <div className="space-y-5">
      {!beneficio && (
        <div className="space-y-2 rounded-2xl border border-[#dce3da] bg-[#f7faf7] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#174238]">
              Plantillas rápidas de recompensa
            </p>
            <span className="text-[11px] text-[#526a60]">
              Elige un ejemplo o personaliza abajo
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {plantillas.map((p) => {
              const activa = plantilla?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => aplicarPlantilla(p)}
                  className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                    activa
                      ? "border-[#174238] bg-[#edf4ed] shadow-xs"
                      : "border-[#d5e0d6] bg-white hover:border-[#174238]/50 hover:bg-[#fbfcf8]"
                  }`}
                >
                  <span className="text-xs font-bold text-[#14382e]">
                    {p.titulo}
                  </span>
                  <span className="mt-0.5 text-[11px] font-semibold text-[#526a60]">
                    {p.subtitulo}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ol
        aria-label="Pasos para configurar el beneficio"
        className="grid grid-cols-3 gap-2 text-xs"
      >
        {["Qué ofreces", "Condiciones de uso", "Puntos y vigencia"].map(
          (titulo, i) => (
            <li key={titulo}>
              <button
                type="button"
                onClick={() => {
                  if (i <= paso || validar(true)) cambiarPaso(i);
                }}
                aria-current={paso === i ? "step" : undefined}
                className={`w-full rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  paso === i
                    ? "border-[#174238] bg-[#174238] font-semibold text-white"
                    : i < paso
                      ? "border-[#aac4b2] bg-[#edf4ed] font-semibold text-[#174238]"
                      : "border-[#dce3da] bg-white text-[#526a60] hover:bg-[#f7faf7]"
                }`}
              >
                {i + 1}. {titulo}
              </button>
            </li>
          ),
        )}
      </ol>

      <form
        key={claveFormulario}
        ref={formulario}
        onSubmit={preparar}
        onChange={() => onDirtyChange?.(true)}
        noValidate
        className="space-y-5"
        aria-busy={pendiente}
      >
        <fieldset
          data-paso="0"
          hidden={paso !== 0}
          className={paso === 0 ? "grid gap-4 sm:grid-cols-2" : "hidden"}
          disabled={pendiente}
        >
          <legend className="mb-3 text-base font-bold text-[#14382e]">
            Define qué recibirá el visitante
          </legend>

          {!beneficio && destinos.length === 1 ? (
            <div className="grid gap-1 text-xs font-semibold text-[#174238]">
              <span>Atractivo vinculado</span>
              <input
                type="hidden"
                name="destinoId"
                value={destinos[0].id}
              />
              <div className="flex min-h-10 items-center rounded-xl border border-[#dce3da] bg-[#f4f7f4] px-3 text-sm font-medium text-[#14382e]">
                {destinos[0].nombre}
              </div>
            </div>
          ) : (
            <label className="grid gap-1 text-xs font-semibold text-[#174238]">
              Atractivo
              <select
                name="destinoId"
                required
                defaultValue={beneficio?.destinoId ?? destinos[0]?.id}
                className={campo}
              >
                {destinos
                  .filter((d) => !beneficio || d.id === beneficio.destinoId)
                  .map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.nombre}
                    </option>
                  ))}
              </select>
            </label>
          )}

          <label className="grid gap-1 text-xs font-semibold text-[#174238]">
            Nombre del beneficio
            <input
              name="nombre"
              defaultValue={beneficio?.nombre ?? plantilla?.nombre ?? ""}
              onChange={(e) => cambiarNombreVista(e.target.value)}
              required
              minLength={3}
              maxLength={120}
              className={campo}
              placeholder="Ej. Fotografía de recuerdo o 20 % en entrada"
            />
          </label>

          <label className="grid gap-1 text-xs font-semibold text-[#174238]">
            Local o punto de entrega
            <input
              name="local"
              defaultValue={beneficio?.local ?? destinos[0]?.nombre ?? ""}
              onChange={(e) => cambiarLocalVista(e.target.value)}
              required
              minLength={3}
              maxLength={120}
              className={campo}
              placeholder="Ej. Boletería principal / Módulo turístico"
            />
          </label>

          <label className="grid gap-1 text-xs font-semibold text-[#174238]">
            Categoría
            <select
              name="categoria"
              value={categoriaSeleccionada}
              onChange={(e) => cambiarCategoria(e.target.value)}
              className={campo}
            >
              {Object.entries(categoriasBeneficio).map(([clave, etiqueta]) => (
                <option key={clave} value={clave}>
                  {etiqueta}
                </option>
              ))}
            </select>
          </label>

          <label className="grid gap-1 text-xs font-semibold text-[#174238]">
            Tipo de recompensa
            <select
              value={tipo}
              onChange={(e) => cambiarTipo(e.target.value as Beneficio["tipo"])}
              className={campo}
            >
              <option value="OBSEQUIO">Obsequio o recuerdo (ej. fotografía)</option>
              <option value="PORCENTAJE">Descuento porcentual (%)</option>
              <option value="IMPORTE">Descuento en soles (S/)</option>
              <option value="ENTRADA">Entrada gratuita</option>
              <option value="EXPERIENCIA">Actividad o experiencia</option>
            </select>
          </label>

          {(tipo === "PORCENTAJE" || tipo === "IMPORTE") && (
            <label className="grid gap-1 text-xs font-semibold text-[#174238]">
              {tipo === "PORCENTAJE" ? "Porcentaje de descuento (%)" : "Monto de descuento (S/)"}
              <input
                key={tipo}
                name="valor"
                type="number"
                required
                min={tipo === "PORCENTAJE" ? 1 : 0.01}
                step={tipo === "PORCENTAJE" ? 1 : 0.01}
                max={tipo === "PORCENTAJE" ? 100 : 1000000}
                defaultValue={
                  beneficio?.tipo === tipo && beneficio.valor
                    ? beneficio.valor / (tipo === "IMPORTE" ? 100 : 1)
                    : plantilla?.tipo === tipo && plantilla.valor
                      ? plantilla.valor / (tipo === "IMPORTE" ? 100 : 1)
                      : undefined
                }
                onChange={(e) =>
                  cambiarValorVista(
                    e.target.value ? Number(e.target.value) : undefined,
                  )
                }
                className={campo}
              />
            </label>
          )}
        </fieldset>

        <fieldset
          data-paso="1"
          hidden={paso !== 1}
          className={paso === 1 ? "grid gap-4 sm:grid-cols-2" : "hidden"}
          disabled={pendiente}
        >
          <legend className="mb-3 text-base font-bold text-[#14382e]">
            Deja claras las condiciones
          </legend>
          <label className="grid gap-1 text-xs font-semibold text-[#174238] sm:col-span-2">
            Qué incluye y cómo se utiliza
            <textarea
              name="condiciones"
              defaultValue={
                beneficio?.condiciones ?? plantilla?.condiciones ?? ""
              }
              required
              minLength={15}
              maxLength={2000}
              rows={3}
              className={campo}
              placeholder="Detalla qué recibe el visitante y cualquier requisito para canjearlo…"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#174238]">
            Instrucciones de entrega en el local
            <input
              name="horario"
              defaultValue={beneficio?.horario ?? plantilla?.horario ?? ""}
              required
              minLength={3}
              maxLength={200}
              className={campo}
              placeholder="Ej. Mostrar el código QR en boletería…"
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#174238]">
            Consumo mínimo en local (S/)
            <input
              name="consumoMinimo"
              type="number"
              min={0}
              max={1000000}
              step="0.01"
              defaultValue={(beneficio?.consumoMinimo ?? 0) / 100}
              required
              className={campo}
            />
          </label>

          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-xs font-semibold text-[#174238]">
              Días válidos de uso (si no marcas ninguno, aplica todos los días)
            </legend>
            <div className="flex flex-wrap gap-2">
              {["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"].map(
                (dia, i) => (
                  <label
                    key={dia}
                    className="flex min-h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#c7d7cb] bg-white px-3 text-xs font-medium hover:bg-[#f4f7f4]"
                  >
                    <input
                      type="checkbox"
                      name="dias"
                      value={i}
                      defaultChecked={beneficio?.dias.includes(i)}
                    />
                    {dia}
                  </label>
                ),
              )}
            </div>
          </fieldset>

          <label className="grid gap-1 text-xs font-semibold text-[#174238]">
            Hora de inicio permitida (opcional)
            <input
              name="horaInicio"
              type="time"
              defaultValue={beneficio?.horaInicio ?? ""}
              className={campo}
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-[#174238]">
            Hora límite del mismo día (opcional)
            <input
              name="horaFin"
              type="time"
              defaultValue={beneficio?.horaFin ?? ""}
              className={campo}
            />
          </label>

          <label className="grid gap-1 text-xs font-semibold text-[#174238] sm:col-span-2">
            Exclusiones o restricciones adicionales (opcional)
            <textarea
              name="exclusiones"
              defaultValue={beneficio?.exclusiones ?? ""}
              maxLength={1000}
              rows={2}
              placeholder="Ej. No válido en feriados largos o eventos privados."
              className={campo}
            />
          </label>

          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-[#14382e]">
            <input
              type="checkbox"
              name="reservaPrevia"
              defaultChecked={beneficio?.reservaPrevia}
            />
            Requiere reserva previa
          </label>
          <label className="flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-[#14382e]">
            <input
              type="checkbox"
              name="acumulable"
              defaultChecked={beneficio?.acumulable}
            />
            Acumulable con otras promociones
          </label>
        </fieldset>

        <fieldset
          data-paso="2"
          hidden={paso !== 2}
          className={paso === 2 ? "space-y-4" : "hidden"}
          disabled={pendiente}
        >
          <legend className="mb-1 text-base font-bold text-[#14382e]">
            Configura los puntos y la disponibilidad
          </legend>

          <div className="rounded-xl border border-[#cbdcca] bg-[#f4f7f4] p-3 text-xs text-[#234c3d]">
            <p className="font-bold text-[#174238]">
              Guía de puntos Munay para fijar tus recompensas
            </p>
            <p className="mt-1 leading-relaxed">
              Los visitantes acumulan puntos al verificar su visita presencial
              con QR y publicar reseñas verificadas. Recompensas frecuentes:
              obsequios o fotografías entre <strong>20–40 pts</strong>, y
              descuentos en entradas o consumo entre <strong>50–100 pts</strong>.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-semibold text-[#174238]">
              Costo en puntos Munay
              <input
                name="costo"
                type="number"
                min={1}
                max={1000000}
                defaultValue={beneficio?.costo ?? plantilla?.costo ?? 30}
                onChange={(e) => cambiarCostoVista(Number(e.target.value) || 0)}
                required
                className={campo}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#174238]">
              Cupos disponibles
              <input
                name="disponibles"
                type="number"
                min={0}
                max={1000000}
                defaultValue={
                  beneficio?.disponibles ?? plantilla?.disponibles ?? 10
                }
                onChange={(e) => cambiarCuposVista(Number(e.target.value) || 0)}
                required
                className={campo}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#174238]">
              Inicio de vigencia
              <input
                name="iniciaEn"
                type="date"
                defaultValue={fechaPeru(beneficio?.iniciaEn) ?? hoyPeru}
                required
                className={campo}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#174238]">
              Fin de vigencia
              <input
                name="venceEn"
                type="date"
                defaultValue={
                  fechaPeru(beneficio?.venceEn) ?? enTreintaDiasPeru
                }
                required
                className={campo}
              />
            </label>
            <label className="grid gap-1 text-xs font-semibold text-[#174238]">
              Canjes por visitante (0 = sin límite)
              <input
                name="limitePorPersona"
                type="number"
                min={0}
                max={100}
                defaultValue={beneficio ? (beneficio.limitePorPersona ?? 0) : 1}
                required
                className={campo}
              />
            </label>

            {superadmin && (
              <label className="flex min-h-10 cursor-pointer items-center gap-2 self-end rounded-xl border border-[#d5e0d6] bg-[#fbfcf8] px-3 py-2 text-xs font-semibold text-[#174238]">
                <input
                  type="checkbox"
                  name="activo"
                  defaultChecked={beneficio?.activo ?? true}
                />
                Aprobar y publicar inmediatamente
              </label>
            )}
          </div>

          <div className="rounded-2xl border border-[#dce3da] bg-white p-4 shadow-xs">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#526a60]">
              Vista previa para el visitante
            </p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex rounded-full bg-[#edf4ed] px-2.5 py-0.5 text-[11px] font-semibold text-[#174238]">
                  {categoriasBeneficio[categoriaSeleccionada] ??
                    categoriaSeleccionada}
                </span>
                <p className="mt-1 truncate text-base font-bold text-[#14382e]">
                  {nombreVista.trim() || "Nombre del beneficio"}
                </p>
                <p className="text-xs text-[#526a60]">
                  {previewValor} · {localVista.trim() || "Local responsable"} ·{" "}
                  {cuposVista} cupos
                </p>
              </div>
              <div className="rounded-xl bg-[#174238] px-3.5 py-2 text-center text-white">
                <p className="text-lg font-bold leading-none tabular-nums">
                  {costoVista}
                </p>
                <p className="mt-0.5 text-[10px] uppercase tracking-wider text-teal-100">
                  puntos
                </p>
              </div>
            </div>
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#dce3da] pt-4">
          <div>
            {paso > 0 && (
              <button
                type="button"
                disabled={pendiente}
                className={boton}
                onClick={() => cambiarPaso(paso - 1)}
              >
                ← Anterior
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {paso < 2 ? (
              <button
                type="button"
                disabled={pendiente}
                className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
                onClick={() => {
                  if (validar(true)) cambiarPaso(paso + 1);
                }}
              >
                Siguiente →
              </button>
            ) : (
              <>
                <button
                  type="submit"
                  name="intencion"
                  value="borrador"
                  disabled={pendiente || !destinos.length}
                  className={boton}
                >
                  Guardar borrador
                </button>
                <button
                  type="submit"
                  name="intencion"
                  value="enviar"
                  disabled={pendiente || !destinos.length}
                  className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
                >
                  {pendiente
                    ? "Guardando…"
                    : superadmin
                      ? "Guardar cambios"
                      : "Enviar a revisión"}
                </button>
              </>
            )}
          </div>
        </div>
      </form>

      {mensaje && (
        <p
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-950"
        >
          {mensaje}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-900"
        >
          {error}
        </p>
      )}

      <dialog
        ref={confirmacion}
        aria-labelledby={`guardar-beneficio-${beneficio?.id ?? "nuevo"}`}
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl bg-white p-6 text-[#14382e] shadow-xl backdrop:bg-black/40"
        onCancel={(e) => {
          if (pendiente) e.preventDefault();
        }}
      >
        <h3
          id={`guardar-beneficio-${beneficio?.id ?? "nuevo"}`}
          className="text-lg font-bold"
        >
          ¿Confirmar configuración del beneficio?
        </h3>
        <div className="mt-3 space-y-2 rounded-xl border border-[#dce3da] bg-[#f7faf7] p-3.5 text-xs">
          <p className="font-bold text-[#14382e]">
            {nombreVista.trim() || "Beneficio"}
          </p>
          <p className="text-[#465a50]">
            {previewValor} · <strong>{costoVista} puntos</strong> · {cuposVista}{" "}
            cupos
          </p>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#526a60]">
          Comprueba el costo en puntos, cupos y condiciones. Los comprobantes ya
          canjeados por visitantes mantienen sus condiciones originales.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={pendiente}
            className={boton}
            onClick={() => confirmacion.current?.close()}
          >
            Seguir editando
          </button>
          <button
            type="button"
            disabled={pendiente}
            className="inline-flex min-h-10 items-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
            onClick={guardar}
          >
            {pendiente ? "Guardando…" : "Confirmar y guardar"}
          </button>
        </div>
      </dialog>
    </div>
  );
}

export function ValidarComprobante() {
  const [codigo, cambiarCodigo] = useState("");
  const [datos, cambiarDatos] = useState<{
    nombre: string;
    local: string;
    condiciones: string;
    venceEn: string;
    creadoEn?: string;
    costo?: number;
    titular?: string | null;
    estado: string;
    puedeEntregar: boolean;
    aviso: string | null;
    detalle?: Partial<DetalleBeneficio>;
  }>();
  const [error, cambiarError] = useState("");
  const [pendiente, iniciar] = useTransition();
  const confirmacion = useRef<HTMLDialogElement>(null);
  const toast = useToast();
  const router = useRouter();

  function consultar(confirmar: boolean, valor = codigo) {
    iniciar(async () => {
      try {
        const resultado = await comprobarCanje(
          valor
            .trim()
            .replace(/^munay:canje:/i, "")
            .toUpperCase(),
          confirmar,
        );
        if (resultado.ok) {
          cambiarDatos(resultado.datos);
          cambiarError("");
          if (confirmar) {
            toast.exito("Entrega registrada correctamente. El comprobante quedó utilizado.");
            router.refresh();
          } else {
            toast.info("Comprobante verificado. Revisa el titular y las condiciones antes de entregar.");
          }
        } else {
          cambiarError(resultado.mensaje);
          cambiarDatos(undefined);
          toast.error(resultado.mensaje);
        }
      } catch {
        const msg =
          "No pudimos confirmar el resultado. Comprueba de nuevo antes de entregar el beneficio.";
        cambiarError(msg);
        cambiarDatos(undefined);
        toast.error(msg);
      } finally {
        confirmacion.current?.close();
      }
    });
  }

  return (
    <section className="space-y-5 rounded-2xl border border-[#dce3da] bg-white p-5 sm:p-6 shadow-xs">
      <div>
        <h2 className="font-serif text-xl font-bold text-[#14382e]">
          Validar comprobante de visitante
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#526a60]">
          Escanea el QR del visitante o introduce su código. La consulta previa
          no consume el comprobante; confirma la entrega únicamente al momento de
          otorgar el beneficio.
        </p>
      </div>

      <LectorComprobante
        onLeer={(valor) => {
          cambiarCodigo(valor);
          cambiarDatos(undefined);
          consultar(false, valor);
        }}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          consultar(false);
        }}
        className="flex flex-wrap items-end gap-3"
      >
        <label className="grid min-w-0 flex-1 gap-1 text-xs font-semibold text-[#174238]">
          Código del comprobante (32 caracteres)
          <input
            value={codigo}
            onChange={(e) => {
              cambiarCodigo(e.target.value);
              cambiarDatos(undefined);
            }}
            required
            maxLength={50}
            autoComplete="off"
            spellCheck={false}
            placeholder="Ej. A1B2C3D4..."
            className={campo}
          />
        </label>
        <button
          disabled={pendiente}
          className="inline-flex min-h-10 items-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
        >
          {pendiente ? "Comprobando…" : "Comprobar código"}
        </button>
      </form>

      {datos && (
        <div className="space-y-3 rounded-2xl border border-[#cbdcca] bg-[#f4f7f4] p-4">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#dce3da] pb-3">
            <div>
              <h3 className="text-base font-bold text-[#14382e]">
                {datos.nombre}
              </h3>
              <p className="text-xs text-[#526a60]">{datos.local}</p>
            </div>
            {datos.costo !== undefined && (
              <span className="rounded-lg bg-[#174238] px-2.5 py-1 text-xs font-semibold text-white">
                {datos.costo} puntos
              </span>
            )}
          </div>

          <div className="grid gap-2 text-xs sm:grid-cols-2">
            {datos.titular && (
              <div className="rounded-xl bg-white p-2.5 border border-[#dce3da]">
                <span className="text-[#526a60]">Visitante titular: </span>
                <strong className="text-[#14382e]">{datos.titular}</strong>
              </div>
            )}
            <div className="rounded-xl bg-white p-2.5 border border-[#dce3da]">
              <span className="text-[#526a60]">Vence el: </span>
              <strong className="text-[#14382e]">
                {fechaCompleta.format(new Date(datos.venceEn))}
              </strong>
            </div>
          </div>

          <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#234c3d]">
            {datos.condiciones}
          </p>
          {datos.detalle && <CondicionesBeneficio datos={datos.detalle} />}

          {datos.aviso && (
            <p
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-950"
            >
              {datos.aviso} Puedes volver a comprobarlo en el horario indicado.
            </p>
          )}

          {datos.estado === "usado" ? (
            <p
              role="status"
              className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-bold text-emerald-950"
            >
              Entrega registrada. Este comprobante ya fue utilizado y no puede
              canjearse otra vez.
            </p>
          ) : (
            <button
              type="button"
              disabled={pendiente || datos.puedeEntregar === false}
              onClick={() => confirmacion.current?.showModal()}
              className="inline-flex min-h-10 items-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
            >
              Confirmar entrega al visitante
            </button>
          )}
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-900"
        >
          {error}
        </p>
      )}

      <dialog
        ref={confirmacion}
        aria-labelledby="confirmar-entrega-beneficio"
        className="fixed inset-0 m-auto w-[calc(100%_-_2rem)] max-w-lg rounded-2xl bg-white p-6 text-[#14382e] shadow-xl backdrop:bg-black/40"
        onCancel={(e) => {
          if (pendiente) e.preventDefault();
        }}
      >
        <h3 id="confirmar-entrega-beneficio" className="text-lg font-bold">
          ¿Confirmar entrega de este beneficio?
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-[#465a50]">
          Se registrará tu cuenta como responsable de la entrega y este
          comprobante quedará marcado como utilizado de forma irreversible.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={pendiente}
            className={boton}
            onClick={() => confirmacion.current?.close()}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={pendiente}
            className="inline-flex min-h-10 items-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white hover:bg-[#23574a] disabled:opacity-50"
            onClick={() => consultar(true)}
          >
            {pendiente ? "Registrando…" : "Sí, registrar entrega"}
          </button>
        </div>
      </dialog>
    </section>
  );
}
