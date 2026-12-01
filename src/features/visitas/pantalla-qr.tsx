"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Icono } from "@/features/ui/iconos";
import { BotonCopiarEnlaceTransmision } from "./boton-copiar-transmision";
import { consultarHistorial, sincronizarPantalla } from "./acciones";
import { generarEnlaceQr } from "./enlace-qr";
import { ModalAficheImprimible } from "./modal-afiche-imprimible";
import { useActividadVisitas } from "./usar-actividad-visitas";
import { useReintentoAlVencer } from "./usar-reintento-al-vencer";
import {
  fechaVisita,
  type HistorialVisitas,
  type PantallaVisitas,
  type Visita,
} from "./tipos";
import { VisorQr3D } from "./visor-qr-3d";
import { LectorQrAdmin } from "./lector-qr-admin";
import {
  PanelConfigQr3D,
  type ConfiguracionQr3DLocal,
  type PropositoQr,
} from "./panel-config-qr3d";
import { ModalEstudioQr3D } from "./modal-estudio-qr3d";
import {
  DURACION_QR_DEFECTO_SEG,
  formatearDuracionQr,
  IMAGEN_FONDO_VISITANTES_DEFECTO,
  normalizarDuracionQrSegundos,
  normalizarViewerConfig,
  OSCURIDAD_FONDO_DEFECTO,
  resolverFondoVisitantes3D,
  type ModoFondoVisitantes3D,
  type ViewerConfig3D,
} from "./config-visor-3d";
import {
  construirUrlVistaPublica3D,
  forzarRotacionQr3D,
  obtenerEstadoQr3dAdmin,
  URL_BASE_API_QR3D,
  type ItemQr3D,
} from "./servicio-api-qr3d";

function CodigoQr({ valor }: { valor: string }) {
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [fallo, cambiarFallo] = useState(false);

  useEffect(() => {
    if (lienzo.current) {
      void QRCode.toCanvas(
        lienzo.current,
        generarEnlaceQr(valor, window.location.origin),
        {
          width: 360,
          margin: 3,
          errorCorrectionLevel: "H",
          color: {
            dark: "#14312b",
            light: "#ffffff",
          },
        },
      ).catch(() => cambiarFallo(true));
    }
  }, [valor]);

  return fallo ? (
    <p role="alert">No se pudo dibujar el QR.</p>
  ) : (
    <div className="relative isolate mx-auto w-full max-w-xs rounded-2xl bg-white p-2">
      <canvas
        ref={lienzo}
        role="img"
        aria-label="QR de verificación de visita"
        className="block h-auto! max-w-full"
      />
    </div>
  );
}

function ListaVisitas({ visitas }: { visitas: Visita[] }) {
  if (visitas.length === 0)
    return (
      <p className="rounded-2xl border border-dashed border-stone-200 bg-[#fafaf7] p-4 text-sm text-stone-600">
        Todavía no hay visitas verificadas.
      </p>
    );

  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {visitas.map((visita) => (
        <li
          key={visita.id}
          className="space-y-1.5 rounded-2xl border border-stone-200 bg-[#fafaf7] p-3.5 text-sm shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-teal-950">Visita verificada</p>
            <Icono nombre="check-circle" tamano={14} className="text-emerald-700" />
          </div>
          <p className="text-xs text-stone-600">Identificador de visita</p>
          <code className="block break-all text-xs text-[#335346]">
            {visita.id}
          </code>
          <time
            dateTime={visita.verificadaEn}
            className="block text-xs font-medium text-stone-700"
          >
            {fechaVisita.format(new Date(visita.verificadaEn))}
          </time>
        </li>
      ))}
    </ul>
  );
}

function Historial({ slug }: { slug: string }) {
  const [historial, cambiarHistorial] = useState<HistorialVisitas>();
  const [pagina, cambiarPagina] = useState(1);
  const [ocupado, cambiarOcupado] = useState(false);
  const [error, cambiarError] = useState("");

  async function cargar(numero: number) {
    cambiarOcupado(true);
    cambiarError("");
    try {
      const respuesta = await consultarHistorial(slug, numero);
      if (respuesta.ok) {
        cambiarHistorial(respuesta.datos);
        cambiarPagina(numero);
      } else {
        cambiarError(respuesta.mensaje);
      }
    } catch {
      cambiarError("Se perdió la conexión. Intenta de nuevo.");
    } finally {
      cambiarOcupado(false);
    }
  }

  return (
    <div className="space-y-3">
      {!historial ? (
        <button
          type="button"
          disabled={ocupado}
          onClick={() => void cargar(1)}
          className="font-semibold text-teal-900 underline"
        >
          Ver historial completo
        </button>
      ) : (
        <>
          <h3 className="font-bold">Historial de verificaciones</h3>
          <ListaVisitas visitas={historial.registros} />
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              disabled={ocupado || pagina === 1}
              onClick={() => void cargar(pagina - 1)}
              className="underline disabled:opacity-50"
            >
              Anterior
            </button>
            <span>Página {pagina}</span>
            <button
              type="button"
              disabled={ocupado || !historial.hayMas}
              onClick={() => void cargar(pagina + 1)}
              className="underline disabled:opacity-50"
            >
              Siguiente
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => cambiarHistorial(undefined)}
              className="underline"
            >
              Cerrar historial
            </button>
          </div>
        </>
      )}
      {error && (
        <p role="alert" className="text-red-800">
          {error}
        </p>
      )}
    </div>
  );
}

type EstadoPantalla = { datos: PantallaVisitas; venceLocal: number };

function construirConfigInicial(
  slug: string,
  nombreDestino?: string,
  informacion?: Record<string, unknown> | null,
): ConfiguracionQr3DLocal {
  const viewerInicial = normalizarViewerConfig(
    informacion?.viewerConfig3d as Record<string, unknown> | undefined,
    {
      luzPreset:
        typeof informacion?.luzPreset === "string"
          ? informacion.luzPreset
          : undefined,
      sunAzimuth:
        typeof informacion?.sunAzimuth === "number"
          ? informacion.sunAzimuth
          : undefined,
      sunElevation:
        typeof informacion?.sunElevation === "number"
          ? informacion.sunElevation
          : undefined,
      sunIntensity:
        typeof informacion?.sunIntensity === "number"
          ? informacion.sunIntensity
          : undefined,
      ambientIntensity:
        typeof informacion?.ambientIntensity === "number"
          ? informacion.ambientIntensity
          : undefined,
      exposure:
        typeof informacion?.exposure === "number"
          ? informacion.exposure
          : undefined,
    },
  );

  return {
    qrId3d:
      typeof informacion?.qrId3d === "string" ? informacion.qrId3d : undefined,
    tituloQr3d:
      typeof informacion?.tituloQr3d === "string"
        ? informacion.tituloQr3d
        : nombreDestino || slug,
    propositoQr3d:
      (informacion?.propositoQr3d as PropositoQr) || "validacion_visita",
    enlaceQr3d:
      typeof informacion?.enlaceQr3d === "string" ? informacion.enlaceQr3d : "",
    imagen3dUrl:
      typeof informacion?.imagen3dUrl === "string"
        ? informacion.imagen3dUrl
        : "",
    modelo3dUrl:
      typeof informacion?.modelo3dUrl === "string"
        ? informacion.modelo3dUrl
        : "",
    fondo3dModo:
      informacion?.fondo3dModo === "destino" ||
      informacion?.fondo3dModo === "personalizado" ||
      informacion?.fondo3dModo === "solido" ||
      informacion?.fondo3dModo === "defecto"
        ? (informacion.fondo3dModo as ModoFondoVisitantes3D)
        : "defecto",
    fondo3dUrl:
      typeof informacion?.fondo3dUrl === "string" && informacion.fondo3dUrl
        ? informacion.fondo3dUrl
        : IMAGEN_FONDO_VISITANTES_DEFECTO,
    fondo3dOscuridad:
      typeof informacion?.fondo3dOscuridad === "number"
        ? informacion.fondo3dOscuridad
        : OSCURIDAD_FONDO_DEFECTO,
    color3d:
      typeof informacion?.color3d === "string"
        ? informacion.color3d
        : "#14312b",
    estrategia3d:
      (informacion?.estrategia3d as "one_time" | "timed" | "static") ||
      "one_time",
    duracionQrSegundos: normalizarDuracionQrSegundos(
      informacion?.duracionQrSegundos,
    ),
    viewerConfig: viewerInicial,
  };
}

function BarraVigenciaQr({
  venceLocal,
  duracion,
}: {
  venceLocal: number;
  duracion: number;
}) {
  const [restanteMs, setRestanteMs] = useState(() =>
    Math.max(
      0,
      venceLocal - (typeof performance !== "undefined" ? performance.now() : 0),
    ),
  );

  useEffect(() => {
    const actualizarReloj = () => {
      setRestanteMs(Math.max(0, venceLocal - performance.now()));
    };
    const idInit = window.setTimeout(actualizarReloj, 0);
    const idInterval = window.setInterval(actualizarReloj, 1000);
    return () => {
      window.clearTimeout(idInit);
      window.clearInterval(idInterval);
    };
  }, [venceLocal]);

  const segRestantes = Math.max(0, Math.ceil(restanteMs / 1000));
  const textoRestante =
    segRestantes >= 60
      ? `${Math.floor(segRestantes / 60)} min ${String(segRestantes % 60).padStart(2, "0")} s`
      : `${segRestantes} s`;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-between gap-2 text-sm text-stone-700">
        <span>
          Renovación automática · cada{" "}
          {formatearDuracionQr(Math.round(duracion / 1000))}
        </span>
        <span className="font-semibold tabular-nums text-teal-950">
          {textoRestante}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Vigencia restante del QR"
        aria-valuemin={0}
        aria-valuemax={Math.ceil(duracion / 1000)}
        aria-valuenow={segRestantes}
        aria-valuetext={`${segRestantes} segundos para la renovación`}
        className="h-2 overflow-hidden rounded-full bg-stone-200"
      >
        <div
          className="h-full rounded-full bg-teal-800 motion-safe:transition-[width]"
          style={{
            width: `${Math.min(100, (restanteMs / Math.max(1, duracion)) * 100)}%`,
          }}
        />
      </div>
    </div>
  );
}

export function PantallaQr({
  slug,
  nombreDestino,
  destinoId,
  imagenUrl,
  informacion,
}: {
  slug: string;
  nombreDestino?: string;
  destinoId?: string;
  imagenUrl?: string | null;
  informacion?: Record<string, unknown> | null;
}) {
  const solicitud = useRef(false);
  const consultaPendiente = useRef(false);
  const versionConexion = useRef(0);
  const bloqueo = useRef(false);
  const [confirmacion, cambiarConfirmacion] = useState<string>();
  const ultimoTotalHoy = useRef<number | undefined>(undefined);
  const [alertaEscaneo, setAlertaEscaneo] = useState<string | null>(null);
  const [pantalla, cambiarPantalla] = useState<EstadoPantalla>();
  const [ahora, cambiarAhora] = useState(0);
  const [error, cambiarError] = useState("");
  const [requiereSesion, cambiarRequiereSesion] = useState(false);
  const [bloqueada, cambiarBloqueada] = useState(false);
  const [renovando, cambiarRenovando] = useState(false);
  const [sincronizando, cambiarSincronizando] = useState(false);

  const [modoVisual, setModoVisual] = useState<"2d" | "3d">("3d");
  const [mostrarLectorCamara, setMostrarLectorCamara] = useState(false);
  const [estudioAbierto, setEstudioAbierto] = useState(false);
  const [itemQr3d, setItemQr3d] = useState<ItemQr3D | null>(null);
  const [salud3d, setSalud3d] = useState<boolean | null>(null);
  const [rotando3d, setRotando3d] = useState(false);
  const [versionModelo3d, setVersionModelo3d] = useState(0);

  const [config3d, setConfig3d] = useState<ConfiguracionQr3DLocal>(() =>
    construirConfigInicial(slug, nombreDestino, informacion),
  );

  const sincronizar = useCallback(
    async function consultar(codigoId?: string) {
      if (bloqueo.current || !navigator.onLine) return;
      if (solicitud.current) {
        consultaPendiente.current = true;
        return;
      }
      solicitud.current = true;
      const version = versionConexion.current;
      cambiarSincronizando(true);
      const inicio = performance.now();
      if (codigoId) cambiarRenovando(true);
      try {
        const respuesta = await sincronizarPantalla(slug, codigoId);
        if (!navigator.onLine || version !== versionConexion.current) return;
        if (!respuesta.ok) {
          cambiarPantalla(undefined);
          cambiarError(respuesta.mensaje);
          cambiarRequiereSesion(respuesta.estado === 401);
          bloqueo.current = [401, 403, 404].includes(respuesta.estado);
          cambiarBloqueada(bloqueo.current);
          return;
        }
        const datos = respuesta.datos;
        const instante = performance.now();
        cambiarAhora(instante);
        cambiarPantalla({
          datos,
          venceLocal:
            inicio +
            Date.parse(datos.codigo.venceEn) -
            Date.parse(datos.horaServidor),
        });
        cambiarError("");

        if (
          ultimoTotalHoy.current !== undefined &&
          datos.totalHoy > ultimoTotalHoy.current
        ) {
          setAlertaEscaneo(
            `Visitas actualizadas. Total de hoy: ${datos.totalHoy}.`,
          );
        }
        ultimoTotalHoy.current = datos.totalHoy;
      } catch {
        if (version !== versionConexion.current) return;
        cambiarPantalla(undefined);
        cambiarError("Se perdió la conexión. Esperando sincronización.");
      } finally {
        solicitud.current = false;
        cambiarSincronizando(false);
        if (codigoId) cambiarRenovando(false);
        if (
          (consultaPendiente.current || version !== versionConexion.current) &&
          !document.hidden
        ) {
          consultaPendiente.current = false;
          void consultar();
        }
      }
    },
    [slug],
  );

  const tiempoReal = useActividadVisitas(slug, sincronizar, !bloqueada);
  const venceLocal = pantalla?.venceLocal;
  const venceLocalRef = useRef<number | undefined>(venceLocal);
  useEffect(() => {
    venceLocalRef.current = venceLocal;
  }, [venceLocal]);

  useEffect(() => {
    function actualizar() {
      const refVence = venceLocalRef.current;
      if (refVence !== undefined && performance.now() >= refVence) {
        cambiarAhora(performance.now());
      }
      if (!document.hidden) void sincronizar();
    }
    function desconectar() {
      versionConexion.current++;
      cambiarPantalla(undefined);
      cambiarError("Se perdió la conexión. Esperando sincronización.");
    }
    const consulta = window.setInterval(() => {
      if (!tiempoReal) actualizar();
    }, 4000);
    window.addEventListener("offline", desconectar);
    window.addEventListener("online", actualizar);
    document.addEventListener("visibilitychange", actualizar);
    if (navigator.onLine) actualizar();
    else desconectar();
    return () => {
      window.clearInterval(consulta);
      window.removeEventListener("offline", desconectar);
      window.removeEventListener("online", actualizar);
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, [sincronizar, tiempoReal]);

  useEffect(() => {
    if (venceLocal === undefined) return;
    const demora = venceLocal - performance.now();
    if (demora <= 0) return;
    const renovar = window.setTimeout(() => {
      cambiarAhora(performance.now());
      if (!document.hidden) void sincronizar();
    }, Math.ceil(demora));
    return () => window.clearTimeout(renovar);
  }, [venceLocal, sincronizar]);

  // Obtener y vincular estado con la API 3D-QR vía proxy seguro
  useEffect(() => {
    let cancelado = false;
    let timerReintento: number | undefined;
    async function cargarEstado3d(intento = 0) {
      const estado = await obtenerEstadoQr3dAdmin(slug);
      if (cancelado) return;
      const activo = Boolean(estado.disponible && estado.conectado);
      setSalud3d(activo);
      if (estado.item) {
        setItemQr3d(estado.item);
        setConfig3d((prev) => ({
          ...prev,
          qrId3d: estado.item?.id || prev.qrId3d,
          viewerConfig:
            !informacion?.viewerConfig3d && estado.item?.viewerConfig
              ? normalizarViewerConfig(estado.item.viewerConfig)
              : prev.viewerConfig,
        }));
      } else if (!activo && intento === 0) {
        timerReintento = window.setTimeout(() => {
          if (!cancelado) void cargarEstado3d(1);
        }, 1000);
      }
    }
    void cargarEstado3d();
    return () => {
      cancelado = true;
      if (timerReintento !== undefined) window.clearTimeout(timerReintento);
    };
  }, [slug, informacion?.viewerConfig3d]);

  const restante = pantalla ? Math.max(0, pantalla.venceLocal - ahora) : 0;
  const codigo = pantalla?.datos.codigo;
  useReintentoAlVencer(
    pantalla !== undefined && restante === 0 && !sincronizando,
    sincronizar,
  );
  const duracion = codigo
    ? Date.parse(codigo.venceEn) - Date.parse(codigo.creadoEn)
    : 1;
  const vigente = codigo && restante > 0 && !renovando;

  function descargarQrPng() {
    if (!codigo) return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      "canvas[aria-label='QR de verificación de visita']",
    );
    if (!canvas) return;
    const enlace = document.createElement("a");
    enlace.download = `qr-munay-${slug}.png`;
    enlace.href = canvas.toDataURL("image/png");
    enlace.click();
  }

  function imprimirCartel() {
    if (!codigo || !pantalla) return;
    const canvas = document.querySelector<HTMLCanvasElement>(
      "canvas[aria-label='QR de verificación de visita']",
    );
    const dataUrl = canvas ? canvas.toDataURL("image/png") : "";
    const ventana = window.open("", "_blank");
    if (!ventana) return;
    ventana.document.write(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>QR de Acceso - ${pantalla.datos.destino.nombre}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center; padding: 40px; color: #14312b; background: #fff; }
    .card { max-width: 440px; margin: 0 auto; border: 2px solid #14312b; border-radius: 24px; padding: 32px; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
    h1 { font-size: 24px; margin-bottom: 8px; color: #11342c; font-family: serif; }
    p.sub { font-size: 14px; color: #526a60; margin-bottom: 24px; }
    img.qr { width: 300px; height: 300px; margin: 0 auto 20px; display: block; border-radius: 12px; }
    .inst { font-size: 13px; color: #335346; line-height: 1.5; margin-top: 16px; }
    .badge { display: inline-block; padding: 4px 14px; background: #e6f4ea; color: #137333; border-radius: 99px; font-size: 12px; font-weight: 600; margin-bottom: 16px; }
    @media print { body { padding: 0; } .card { box-shadow: none; border-color: #000; } }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">Atractivo Oficial · Munay</span>
    <h1>${pantalla.datos.destino.nombre}</h1>
    <p class="sub">Verificación de Visita Turística</p>
    ${dataUrl ? `<img class="qr" src="${dataUrl}" alt="Código QR de Visita">` : ""}
    <p class="inst">Apunta con la cámara de tu teléfono móvil o desde la web para escanear el código y registrar tu visita en Munay.</p>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    ventana.document.close();
  }

  async function ejecutarRotacion3D() {
    if (!itemQr3d) return;
    setRotando3d(true);
    try {
      await forzarRotacionQr3D(itemQr3d.id);
      if (codigo?.id) void sincronizar(codigo.id);
    } finally {
      setRotando3d(false);
    }
  }

  const originActual =
    typeof window !== "undefined" ? window.location.origin : "";
  const urlVisitaCanonica =
    vigente && pantalla
      ? generarEnlaceQr(pantalla.datos.codigo.valor, originActual)
      : "";
  const qrId3dEfectivo = itemQr3d?.id || config3d.qrId3d || null;
  const modeloGlbEfectivo =
    config3d.modelo3dUrl ||
    (qrId3dEfectivo && itemQr3d?.model_filename
      ? `${URL_BASE_API_QR3D}/api/qr/${encodeURIComponent(qrId3dEfectivo)}/model`
      : null);
  const claveRecarga3d = `${itemQr3d?.updated_at ?? ""}-${versionModelo3d}`;

  return (
    <div className="space-y-6">
      {/* 1. Actividad de visitas — Primero y ocupando todo el ancho */}
      <section className="space-y-5 rounded-3xl border border-stone-200 bg-white p-5 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <h2 className="text-2xl font-bold text-teal-950">
              Actividad de visitas
            </h2>
            <p className="mt-1 flex items-center gap-2 text-xs text-[#526a60]">
              <span
                aria-hidden="true"
                className={`size-2 rounded-full ${tiempoReal ? "bg-emerald-600" : "bg-amber-500"}`}
              />
              {tiempoReal
                ? "Actualización en tiempo real"
                : "Actualización periódica cada 4 segundos"}
            </p>
          </div>
          {pantalla && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3.5 py-1.5 text-xs font-semibold text-teal-950 border border-teal-900/10">
              <Icono nombre="check-circle" tamano={14} className="text-teal-800" />
              <span>Hoy: {pantalla.datos.totalHoy} verificada{pantalla.datos.totalHoy === 1 ? "" : "s"}</span>
            </span>
          )}
        </div>

        {pantalla && (
          <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] items-start">
            <div className="space-y-3">
              <div className="rounded-2xl border border-teal-900/10 bg-teal-50 p-5 sm:p-6 text-teal-950">
                <p className="text-sm font-medium">Visitas verificadas hoy</p>
                <p className="mt-2 text-5xl font-bold tabular-nums">
                  {pantalla.datos.totalHoy}
                </p>
                <p className="mt-2 text-xs text-teal-900/75">
                  Conteo verificado durante la jornada actual.
                </p>
              </div>
              <div
                role="status"
                className={
                  alertaEscaneo
                    ? "rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm font-medium text-emerald-950"
                    : "sr-only"
                }
              >
                {alertaEscaneo}
              </div>
            </div>

            <div className="space-y-3 min-w-0">
              <h3 className="text-base font-bold text-teal-950">
                Verificaciones recientes
              </h3>
              <ListaVisitas visitas={pantalla.datos.recientes} />
            </div>
          </div>
        )}

        <div className="border-t border-stone-100 pt-4">
          <Historial slug={slug} />
        </div>
      </section>

      {/* 2. Código de acceso */}
      <section className="space-y-5 rounded-3xl border border-stone-200 bg-white p-5 sm:p-7 shadow-sm">
        {/* Cabecera */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-4">
          <div>
            <h2 className="text-xl font-bold text-teal-950">
              Código de acceso
            </h2>
            <p className="text-xs text-stone-600">
              Generación y rotación dinámica para control de acceso al destino.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={
                vigente
                  ? "rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-950"
                  : "rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700"
              }
            >
              {vigente
                ? "Sesión activa"
                : error
                  ? "QR no disponible"
                  : "Sincronizando"}
            </span>
          </div>
        </div>

        {/* Barra de pestañas y herramientas */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-stone-100 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setModoVisual("2d")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
                modoVisual === "2d"
                  ? "bg-white text-teal-950 shadow-xs"
                  : "text-stone-600 hover:text-teal-950"
              }`}
            >
              <Icono nombre="qr-code" tamano={14} />
              <span>Vista 2D (HD)</span>
            </button>
            <button
              type="button"
              onClick={() => setModoVisual("3d")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-all cursor-pointer ${
                modoVisual === "3d"
                  ? "bg-white text-teal-950 shadow-xs"
                  : "text-stone-600 hover:text-teal-950"
              }`}
            >
              <Icono nombre="cube" tamano={14} />
              <span>Vista 3D Interactiva</span>
              {salud3d && (
                <span
                  className="size-1.5 rounded-full bg-emerald-500"
                  title="API 3D-QR activa"
                />
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {modoVisual === "3d" && (
              <button
                type="button"
                onClick={() => setEstudioAbierto(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#174238] px-3 text-xs font-semibold text-white hover:bg-[#23574a] cursor-pointer shadow-xs"
              >
                <Icono nombre="sliders" tamano={14} />
                <span>Estudio Visual 3D</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMostrarLectorCamara((prev) => !prev)}
              className={`inline-flex min-h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-all cursor-pointer ${
                mostrarLectorCamara
                  ? "border-teal-700 bg-teal-950 text-white"
                  : "border-teal-300 bg-teal-50 text-teal-950 hover:bg-teal-100"
              }`}
            >
              <Icono nombre="camera" tamano={14} />
              <span>
                {mostrarLectorCamara
                  ? "Ocultar cámara"
                  : "Probar con cámara web"}
              </span>
            </button>
          </div>
        </div>

        {mostrarLectorCamara && (
          <LectorQrAdmin
            codigoActivoEsperado={codigo?.valor}
            nombreDestino={pantalla?.datos.destino.nombre}
            onCerrar={() => setMostrarLectorCamara(false)}
          />
        )}

        {vigente && (
          <dl className="grid gap-2 rounded-xl bg-[#f3f6f2] p-3 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-stone-500">Sesión del QR</dt>
              <dd className="mt-0.5 break-all font-mono font-medium text-[#174238]">
                {codigo.id}
              </dd>
            </div>
            <div>
              <dt className="text-stone-500">Hora de generación (Lima)</dt>
              <dd className="mt-0.5 font-medium text-[#174238]">
                <time dateTime={codigo.creadoEn}>
                  {fechaVisita.format(new Date(codigo.creadoEn))}
                </time>
              </dd>
            </div>
          </dl>
        )}

        {/* Visualizador QR (Modo 2D o Modo 3D) */}
        <div className="rounded-2xl bg-[#f5f2e8] p-3 sm:p-5">
          {vigente ? (
            modoVisual === "2d" ? (
              <div className="space-y-4">
                <CodigoQr key={codigo.id} valor={codigo.valor} />
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={descargarQrPng}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50 shadow-xs active:scale-95 transition-all cursor-pointer"
                  >
                    <Icono nombre="download" tamano={14} />
                    <span>Descargar PNG HD</span>
                  </button>
                  <button
                    type="button"
                    onClick={imprimirCartel}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50 shadow-xs active:scale-95 transition-all cursor-pointer"
                  >
                    <Icono nombre="printer" tamano={14} />
                    <span>Imprimir Cartel</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <VisorQr3D
                  urlVisita={urlVisitaCanonica}
                  nombreDestino={
                    config3d.tituloQr3d || pantalla.datos.destino.nombre
                  }
                  slugDestino={slug}
                  qrId3d={qrId3dEfectivo}
                  claveRecarga={claveRecarga3d}
                  modeloGlbUrl={modeloGlbEfectivo}
                  imagenAsignadaUrl={
                    config3d.imagen3dUrl || imagenUrl || null
                  }
                  colorPrimario={config3d.color3d || "#14312b"}
                  viewerConfig={config3d.viewerConfig}
                  fondoImagenUrl={
                    (() => {
                      const fr = resolverFondoVisitantes3D({
                        modo: config3d.fondo3dModo,
                        urlPersonalizada: config3d.fondo3dUrl,
                        oscuridad: config3d.fondo3dOscuridad,
                        imagenDestinoUrl: config3d.imagen3dUrl || imagenUrl || null,
                      });
                      return fr.usarImagen ? fr.imagenUrl : null;
                    })()
                  }
                  fondoOscuridad={
                    config3d.fondo3dOscuridad ?? OSCURIDAD_FONDO_DEFECTO
                  }
                  pausado={estudioAbierto}
                  onAbrirEstudio={() => setEstudioAbierto(true)}
                  onAlternarModoPlano={() => setModoVisual("2d")}
                  onConfigToolbarChange={(parcial: Partial<ViewerConfig3D>) =>
                    setConfig3d((prev) => ({
                      ...prev,
                      viewerConfig: { ...prev.viewerConfig, ...parcial },
                    }))
                  }
                />
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-stone-600">
                    <span
                      className={`size-2 rounded-full ${
                        salud3d ? "bg-emerald-500" : "bg-stone-400"
                      }`}
                    />
                    <span>
                      {salud3d
                        ? "API 3D-QR conectada (Puerto 3100)"
                        : "Visor 3D nativo Three.js activo"}
                    </span>
                  </div>
                  {itemQr3d && (
                    <div className="flex items-center gap-2">
                      <a
                        href={construirUrlVistaPublica3D(itemQr3d)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-teal-900 underline hover:text-teal-700"
                      >
                        <span>Tótem 3D público</span>
                        <Icono nombre="arrow-up-right" tamano={13} />
                      </a>
                      <button
                        type="button"
                        disabled={rotando3d}
                        onClick={() => void ejecutarRotacion3D()}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1 font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Icono nombre="refresh" tamano={13} />
                        <span>
                          {rotando3d ? "Rotando 3D…" : "Rotar textura 3D"}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )
          ) : (
            <p
              role="status"
              className="mx-auto grid min-h-56 max-w-xs place-items-center text-center text-sm text-stone-700"
            >
              {error ||
                (pantalla ? "Renovando código…" : "Preparando el código…")}
            </p>
          )}
        </div>

        {vigente && pantalla && (
          <BarraVigenciaQr
            venceLocal={pantalla.venceLocal}
            duracion={duracion}
          />
        )}

        <p className="text-xs leading-relaxed text-stone-600">
          Código descartable de un solo uso (vigencia máxima de{" "}
          {formatearDuracionQr(
            config3d.duracionQrSegundos ?? DURACION_QR_DEFECTO_SEG,
          )}
          ). Una vez escaneado o al vencer ese tiempo, se invalida y se genera
          uno nuevo automáticamente. Quien ya comprobó el código puede confirmar
          su ubicación con su permiso temporal.
        </p>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href={`/pantalla-qr?destino=${encodeURIComponent(slug)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-teal-950 px-4 text-sm font-semibold text-white hover:bg-teal-800 shadow-xs"
          >
            <span>Abrir pantalla para visitantes</span>
            <Icono nombre="arrow-up-right" tamano={15} />
          </Link>
          <BotonCopiarEnlaceTransmision slug={slug} />
          {codigo && (
            <ModalAficheImprimible
              nombreDestino={nombreDestino ?? slug}
              codigoValor={codigo.valor}
            />
          )}
        </div>

        {requiereSesion && (
          <Link
            href="/ingresar?aviso=sesion"
            className="font-semibold underline"
          >
            Iniciar sesión
          </Link>
        )}

        {error && !bloqueada && (
          <button
            type="button"
            disabled={sincronizando}
            onClick={() => void sincronizar()}
            className="min-h-11 font-semibold text-teal-900 underline disabled:opacity-50"
          >
            Reintentar sincronización
          </button>
        )}

        {vigente &&
          (confirmacion === codigo.id ? (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-semibold">¿Renovar el QR ahora?</p>
              <p>
                El código que se muestra dejará de aceptar nuevos escaneos.
                Las verificaciones en curso podrán continuar.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  disabled={sincronizando}
                  onClick={() => {
                    cambiarConfirmacion(undefined);
                    void sincronizar(codigo.id);
                  }}
                  className="min-h-11 rounded-lg bg-teal-950 px-4 font-semibold text-white disabled:opacity-50"
                >
                  Confirmar renovación
                </button>
                <button
                  type="button"
                  onClick={() => cambiarConfirmacion(undefined)}
                  className="min-h-11 px-2 font-semibold underline"
                >
                  Cancelar
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => cambiarConfirmacion(codigo.id)}
              className="min-h-11 text-sm font-semibold text-teal-950 underline underline-offset-4"
            >
              Generar nuevo QR
            </button>
          ))}
      </section>

      {/* 3. Ajustes del QR, Modelo 3D e Iluminación */}
      <PanelConfigQr3D
        slug={slug}
        destinoId={destinoId || pantalla?.datos.destino.id || ""}
        nombrePorDefecto={
          nombreDestino || pantalla?.datos.destino.nombre || slug
        }
        imagenPorDefecto={imagenUrl}
        itemQr3d={itemQr3d}
        config={config3d}
        onAbrirEstudio={() => setEstudioAbierto(true)}
        onChangeConfig={(nueva) => {
          setConfig3d(nueva);
          if (nueva.modelo3dUrl !== config3d.modelo3dUrl) {
            setModoVisual("3d");
          }
        }}
        onSincronizado={(item) => {
          if (item) {
            setItemQr3d(item);
            setSalud3d(true);
          }
          setVersionModelo3d((v) => v + 1);
          void sincronizar();
        }}
      />

      {/* Modal del Estudio Visual 3D al lado del modelo (tal cual API 3D-QR) */}
      <ModalEstudioQr3D
        key={claveRecarga3d}
        abierto={estudioAbierto}
        onCerrar={() => setEstudioAbierto(false)}
        slug={slug}
        nombreDestino={
          config3d.tituloQr3d ||
          pantalla?.datos.destino.nombre ||
          nombreDestino ||
          slug
        }
        urlVisita={
          urlVisitaCanonica ||
          `${originActual || "http://localhost:3000"}/verificar-visita?destino=${encodeURIComponent(slug)}`
        }
        qrId3d={qrId3dEfectivo}
        modeloGlbUrl={modeloGlbEfectivo}
        imagenAsignadaUrl={config3d.imagen3dUrl || imagenUrl || null}
        colorPrimario={config3d.color3d || "#14312b"}
        viewerConfig={config3d.viewerConfig}
        fondo3dModo={config3d.fondo3dModo}
        fondo3dUrl={config3d.fondo3dUrl}
        fondo3dOscuridad={config3d.fondo3dOscuridad}
        onChangeFondo3d={(parcial) =>
          setConfig3d((prev) => ({ ...prev, ...parcial }))
        }
        onChangeViewerConfig={(nuevaCfg) =>
          setConfig3d((prev) => ({ ...prev, viewerConfig: nuevaCfg }))
        }
        onGuardado={(cfgGuardada, itemActualizado) => {
          setConfig3d((prev) => ({
            ...prev,
            qrId3d: itemActualizado?.id || prev.qrId3d,
            viewerConfig: cfgGuardada,
          }));
          if (itemActualizado) {
            setItemQr3d(itemActualizado);
            setSalud3d(true);
          }
        }}
      />
    </div>
  );
}
