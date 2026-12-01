"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icono } from "@/features/ui/iconos";
import { consultarPantallaPublica } from "./acciones";
import { generarEnlaceQr } from "./enlace-qr";
import { useReintentoAlVencer } from "./usar-reintento-al-vencer";
import { type DestinoVisita, type PantallaVisitas } from "./tipos";
import { VisorQr3D } from "./visor-qr-3d";
import {
  normalizarViewerConfig,
  resolverFondoVisitantes3D,
  type ViewerConfig3D,
} from "./config-visor-3d";
import type { ConfiguracionQr3DLocal } from "./panel-config-qr3d";

type DatosPantalla = Omit<PantallaVisitas, "recientes" | "totalHoy">;

type EstadoPantalla = { datos: DatosPantalla; venceLocal: number };

export function PantallaTransmision({
  destinos,
  destinoInicial,
  datosIniciales,
  fondoInicial,
}: {
  destinos: DestinoVisita[];
  destinoInicial: string;
  datosIniciales?: DatosPantalla;
  fondoInicial?: string;
}) {
  const slugActual = destinoInicial;
  const [pantalla, setPantalla] = useState<EstadoPantalla | undefined>(() => {
    if (!datosIniciales) return undefined;
    return {
      datos: datosIniciales,
      venceLocal:
        Date.now() +
        Date.parse(datosIniciales.codigo.venceEn) -
        Date.parse(datosIniciales.horaServidor),
    };
  });
  const [ahora, setAhora] = useState(0);
  const [error, setError] = useState("");
  const [sincronizando, setSincronizando] = useState(false);
  const [origen, setOrigen] = useState("");
  const [animandoCambio, setAnimandoCambio] = useState(false);
  const [notificacionEscaneo, setNotificacionEscaneo] = useState<string | null>(
    null,
  );
  const [config3dLocal, setConfig3dLocal] = useState<
    Partial<ConfiguracionQr3DLocal>
  >({});

  const codigoIdPrevioRef = useRef<string | undefined>(
    datosIniciales?.codigo.id,
  );
  const temporizadorNotifRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const solicitudRef = useRef(false);
  const versionConexion = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = window.setTimeout(() => {
      setOrigen(window.location.origin);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    function cargarConfigLocal() {
      try {
        const guardado = localStorage.getItem(`munay_config_qr3d_${slugActual}`);
        if (guardado) {
          setConfig3dLocal(
            JSON.parse(guardado) as Partial<ConfiguracionQr3DLocal>,
          );
        } else {
          setConfig3dLocal({});
        }
      } catch {
        // ignore
      }
    }
    const id = window.setTimeout(cargarConfigLocal, 0);
    window.addEventListener("storage", cargarConfigLocal);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("storage", cargarConfigLocal);
    };
  }, [slugActual]);

  const destinoSeleccionado =
    destinos.find((d) => d.slug === slugActual) ?? destinos[0];

  const infoDestino = (pantalla?.datos.destino.informacion ??
    destinoSeleccionado?.informacion) as
    | Record<string, unknown>
    | null
    | undefined;

  const titulo3dMostrado =
    (typeof infoDestino?.tituloQr3d === "string" && infoDestino.tituloQr3d) ||
    config3dLocal.tituloQr3d ||
    destinoSeleccionado?.nombre ||
    "";

  const modeloGlb3d =
    (typeof infoDestino?.modelo3dUrl === "string" && infoDestino.modelo3dUrl) ||
    config3dLocal.modelo3dUrl ||
    (!infoDestino?.sinMaqueta3d &&
    (slugActual.toLowerCase().includes("sipan") ||
      slugActual.toLowerCase().includes("tumbas"))
      ? "/modelos3d/museo_sipan.glb"
      : null);

  const imagen3dMostrada =
    (typeof infoDestino?.imagen3dUrl === "string" && infoDestino.imagen3dUrl) ||
    config3dLocal.imagen3dUrl ||
    pantalla?.datos.destino.imagenUrl ||
    destinoSeleccionado?.imagenUrl ||
    null;

  const color3dMostrado =
    (typeof infoDestino?.color3d === "string" && infoDestino.color3d) ||
    config3dLocal.color3d ||
    "#14312b";

  const qrId3dMostrado =
    (typeof infoDestino?.qrId3d === "string" && infoDestino.qrId3d) ||
    config3dLocal.qrId3d ||
    null;

  const viewerConfigDestino = normalizarViewerConfig(
    (infoDestino?.viewerConfig3d as Partial<ViewerConfig3D> | undefined) ??
      config3dLocal.viewerConfig,
    {
      luzPreset:
        typeof infoDestino?.luzPreset === "string"
          ? infoDestino.luzPreset
          : undefined,
      sunAzimuth:
        typeof infoDestino?.sunAzimuth === "number"
          ? infoDestino.sunAzimuth
          : undefined,
      sunElevation:
        typeof infoDestino?.sunElevation === "number"
          ? infoDestino.sunElevation
          : undefined,
      sunIntensity:
        typeof infoDestino?.sunIntensity === "number"
          ? infoDestino.sunIntensity
          : undefined,
      ambientIntensity:
        typeof infoDestino?.ambientIntensity === "number"
          ? infoDestino.ambientIntensity
          : undefined,
      exposure:
        typeof infoDestino?.exposure === "number"
          ? infoDestino.exposure
          : undefined,
    },
  );

  const sincronizar = useCallback(
    async function consultar() {
      if (solicitudRef.current || !navigator.onLine) return;
      solicitudRef.current = true;
      const version = versionConexion.current;
      setSincronizando(true);
      const inicio = Date.now();

      try {
        const respuesta = await consultarPantallaPublica(slugActual);
        if (!navigator.onLine || version !== versionConexion.current) return;
        if (!respuesta.ok) {
          setPantalla(undefined);
          setError(respuesta.mensaje);
          return;
        }

        const datos = respuesta.datos;
        const nuevoCodigoId = datos.codigo.id;

        if (
          codigoIdPrevioRef.current &&
          codigoIdPrevioRef.current !== nuevoCodigoId
        ) {
          setAnimandoCambio(true);
          setNotificacionEscaneo(
            "¡QR escaneado! Preparando nuevo código para el siguiente visitante…",
          );

          if (temporizadorNotifRef.current) {
            clearTimeout(temporizadorNotifRef.current);
          }

          setTimeout(() => {
            setNotificacionEscaneo(
              "¡Nuevo código listo! Escanea para verificar tu visita.",
            );
          }, 800);

          setTimeout(() => {
            setAnimandoCambio(false);
          }, 1800);

          temporizadorNotifRef.current = setTimeout(() => {
            setNotificacionEscaneo(null);
          }, 4500);
        }

        codigoIdPrevioRef.current = nuevoCodigoId;

        const instante = Date.now();
        setAhora(instante);
        setPantalla({
          datos,
          venceLocal:
            inicio +
            Date.parse(datos.codigo.venceEn) -
            Date.parse(datos.horaServidor),
        });
        setError("");
      } catch {
        if (version !== versionConexion.current) return;
        setPantalla(undefined);
        setError("Se perdió la conexión. Reintentando sincronización…");
      } finally {
        solicitudRef.current = false;
        setSincronizando(false);
      }
    },
    [slugActual],
  );

  const venceLocal = pantalla?.venceLocal;
  const venceLocalRef = useRef<number | undefined>(venceLocal);
  useEffect(() => {
    venceLocalRef.current = venceLocal;
  }, [venceLocal]);

  useEffect(() => {
    function actualizar() {
      const refVence = venceLocalRef.current;
      if (refVence !== undefined && Date.now() >= refVence) {
        setAhora(Date.now());
      }
      if (!document.hidden) void sincronizar();
    }
    function desconectar() {
      versionConexion.current++;
      setPantalla(undefined);
      setError("Sin conexión a internet.");
    }

    const intervalo = window.setInterval(actualizar, 1200);
    const inicial = window.setTimeout(() => {
      if (navigator.onLine) actualizar();
      else desconectar();
    }, 0);

    window.addEventListener("offline", desconectar);
    window.addEventListener("online", actualizar);
    document.addEventListener("visibilitychange", actualizar);

    return () => {
      window.clearTimeout(inicial);
      window.clearInterval(intervalo);
      window.removeEventListener("offline", desconectar);
      window.removeEventListener("online", actualizar);
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, [sincronizar]);

  useEffect(() => {
    if (venceLocal === undefined) return;
    const demora = venceLocal - Date.now();
    if (demora <= 0) return;
    const renovar = window.setTimeout(() => {
      setAhora(Date.now());
      if (!document.hidden) void sincronizar();
    }, Math.ceil(demora));
    return () => window.clearTimeout(renovar);
  }, [venceLocal, sincronizar]);

  const codigo = pantalla?.datos.codigo;
  const restante = pantalla ? Math.max(0, pantalla.venceLocal - ahora) : 0;
  useReintentoAlVencer(
    pantalla !== undefined && restante === 0 && !sincronizando,
    sincronizar,
  );
  const vigente = codigo && restante > 0;
  const fondoResuelto = resolverFondoVisitantes3D({
    modo: infoDestino?.fondo3dModo ?? config3dLocal.fondo3dModo ?? "defecto",
    urlPersonalizada: infoDestino?.fondo3dUrl ?? config3dLocal.fondo3dUrl,
    oscuridad:
      infoDestino?.fondo3dOscuridad ?? config3dLocal.fondo3dOscuridad,
    imagenDestinoUrl: imagen3dMostrada,
    parametroQuery: fondoInicial,
  });
  const tieneFondoVisual =
    fondoResuelto.usarImagen && Boolean(fondoResuelto.imagenUrl);
  const originCalculado =
    origen ||
    (typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "http://localhost:3000");
  const urlVisita = codigo ? generarEnlaceQr(codigo.valor, originCalculado) : "";

  return (
    <div className="relative flex h-dvh w-full flex-col overflow-hidden bg-[#091210] text-white select-none selection:bg-teal-200">
      {/* Imagen de fondo optimizada para resaltar el apartado 3D de visitantes */}
      {tieneFondoVisual && fondoResuelto.imagenUrl && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#091210]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={fondoResuelto.imagenUrl}
            alt=""
            aria-hidden="true"
            className="size-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background: `radial-gradient(ellipse at 50% 48%, rgba(6, 12, 10, ${(
                fondoResuelto.oscuridad / 220
              ).toFixed(2)}) 0%, rgba(6, 12, 10, ${Math.min(
                0.88,
                Math.max(0.18, fondoResuelto.oscuridad / 100 + 0.16),
              ).toFixed(2)}) 100%)`,
            }}
          />
        </div>
      )}

      <main className="relative z-10 flex-1 size-full">
        {/* Escenario 3D cubriendo completamente la pantalla para el visitante */}
        {vigente && urlVisita ? (
          <div className="absolute inset-0 size-full">
            <VisorQr3D
              urlVisita={urlVisita}
              nombreDestino={titulo3dMostrado || destinoSeleccionado.nombre}
              slugDestino={destinoSeleccionado.slug}
              qrId3d={qrId3dMostrado}
              modeloGlbUrl={modeloGlb3d}
              imagenAsignadaUrl={imagen3dMostrada}
              colorPrimario={color3dMostrado}
              viewerConfig={viewerConfigDestino}
              ocultarPie
              permitirAgrandar={false}
              ocultarControlesBarra
              pantallaCompletaEscenario
              transparente={tieneFondoVisual}
              alturaClase="h-full min-h-dvh"
              claseContenedor="h-full"
            />
          </div>
        ) : (
          <div className="flex size-full flex-col items-center justify-center space-y-3 p-6 text-center">
            {!error && (
              <div
                aria-hidden="true"
                className="size-10 rounded-full border-4 border-emerald-400 border-t-transparent motion-safe:animate-spin"
              />
            )}
            <p role="status" className="text-sm font-semibold text-stone-100">
              {error ||
                (pantalla ? "Renovando código…" : "Preparando experiencia 3D…")}
            </p>
            {error && (
              <button
                type="button"
                onClick={() => void sincronizar()}
                className="mt-2 min-h-10 cursor-pointer rounded-xl bg-[#174238] px-4 py-2 text-xs font-semibold text-white hover:bg-[#23574a]"
              >
                Reintentar conexión
              </button>
            )}
          </div>
        )}

        {/* Cabecera flotante informativa para el visitante */}
        <div className="pointer-events-none absolute top-3 left-3 sm:top-5 sm:left-5 z-20 max-w-[calc(100%-1.5rem)] sm:max-w-lg">
          <div className="inline-flex flex-col gap-1 rounded-2xl border border-white/15 bg-[#0b1714]/90 px-3.5 py-2.5 sm:px-4 sm:py-3 text-left text-white shadow-xl">
            <div className="flex items-center gap-2">
              <span className="relative flex size-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
              </span>
              <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                Código descartable · Se renueva al escanear
              </span>
            </div>
            <h1 className="wrap-anywhere font-serif text-lg font-semibold leading-tight sm:text-2xl">
              {titulo3dMostrado || destinoSeleccionado.nombre}
            </h1>
            <p className="text-[11px] leading-snug text-stone-200/90 sm:text-xs">
              Abre la cámara de tu celular y escanea el código para verificar tu
              visita.
            </p>
          </div>
        </div>

        {/* Notificación flotante tras escaneo */}
        {notificacionEscaneo && (
          <div
            role="status"
            className="pointer-events-none fixed top-28 sm:top-5 sm:left-1/2 sm:-translate-x-1/2 inset-x-4 sm:inset-x-auto z-30 mx-auto flex max-w-md items-center justify-center gap-2.5 rounded-2xl border border-emerald-400/50 bg-[#174238] px-4 py-2.5 text-xs font-semibold text-white shadow-2xl sm:text-sm"
          >
            <Icono
              nombre="sparkles"
              tamano={16}
              className="shrink-0 text-emerald-300"
            />
            <span>{notificacionEscaneo}</span>
          </div>
        )}

        {animandoCambio && (
          <div
            aria-live="polite"
            className="pointer-events-none fixed bottom-20 left-1/2 -translate-x-1/2 z-30 inline-flex items-center gap-2 rounded-full border border-emerald-400/40 bg-[#0b1714]/95 px-4 py-2 text-xs font-semibold text-white shadow-xl"
          >
            <span className="size-3.5 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin" />
            <span>Generando nuevo código descartable…</span>
          </div>
        )}
      </main>
    </div>
  );
}
