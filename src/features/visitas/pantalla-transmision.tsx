"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { consultarPantallaPublica, sincronizarPantalla } from "./acciones";
import { generarEnlaceQr } from "./enlace-qr";
import { useReintentoAlVencer } from "./usar-reintento-al-vencer";
import { type DestinoVisita, type PantallaVisitas } from "./tipos";
import {
  VisorQr3D,
} from "./visor-qr-3d";
import type { ConfiguracionQr3DLocal, PresetIluminacion } from "./panel-config-qr3d";

type DatosPantalla = Omit<PantallaVisitas, "recientes" | "totalHoy">;

type EstadoPantalla = { datos: DatosPantalla; venceLocal: number };

type ModoFondo = "defecto" | "preset" | "personalizado" | "gradiente";

type ConfiguracionFondo = {
  modo: ModoFondo;
  imagenUrl: string;
  gradienteClase?: string;
  oscuridadOverlay: number; // 0 a 90 (%)
  desenfoqueFondo: number; // 0 a 20 (px)
  estiloTarjeta: "blanca" | "cristal" | "borde-dorado";
  mostrarLogoCentral: boolean;
};

const PRESETS_FONDO = [
  {
    id: "tumbas-reales",
    nombre: "Tumbas Reales de Sipán",
    subtitulo: "Lambayeque",
    url: "/destinos/tumbas-reales.webp",
  },
  {
    id: "tumbas-exterior",
    nombre: "Tumbas Reales (Exterior)",
    subtitulo: "Fachada piramidal",
    url: "/destinos/tumbas-reales-exterior.webp",
  },
  {
    id: "bosque-pomac",
    nombre: "Bosque de Pómac",
    subtitulo: "Ferreñafe",
    url: "/destinos/bosque-de-pomac.webp",
  },
  {
    id: "pomac-paisaje",
    nombre: "Pómac Silvestre",
    subtitulo: "Área protegida",
    url: "/destinos/bosque-de-pomac-paisaje.webp",
  },
  {
    id: "tucume",
    nombre: "Pirámides de Túcume",
    subtitulo: "Valle de las Pirámides",
    url: "/destinos/tucume.webp",
  },
  {
    id: "tucume-museo",
    nombre: "Museo de Sitio Túcume",
    subtitulo: "Cultura e historia",
    url: "/destinos/tucume-museo.webp",
  },
];

const PRESETS_GRADIENTE = [
  {
    id: "esmeralda-profundo",
    nombre: "Bosque Esmeralda",
    clase: "from-[#0a221b] via-[#11382e] to-[#071813]",
  },
  {
    id: "tierra-mochica",
    nombre: "Tierra Mochica",
    clase: "from-[#2b180d] via-[#452715] to-[#1c1008]",
  },
  {
    id: "noche-museo",
    nombre: "Noche de Museo",
    clase: "from-[#081318] via-[#0f2129] to-[#050c0f]",
  },
];

const CONFIG_FONDO_INICIAL: ConfiguracionFondo = {
  modo: "defecto",
  imagenUrl: "",
  oscuridadOverlay: 45,
  desenfoqueFondo: 3,
  estiloTarjeta: "blanca",
  mostrarLogoCentral: true,
};

const CLAVE_STORAGE_FONDO = "munay_pantalla_qr_fondo_v2";

export function PantallaTransmision({
  destinos,
  destinoInicial,
  datosIniciales,
}: {
  destinos: DestinoVisita[];
  destinoInicial: string;
  datosIniciales?: DatosPantalla;
}) {
  const [slugActual, setSlugActual] = useState(destinoInicial);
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
  const [estadoCopia, cambiarEstadoCopia] = useState("");
  const [pantallaCompleta, setPantallaCompleta] = useState(false);
  const [modoVisualizacion, setModoVisualizacion] = useState<"clasico" | "3d">("3d");
  const [origen, setOrigen] = useState("");
  const [animandoCambio, setAnimandoCambio] = useState(false);
  const [notificacionEscaneo, setNotificacionEscaneo] = useState<string | null>(null);
  const codigoIdPrevioRef = useRef<string | undefined>(datosIniciales?.codigo.id);
  const temporizadorNotifRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigen(window.location.origin);
    }
  }, []);

  // Estados de personalización de fondo
  const [configFondo, setConfigFondo] = useState<ConfiguracionFondo>(CONFIG_FONDO_INICIAL);
  const [panelFondoAbierto, setPanelFondoAbierto] = useState(false);
  const [mensajeArchivo, setMensajeArchivo] = useState("");

  const lienzoRef = useRef<HTMLCanvasElement>(null);
  const solicitudRef = useRef(false);
  const versionConexion = useRef(0);
  const selectorArchivoRef = useRef<HTMLInputElement>(null);

  // Cargar configuración guardada en localStorage
  useEffect(() => {
    try {
      const guardado = localStorage.getItem(CLAVE_STORAGE_FONDO);
      if (guardado) {
        const parseado = JSON.parse(guardado) as Partial<ConfiguracionFondo>;
        setConfigFondo((prev) => ({ ...prev, ...parseado }));
      }
    } catch {
      // localStorage no disponible o cuota superada
    }
  }, []);

  function actualizarConfigFondo(nuevosValores: Partial<ConfiguracionFondo>) {
    setConfigFondo((prev) => {
      const nueva = { ...prev, ...nuevosValores };
      try {
        localStorage.setItem(CLAVE_STORAGE_FONDO, JSON.stringify(nueva));
      } catch {
        // En caso de que la imagen en base64 exceda los 5MB de localStorage
      }
      return nueva;
    });
  }

  function manejarSubidaImagen(evento: React.ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    if (!archivo) return;

    if (!archivo.type.startsWith("image/")) {
      setMensajeArchivo("Por favor selecciona un archivo de imagen válido (JPG, PNG, WebP).");
      return;
    }

    if (archivo.size > 8 * 1024 * 1024) {
      setMensajeArchivo("La imagen seleccionada supera los 8MB. Elige una más ligera.");
      return;
    }

    setMensajeArchivo("Procesando imagen…");
    const lector = new FileReader();
    lector.onload = (e) => {
      const url = e.target?.result as string;
      if (url) {
        actualizarConfigFondo({
          modo: "personalizado",
          imagenUrl: url,
        });
        setMensajeArchivo("¡Imagen aplicada con éxito!");
      }
    };
    lector.onerror = () => {
      setMensajeArchivo("Ocurrió un error al leer la imagen seleccionada.");
    };
    lector.readAsDataURL(archivo);
  }

  function restablecerFondoPorDefecto() {
    actualizarConfigFondo(CONFIG_FONDO_INICIAL);
    try {
      localStorage.removeItem(CLAVE_STORAGE_FONDO);
    } catch {
      // Ignorar
    }
    setMensajeArchivo("");
  }

  const destinoSeleccionado =
    destinos.find((d) => d.slug === slugActual) ?? destinos[0];

  const [config3dLocal, setConfig3dLocal] = useState<Partial<ConfiguracionQr3DLocal>>({});

  useEffect(() => {
    function cargarConfigLocal() {
      try {
        const guardado = localStorage.getItem(`munay_config_qr3d_${slugActual}`);
        if (guardado) {
          setConfig3dLocal(JSON.parse(guardado) as Partial<ConfiguracionQr3DLocal>);
        } else {
          setConfig3dLocal({});
        }
      } catch {
        // ignore
      }
    }
    cargarConfigLocal();
    window.addEventListener("storage", cargarConfigLocal);
    return () => window.removeEventListener("storage", cargarConfigLocal);
  }, [slugActual]);

  const infoDestino = (pantalla?.datos.destino.informacion ?? destinoSeleccionado?.informacion) as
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
    (slugActual.toLowerCase().includes("sipan") || slugActual.toLowerCase().includes("tumbas")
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
  const configLuzDestino = {
    luzPreset: (infoDestino?.luzPreset as PresetIluminacion) || config3dLocal.luzPreset || "auto",
    sunAzimuth:
      typeof infoDestino?.sunAzimuth === "number"
        ? infoDestino.sunAzimuth
        : config3dLocal.sunAzimuth,
    sunElevation:
      typeof infoDestino?.sunElevation === "number"
        ? infoDestino.sunElevation
        : config3dLocal.sunElevation,
    sunIntensity:
      typeof infoDestino?.sunIntensity === "number"
        ? infoDestino.sunIntensity
        : config3dLocal.sunIntensity,
    ambientIntensity:
      typeof infoDestino?.ambientIntensity === "number"
        ? infoDestino.ambientIntensity
        : config3dLocal.ambientIntensity,
    exposure:
      typeof infoDestino?.exposure === "number"
        ? infoDestino.exposure
        : config3dLocal.exposure,
  };

  const sincronizar = useCallback(
    async function consultar() {
      if (solicitudRef.current || !navigator.onLine) return;
      solicitudRef.current = true;
      const version = versionConexion.current;
      setSincronizando(true);
      const inicio = performance.now();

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

        if (codigoIdPrevioRef.current && codigoIdPrevioRef.current !== nuevoCodigoId) {
          // El código anterior fue escaneado o reemplazado: activar mini animación de carga y notificación
          setAnimandoCambio(true);
          setNotificacionEscaneo("¡QR escaneado! Preparando nuevo código para el siguiente visitante…");

          if (temporizadorNotifRef.current) clearTimeout(temporizadorNotifRef.current);

          setTimeout(() => {
            setNotificacionEscaneo("¡Nuevo código listo! Escanea para verificar tu visita.");
          }, 800);

          setTimeout(() => {
            setAnimandoCambio(false);
          }, 1800);

          temporizadorNotifRef.current = setTimeout(() => {
            setNotificacionEscaneo(null);
          }, 4500);
        }

        codigoIdPrevioRef.current = nuevoCodigoId;

        const instante = performance.now();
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

  function cambiarDestino(nuevoSlug: string) {
    if (nuevoSlug === slugActual) return;
    versionConexion.current++;
    codigoIdPrevioRef.current = undefined;
    setPantalla(undefined);
    setError("");
    setSlugActual(nuevoSlug);
  }

  async function renovarManual() {
    if (!codigo || sincronizando) return;
    setSincronizando(true);
    setAnimandoCambio(true);
    setNotificacionEscaneo("Descartando código actual y generando uno nuevo…");
    try {
      const resp = await consultarPantallaPublica(slugActual, codigo.id);
      if (resp.ok) {
        codigoIdPrevioRef.current = resp.datos.codigo.id;
        const instante = performance.now();
        setAhora(instante);
        setPantalla({
          datos: resp.datos,
          venceLocal:
            instante +
            Date.parse(resp.datos.codigo.venceEn) -
            Date.parse(resp.datos.horaServidor),
        });
        setTimeout(() => {
          setNotificacionEscaneo("¡Nuevo código descartable listo! Escanea para verificar tu visita.");
        }, 600);
      }
    } catch {
      // Ignorar si falla la llamada
    } finally {
      setSincronizando(false);
      setTimeout(() => setAnimandoCambio(false), 1600);
      setTimeout(() => setNotificacionEscaneo(null), 4000);
    }
  }

  const codigo = pantalla?.datos.codigo;
  useEffect(() => {
    if (!codigo || !lienzoRef.current) return;
    const canvas = lienzoRef.current;
    const urlVisita = generarEnlaceQr(codigo.valor, window.location.origin);

    void QRCode.toCanvas(canvas, urlVisita, {
      width: 360,
      margin: 3,
      errorCorrectionLevel: "H",
      color: {
        dark: "#14312b",
        light: "#ffffff",
      },
    }).catch(() => {
      setError("Error al renderizar el código QR.");
    });
  }, [codigo]);

  useEffect(() => {
    function actualizar() {
      setAhora(performance.now());
      if (!document.hidden) void sincronizar();
    }
    function desconectar() {
      versionConexion.current++;
      setPantalla(undefined);
      setError("Sin conexión a internet.");
    }

    const reloj = window.setInterval(() => setAhora(performance.now()), 250);
    const intervalo = window.setInterval(actualizar, 1200);

    window.addEventListener("offline", desconectar);
    window.addEventListener("online", actualizar);
    document.addEventListener("visibilitychange", actualizar);

    if (navigator.onLine) actualizar();
    else desconectar();

    return () => {
      window.clearInterval(reloj);
      window.clearInterval(intervalo);
      window.removeEventListener("offline", desconectar);
      window.removeEventListener("online", actualizar);
      document.removeEventListener("visibilitychange", actualizar);
    };
  }, [sincronizar]);

  const venceLocal = pantalla?.venceLocal;
  useEffect(() => {
    if (venceLocal === undefined) return;
    const demora = venceLocal - performance.now();
    if (demora <= 0) return;
    const renovar = window.setTimeout(() => {
      setAhora(performance.now());
      if (!document.hidden) void sincronizar();
    }, Math.ceil(demora));
    return () => window.clearTimeout(renovar);
  }, [venceLocal, sincronizar]);

  useEffect(() => {
    function actualizarPantallaCompleta() {
      setPantallaCompleta(Boolean(document.fullscreenElement));
    }
    document.addEventListener("fullscreenchange", actualizarPantallaCompleta);
    return () => document.removeEventListener("fullscreenchange", actualizarPantallaCompleta);
  }, []);

  function alternarPantallaCompleta() {
    if (!document.fullscreenEnabled) return;
    if (!document.fullscreenElement) {
      void document.documentElement
        .requestFullscreen?.()
        .catch(() => {});
    } else {
      void document
        .exitFullscreen()
        .catch(() => {});
    }
  }

  async function copiarEnlace() {
    const url = new URL(
      `/pantalla-qr?destino=${encodeURIComponent(slugActual)}`,
      window.location.origin,
    ).href;
    try {
      await navigator.clipboard.writeText(url);
      cambiarEstadoCopia("Enlace copiado");
    } catch {
      cambiarEstadoCopia("No se pudo copiar. Usa la dirección del navegador.");
    }
  }

  const restante = pantalla ? Math.max(0, pantalla.venceLocal - ahora) : 0;
  useReintentoAlVencer(
    pantalla !== undefined && restante === 0 && !sincronizando,
    sincronizar,
  );
  const duracion = codigo
    ? Date.parse(codigo.venceEn) - Date.parse(codigo.creadoEn)
    : 1;
  const vigente = codigo && restante > 0;
  const tieneFondoVisual = configFondo.modo !== "defecto";
  const originCalculado =
    origen ||
    (typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "http://localhost:3000");
  const urlVisita = codigo ? generarEnlaceQr(codigo.valor, originCalculado) : "";

  return (
    <div className="relative min-h-dvh flex flex-col bg-[#f5f2e8] text-[#193b33] selection:bg-teal-200 overflow-x-hidden">
      {/* Contenedor de fondo visual personalizado (imagen o gradiente) */}
      {tieneFondoVisual && (
        <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
          {configFondo.modo === "gradiente" ? (
            <div
              className={`absolute inset-0 bg-gradient-to-br ${
                configFondo.gradienteClase ?? "from-[#0a221b] via-[#11382e] to-[#071813]"
              }`}
            />
          ) : configFondo.imagenUrl ? (
            <div
              className="absolute inset-0 bg-cover bg-center transition-all duration-500 ease-out"
              style={{
                backgroundImage: `url(${configFondo.imagenUrl})`,
                filter:
                  configFondo.desenfoqueFondo > 0
                    ? `blur(${configFondo.desenfoqueFondo}px)`
                    : undefined,
                transform:
                  configFondo.desenfoqueFondo > 0 ? "scale(1.06)" : "scale(1.01)",
              }}
            />
          ) : null}
          {/* Capa de oscurecimiento para preservar contraste del texto y QR */}
          <div
            className="absolute inset-0 bg-black transition-opacity duration-300"
            style={{ opacity: configFondo.oscuridadOverlay / 100 }}
          />
        </div>
      )}

      <header
        className={`sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 backdrop-blur-md sm:px-8 transition-colors ${
          tieneFondoVisual
            ? "border-stone-200/80 bg-white/90 text-[#193b33] shadow-xs"
            : "border-[#dedacf] bg-[#fffdf7]/95 text-[#193b33]"
        }`}
      >
        <div className="flex items-center gap-3">
          <Image
            src="/marca/logo-navbar.webp"
            width={360}
            height={80}
            alt="Munay"
            className="h-auto w-24"
          />
        </div>

        {destinos.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
            {destinos.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => cambiarDestino(d.slug)}
                aria-pressed={slugActual === d.slug}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  slugActual === d.slug
                    ? "bg-[#174238] text-white"
                    : "bg-stone-200/70 text-stone-700 hover:bg-stone-300"
                }`}
              >
                {d.nombre}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2">
          {/* Botón principal para abrir el panel de personalización de fondo */}
          <button
            type="button"
            onClick={() => setPanelFondoAbierto(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 shadow-xs hover:bg-stone-50 active:scale-95 transition-all"
            title="Cambiar fondo o subir imagen"
          >
            <span aria-hidden="true">🎨</span>
            <span>Fondo de pantalla</span>
            {tieneFondoVisual && (
              <span className="size-2 rounded-full bg-emerald-500" />
            )}
          </button>

          <details className="relative text-sm font-semibold">
            <summary className="cursor-pointer rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 transition-colors">
              Controles
            </summary>
            <div className="absolute right-0 z-40 mt-2 grid w-56 gap-2 rounded-xl border border-stone-200 bg-white p-3 text-stone-900 shadow-xl">
              <button
                type="button"
                onClick={() => setPanelFondoAbierto(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-50 px-2.5 py-2 text-left text-xs font-semibold text-teal-900 hover:bg-teal-100"
              >
                <span>🎨</span>
                <span>Personalizar fondo / imagen</span>
              </button>

              <Link
                href="/administracion/visitas"
                className="inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                title="Volver al panel administrativo"
              >
                <span>←</span>
                <span>Volver al panel</span>
              </Link>

              <button
                type="button"
                onClick={() => void renovarManual()}
                disabled={sincronizando}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-2.5 py-2 text-left text-xs font-semibold text-emerald-950 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                title="Generar nuevo código descartable ahora"
              >
                <span>⚡</span>
                <span>Generar nuevo código (Simular)</span>
              </button>

              <button
                type="button"
                onClick={() => void copiarEnlace()}
                className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-left text-xs font-semibold text-stone-800 hover:bg-stone-50 active:scale-95 transition-transform"
              >
                Copiar enlace
              </button>
              <button
                type="button"
                onClick={alternarPantallaCompleta}
                className="rounded-lg bg-[#174238] px-3 py-2 text-center text-xs font-semibold text-white hover:bg-[#23574a] active:scale-95 transition-transform"
              >
                {pantallaCompleta ? "Salir de pantalla completa" : "Pantalla completa"}
              </button>
              {estadoCopia && (
                <p role="status" className="text-center text-xs text-stone-600">
                  {estadoCopia}
                </p>
              )}
            </div>
          </details>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center p-4 sm:p-8">
        <div className="w-full min-w-0 max-w-xl space-y-4 text-center sm:space-y-5">
          <div>
            <h1
              className={`wrap-anywhere text-balance font-serif text-3xl leading-tight sm:text-4xl lg:text-5xl transition-colors ${
                tieneFondoVisual
                  ? "text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]"
                  : "text-[#14312b]"
              }`}
            >
              {titulo3dMostrado || destinoSeleccionado.nombre}
            </h1>
            <p
              className={`mt-2 text-sm sm:text-base transition-colors ${
                tieneFondoVisual
                  ? "text-stone-100 font-medium drop-shadow-[0_1px_8px_rgba(0,0,0,0.6)]"
                  : "text-[#465a50]"
              }`}
            >
              Abre la cámara de tu celular y escanea el código para verificar tu
              visita.
            </p>
          </div>

          {/* Notificación flotante de escaneo detectado */}
          {notificacionEscaneo && (
            <div
              role="status"
              className="mx-auto flex max-w-md items-center justify-center gap-2.5 rounded-2xl bg-[#174238] text-white px-5 py-2.5 text-xs sm:text-sm font-semibold shadow-2xl border border-emerald-400/50 backdrop-blur-md transition-all animate-bounce"
            >
              <span className="text-base" aria-hidden="true">🎉</span>
              <span>{notificacionEscaneo}</span>
            </div>
          )}

          <div
            className={`relative mx-auto flex min-w-0 flex-col items-center justify-center rounded-3xl p-4 sm:p-6 transition-all duration-300 ${
              animandoCambio
                ? "ring-4 ring-emerald-500/70 shadow-[0_0_40px_rgba(16,185,129,0.35)] scale-[1.01]"
                : ""
            } ${
              configFondo.estiloTarjeta === "cristal"
                ? "border border-white/50 bg-white/85 shadow-2xl backdrop-blur-xl ring-1 ring-white/40"
                : configFondo.estiloTarjeta === "borde-dorado"
                ? "border-2 border-amber-400 bg-white shadow-[0_0_40px_rgba(245,158,11,0.3)] ring-1 ring-amber-300/60"
                : "border border-[#dedacf] bg-white shadow-2xl"
            }`}
          >
            {/* Mini animación de carga suave al renovar el QR sin recargar la página */}
            {animandoCambio && (
              <div
                aria-live="polite"
                className="absolute inset-0 z-30 flex flex-col items-center justify-center rounded-3xl bg-white/80 backdrop-blur-xs transition-opacity duration-300 pointer-events-none"
              >
                <div className="size-10 rounded-full border-3 border-[#174238] border-t-transparent animate-spin" />
                <p className="mt-2 text-xs font-bold text-[#174238] animate-pulse">
                  Generando nuevo código descartable…
                </p>
              </div>
            )}

            {/* Selector de modo 3D vs 2D en la pantalla de transmisión */}
            <div className="mb-3.5 inline-flex items-center rounded-2xl bg-stone-100/90 p-1 text-xs font-semibold shadow-inner border border-stone-200/80">
              <button
                type="button"
                onClick={() => setModoVisualizacion("3d")}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 transition-all cursor-pointer ${
                  modoVisualizacion === "3d"
                    ? "bg-[#174238] text-white shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                <span>🏛️ Vista QR 3D</span>
                <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
              </button>
              <button
                type="button"
                onClick={() => setModoVisualizacion("clasico")}
                className={`rounded-xl px-3.5 py-1.5 transition-all cursor-pointer ${
                  modoVisualizacion === "clasico"
                    ? "bg-[#174238] text-white shadow-xs"
                    : "text-stone-600 hover:text-stone-900"
                }`}
              >
                📷 QR Clásico 2D
              </button>
            </div>

            {vigente ? (
              <>
                {modoVisualizacion === "3d" && urlVisita ? (
                  <VisorQr3D
                    urlVisita={urlVisita}
                    nombreDestino={titulo3dMostrado || destinoSeleccionado.nombre}
                    slugDestino={destinoSeleccionado.slug}
                    modeloGlbUrl={modeloGlb3d}
                    imagenAsignadaUrl={imagen3dMostrada}
                    colorPrimario={color3dMostrado}
                    configLuz={configLuzDestino}
                    onAlternarModoPlano={() => setModoVisualizacion("clasico")}
                  />
                ) : (
                  <>
                    <div className="relative w-full max-w-[360px] rounded-2xl bg-white p-2">
                      <canvas
                        ref={lienzoRef}
                        role="img"
                        aria-label={`Código QR para registrar visita en ${destinoSeleccionado.nombre}`}
                        className="block h-auto! max-w-full rounded-xl"
                      />
                      {configFondo.mostrarLogoCentral && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 size-14 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md ring-4 ring-white"
                        >
                          <Image
                            src="/marca/logo-navbar.webp"
                            alt=""
                            width={56}
                            height={56}
                            className="h-auto w-full object-contain"
                          />
                        </div>
                      )}
                      {sincronizando && (
                        <span className="absolute top-4 right-4 flex size-3">
                          <span className="size-3 rounded-full bg-teal-600 animate-ping" />
                        </span>
                      )}
                    </div>

                    <div className="mt-2 text-center">
                      <button
                        type="button"
                        onClick={() => setModoVisualizacion("3d")}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-900 hover:underline"
                      >
                        <span>🏛️ Ver en perspectiva 3D interactiva</span>
                        <span>→</span>
                      </button>
                    </div>
                  </>
                )}

                <div className="mt-3.5 w-full max-w-sm space-y-2 text-center">
                  <div className="flex items-center justify-center gap-2 rounded-xl bg-emerald-50/90 px-3 py-1.5 border border-emerald-200/80 text-emerald-950 text-xs font-semibold shadow-2xs">
                    <span className="flex size-2 relative">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full size-2 bg-emerald-600" />
                    </span>
                    <span>Código descartable · Se renueva al escanear</span>
                  </div>
                  <p className="text-xs text-stone-600 leading-snug">
                    Válido para un solo visitante. Al ser escaneado por una persona, el sistema genera automáticamente el siguiente código.
                  </p>
                </div>
              </>
            ) : (
              <div className="flex min-h-[300px] flex-col items-center justify-center p-8 space-y-3">
                {!error && (
                  <div
                    aria-hidden="true"
                    className="size-10 rounded-full border-4 border-[#174238] border-t-transparent motion-safe:animate-spin"
                  />
                )}
                <p
                  role="status"
                  className="text-sm font-semibold text-stone-600"
                >
                  {error || (pantalla ? "Renovando código…" : "Preparando el código…")}
                </p>
                {error && (
                  <button
                    type="button"
                    onClick={() => void sincronizar()}
                    className="mt-2 rounded-xl bg-teal-900 px-4 py-2 text-xs font-semibold text-white"
                  >
                    Reintentar conexión
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Botón flotante para cambiar fondo rápido */}
      <div className="fixed bottom-4 left-4 z-20">
        <button
          type="button"
          onClick={() => setPanelFondoAbierto(true)}
          className="inline-flex items-center gap-2 rounded-full border border-stone-200/80 bg-white/95 px-3.5 py-2 text-xs font-semibold text-stone-800 shadow-lg backdrop-blur-md transition-transform hover:bg-white active:scale-95"
          title="Personalizar fondo de pantalla QR"
        >
          <span aria-hidden="true" className="text-sm">🖼️</span>
          <span className="hidden sm:inline">Cambiar fondo QR</span>
          {tieneFondoVisual && (
            <span className="size-2 rounded-full bg-emerald-500" />
          )}
        </button>
      </div>

      {/* Panel / Modal de personalización de fondo */}
      {panelFondoAbierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-panel-fondo"
          className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 p-0 sm:p-4 backdrop-blur-xs"
        >
          {/* Fondo oscuro para cerrar al hacer clic afuera */}
          <div
            className="fixed inset-0"
            onClick={() => setPanelFondoAbierto(false)}
            aria-hidden="true"
          />

          {/* Panel lateral deslizante */}
          <div className="relative z-10 flex h-full sm:h-[92vh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-2xl border border-stone-200 bg-white shadow-2xl overflow-hidden animate-in slide-in-from-right duration-200">
            {/* Encabezado del panel */}
            <div className="flex items-center justify-between border-b border-stone-200 px-5 py-4 bg-stone-50/80">
              <div>
                <h2 id="titulo-panel-fondo" className="font-serif text-lg font-bold text-stone-900">
                  Personalizar fondo de pantalla
                </h2>
                <p className="text-xs text-stone-500">
                  Añade una imagen o fondo temático para compartir el QR.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPanelFondoAbierto(false)}
                className="rounded-full p-2 text-stone-400 hover:bg-stone-200 hover:text-stone-700"
                aria-label="Cerrar panel"
              >
                ✕
              </button>
            </div>

            {/* Contenido con scroll */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {/* 1. Subir imagen personalizada */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Subir imagen propia
                </label>
                <input
                  ref={selectorArchivoRef}
                  type="file"
                  accept="image/*"
                  onChange={manejarSubidaImagen}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => selectorArchivoRef.current?.click()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#174238]/40 bg-[#174238]/5 px-4 py-3 text-xs font-semibold text-[#174238] hover:border-[#174238] hover:bg-[#174238]/10 transition-colors"
                >
                  <span className="text-base" aria-hidden="true">📁</span>
                  <span>Seleccionar imagen desde tu dispositivo…</span>
                </button>
                {mensajeArchivo && (
                  <p className="text-xs text-stone-600 font-medium">{mensajeArchivo}</p>
                )}
                {configFondo.modo === "personalizado" && configFondo.imagenUrl && (
                  <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50/80 p-2 text-xs">
                    <span className="font-semibold text-emerald-800">✓ Imagen personalizada activa</span>
                    <button
                      type="button"
                      onClick={restablecerFondoPorDefecto}
                      className="text-stone-500 underline hover:text-stone-800"
                    >
                      Quitar
                    </button>
                  </div>
                )}
              </div>

              {/* 2. Galería de Fondos Oficiales de Destinos */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Fondos oficiales de Lambayeque
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {PRESETS_FONDO.map((preset) => {
                    const seleccionado =
                      configFondo.modo === "preset" &&
                      configFondo.imagenUrl === preset.url;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() =>
                          actualizarConfigFondo({
                            modo: "preset",
                            imagenUrl: preset.url,
                          })
                        }
                        className={`group relative flex flex-col overflow-hidden rounded-xl border text-left transition-all ${
                          seleccionado
                            ? "border-emerald-600 ring-2 ring-emerald-500 shadow-md"
                            : "border-stone-200 hover:border-stone-400"
                        }`}
                      >
                        <div className="relative h-20 w-full overflow-hidden bg-stone-100">
                          <Image
                            src={preset.url}
                            alt={preset.nombre}
                            fill
                            sizes="180px"
                            className="object-cover transition-transform group-hover:scale-105"
                          />
                          {seleccionado && (
                            <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white shadow-xs">
                              ✓
                            </span>
                          )}
                        </div>
                        <div className="p-2 bg-white">
                          <p className="truncate text-xs font-semibold text-stone-800">
                            {preset.nombre}
                          </p>
                          <p className="truncate text-[10px] text-stone-500">
                            {preset.subtitulo}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Degradados temáticos */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Degradados temáticos
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PRESETS_GRADIENTE.map((grad) => {
                    const seleccionado =
                      configFondo.modo === "gradiente" &&
                      configFondo.gradienteClase === grad.clase;
                    return (
                      <button
                        key={grad.id}
                        type="button"
                        onClick={() =>
                          actualizarConfigFondo({
                            modo: "gradiente",
                            gradienteClase: grad.clase,
                          })
                        }
                        className={`relative flex flex-col items-center justify-center rounded-xl p-2.5 text-center text-xs font-semibold text-white transition-all shadow-xs ${
                          grad.clase
                        } bg-gradient-to-br ${
                          seleccionado
                            ? "ring-2 ring-emerald-400 ring-offset-2 shadow-md"
                            : "opacity-85 hover:opacity-100"
                        }`}
                      >
                        <span className="text-[11px] leading-tight drop-shadow">{grad.nombre}</span>
                        {seleccionado && <span className="mt-1 text-[10px]">✓ Activo</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 4. Ajustes de imagen (si hay fondo activo) */}
              {configFondo.modo !== "defecto" && (
                <div className="space-y-4 rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-stone-700">
                    Ajustes de visibilidad y contraste
                  </h3>

                  {/* Slider de oscurecimiento */}
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs text-stone-600 font-medium">
                      <span>Oscurecimiento de capa</span>
                      <span className="font-semibold">{configFondo.oscuridadOverlay}%</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={85}
                      step={5}
                      value={configFondo.oscuridadOverlay}
                      onChange={(e) =>
                        actualizarConfigFondo({
                          oscuridadOverlay: Number(e.target.value),
                        })
                      }
                      className="w-full accent-[#174238]"
                    />
                  </div>

                  {/* Slider de desenfoque */}
                  {configFondo.modo !== "gradiente" && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-xs text-stone-600 font-medium">
                        <span>Desenfoque fotográfico</span>
                        <span className="font-semibold">{configFondo.desenfoqueFondo}px</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={16}
                        step={1}
                        value={configFondo.desenfoqueFondo}
                        onChange={(e) =>
                          actualizarConfigFondo({
                            desenfoqueFondo: Number(e.target.value),
                          })
                        }
                        className="w-full accent-[#174238]"
                      />
                    </div>
                  )}
                </div>
              )}

              {/* 5. Estilo de tarjeta QR */}
              <div className="space-y-2.5">
                <label className="block text-xs font-bold uppercase tracking-wider text-stone-600">
                  Estilo de la tarjeta QR
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: "blanca", label: "Blanca", desc: "Clásica" },
                    { id: "cristal", label: "Cristal", desc: "Translúcido" },
                    { id: "borde-dorado", label: "Dorada", desc: "Ceremonial" },
                  ].map((estilo) => (
                    <button
                      key={estilo.id}
                      type="button"
                      onClick={() =>
                        actualizarConfigFondo({
                          estiloTarjeta: estilo.id as ConfiguracionFondo["estiloTarjeta"],
                        })
                      }
                      className={`rounded-xl border p-2 text-center text-xs transition-colors ${
                        configFondo.estiloTarjeta === estilo.id
                          ? "border-emerald-600 bg-emerald-50 text-emerald-900 font-bold ring-1 ring-emerald-500"
                          : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                      }`}
                    >
                      <div>{estilo.label}</div>
                      <div className="text-[10px] text-stone-400 font-normal">{estilo.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* 6. Logo en el centro del QR */}
              <label className="flex items-center gap-2.5 cursor-pointer rounded-xl border border-stone-200 p-3 hover:bg-stone-50">
                <input
                  type="checkbox"
                  checked={configFondo.mostrarLogoCentral}
                  onChange={(e) =>
                    actualizarConfigFondo({
                      mostrarLogoCentral: e.target.checked,
                    })
                  }
                  className="size-4 rounded accent-[#174238]"
                />
                <div className="text-xs">
                  <span className="font-semibold text-stone-800">
                    Mostrar insignia Munay en el centro del QR
                  </span>
                  <p className="text-[11px] text-stone-500">
                    Usa corrección de errores nivel H manteniendo el escaneo 100% fluido.
                  </p>
                </div>
              </label>
            </div>

            {/* Pie del panel con botón de restablecer y aplicar */}
            <div className="border-t border-stone-200 p-4 bg-stone-50/80 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={restablecerFondoPorDefecto}
                className="text-xs font-semibold text-stone-500 hover:text-stone-800 underline"
              >
                Fondo original
              </button>
              <button
                type="button"
                onClick={() => setPanelFondoAbierto(false)}
                className="rounded-xl bg-[#174238] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#23574a] active:scale-95 transition-transform"
              >
                Guardar y listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
