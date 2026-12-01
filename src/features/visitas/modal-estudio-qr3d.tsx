"use client";

import { useEffect, useRef, useState } from "react";
import { Icono, type NombreIcono } from "@/features/ui/iconos";
import {
  FONDOS_GALERIA_MUNAY,
  IMAGEN_FONDO_VISITANTES_DEFECTO,
  OSCURIDAD_FONDO_DEFECTO,
  PRESETS_VISOR_3D,
  resolverFondoVisitantes3D,
  type FondoEscenario3D,
  type ModoFondoVisitantes3D,
  type PresetVisor3D,
  type ViewerConfig3D,
} from "./config-visor-3d";
import { VisorQr3D, type Qr3dViewerElement } from "./visor-qr-3d";
import type { ItemQr3D } from "./servicio-api-qr3d";

interface PropsModalEstudioQr3D {
  abierto: boolean;
  onCerrar: () => void;
  slug: string;
  nombreDestino: string;
  urlVisita: string;
  qrId3d?: string | null;
  modeloGlbUrl?: string | null;
  imagenAsignadaUrl?: string | null;
  colorPrimario?: string;
  viewerConfig: ViewerConfig3D;
  fondo3dModo?: ModoFondoVisitantes3D;
  fondo3dUrl?: string;
  fondo3dOscuridad?: number;
  onChangeFondo3d?: (parcial: {
    fondo3dModo?: ModoFondoVisitantes3D;
    fondo3dUrl?: string;
    fondo3dOscuridad?: number;
  }) => void;
  onChangeViewerConfig: (nueva: ViewerConfig3D) => void;
  onGuardado?: (
    nueva: ViewerConfig3D,
    item: ItemQr3D | null,
    mensaje: string,
  ) => void;
}

const ESTILOS_RAPIDOS: Array<{
  id: Exclude<PresetVisor3D, "custom" | "auto">;
  label: string;
  icono: NombreIcono;
}> = [
  { id: "warm_sand", label: "Arena cálida", icono: "mountain" },
  { id: "transparent", label: "Transparente", icono: "layers" },
  { id: "archaeological", label: "Arqueológico", icono: "compass" },
  { id: "museum_night", label: "Museo oscuro", icono: "landmark" },
  { id: "studio", label: "Estudio claro", icono: "camera" },
  { id: "outdoor", label: "Exterior día", icono: "sun" },
];

const FONDOS_SWATCHES: Array<{
  id: Exclude<FondoEscenario3D, "custom" | "auto">;
  titulo: string;
  estiloFondo: string;
}> = [
  {
    id: "warm_dark",
    titulo: "Carbón cálido",
    estiloFondo: "linear-gradient(135deg, #26201b, #12100e)",
  },
  {
    id: "slate",
    titulo: "Azul pizarra",
    estiloFondo: "linear-gradient(135deg, #1e293b, #0f172a)",
  },
  {
    id: "night",
    titulo: "Museo noche",
    estiloFondo: "linear-gradient(135deg, #161822, #07080d)",
  },
  {
    id: "warm_sand",
    titulo: "Arena cálida",
    estiloFondo: "linear-gradient(135deg, #f5efe4, #dfd4c1)",
  },
  {
    id: "light_studio",
    titulo: "Estudio claro",
    estiloFondo: "linear-gradient(135deg, #f8fafc, #cbd5e1)",
  },
  {
    id: "outdoor",
    titulo: "Cielo día",
    estiloFondo: "linear-gradient(135deg, #bae6fd, #e0f2fe)",
  },
  {
    id: "transparent",
    titulo: "Fondo transparente",
    estiloFondo:
      "repeating-conic-gradient(#cbd5e1 0% 25%, #ffffff 0% 50%) 50% / 10px 10px",
  },
];

export function ModalEstudioQr3D({
  abierto,
  onCerrar,
  slug,
  nombreDestino,
  urlVisita,
  qrId3d,
  modeloGlbUrl,
  imagenAsignadaUrl,
  colorPrimario = "#14312b",
  viewerConfig,
  fondo3dModo = "defecto",
  fondo3dUrl = IMAGEN_FONDO_VISITANTES_DEFECTO,
  fondo3dOscuridad = OSCURIDAD_FONDO_DEFECTO,
  onChangeFondo3d,
  onChangeViewerConfig,
  onGuardado,
}: PropsModalEstudioQr3D) {
  const viewerRef = useRef<Qr3dViewerElement | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [estadoGuardado, setEstadoGuardado] = useState<{
    tipo: "ok" | "error";
    texto: string;
  } | null>(null);
  const [agrandado, setAgrandado] = useState(false);

  const fondoResuelto = resolverFondoVisitantes3D({
    modo: fondo3dModo,
    urlPersonalizada: fondo3dUrl,
    oscuridad: fondo3dOscuridad,
    imagenDestinoUrl: imagenAsignadaUrl,
  });

  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCerrar();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  const isManual = viewerConfig.mode === "manual";

  function actualizarManual(parcial: Partial<ViewerConfig3D>) {
    const siguiente: ViewerConfig3D = {
      ...viewerConfig,
      ...parcial,
      mode: "manual",
      preset: parcial.preset || "custom",
    };
    setEstadoGuardado(null);
    onChangeViewerConfig(siguiente);
  }

  function aplicarPreset(presetKey: Exclude<PresetVisor3D, "custom" | "auto">) {
    const base = PRESETS_VISOR_3D[presetKey];
    const siguiente: ViewerConfig3D = {
      ...base,
      mode: "manual",
      preset: presetKey,
      sunMode: viewerConfig.sunMode === "model" ? "model" : "scene",
      autoRotate: viewerConfig.autoRotate,
      cameraMode: viewerConfig.cameraMode,
      showTotem: viewerConfig.showTotem,
      cameraPose: viewerConfig.cameraPose,
    };
    if (presetKey === "transparent") {
      onChangeFondo3d?.({ fondo3dModo: "defecto" });
    } else {
      onChangeFondo3d?.({ fondo3dModo: "solido" });
    }
    setEstadoGuardado(null);
    onChangeViewerConfig(siguiente);
  }

  function cambiarAModoAuto() {
    const siguiente: ViewerConfig3D = {
      ...PRESETS_VISOR_3D.auto,
      sunMode: viewerConfig.sunMode === "model" ? "model" : "scene",
      autoRotate: viewerConfig.autoRotate,
      cameraMode: viewerConfig.cameraMode,
      cameraPose: null,
    };
    onChangeFondo3d?.({
      fondo3dModo: "defecto",
      fondo3dUrl: IMAGEN_FONDO_VISITANTES_DEFECTO,
      fondo3dOscuridad: OSCURIDAD_FONDO_DEFECTO,
    });
    setEstadoGuardado(null);
    onChangeViewerConfig(siguiente);
    if (viewerRef.current && typeof viewerRef.current.setViewerConfig === "function") {
      viewerRef.current.setViewerConfig(siguiente, {
        applyCamera: true,
        fromStudio: true,
      });
    }
  }

  function fijarVistaActual() {
    const viewer = viewerRef.current;
    if (!viewer || typeof viewer.getCameraPose !== "function") return;
    const pose = viewer.getCameraPose();
    if (pose) {
      actualizarManual({ cameraPose: pose });
    }
  }

  function restablecerVistaAuto() {
    const siguiente: ViewerConfig3D = { ...viewerConfig, cameraPose: null };
    onChangeViewerConfig(siguiente);
    const viewer = viewerRef.current;
    if (viewer && typeof viewer.resetCameraPose === "function") {
      viewer.resetCameraPose();
    }
  }

  async function guardarEstiloVisual() {
    setGuardando(true);
    setEstadoGuardado(null);
    try {
      const res = await fetch("/api/administracion/qr3d", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accion: "guardar_estilo",
          slug,
          qrId: qrId3d || undefined,
          fondo3dModo,
          fondo3dUrl,
          fondo3dOscuridad,
          viewerConfig,
        }),
      });
      const datos = (await res.json()) as {
        exito?: boolean;
        error?: string;
        item?: ItemQr3D | null;
        viewerConfig?: ViewerConfig3D;
        mensaje?: string;
      };
      if (!res.ok || !datos.exito) {
        throw new Error(datos.error || "No se pudo guardar el estilo visual.");
      }

      const cfgFinal = datos.viewerConfig || viewerConfig;
      const msg = datos.mensaje || "Estilo guardado para el visor y pantallas.";
      setEstadoGuardado({ tipo: "ok", texto: msg });
      try {
        localStorage.setItem(
          `munay_viewer_cfg_3d_${slug}`,
          JSON.stringify(cfgFinal),
        );
      } catch {
        // ignore
      }
      onGuardado?.(cfgFinal, datos.item || null, msg);
    } catch (err) {
      setEstadoGuardado({
        tipo: "error",
        texto: err instanceof Error ? err.message : "Error al guardar el estilo.",
      });
    } finally {
      setGuardando(false);
    }
  }

  async function alternarAnimacionQrEnEstudio() {
    const viewer = viewerRef.current;
    if (!viewer) return;
    if (viewer.isAerialMode && typeof viewer.exitAerialScanMode === "function") {
      viewer.exitAerialScanMode({ style: viewerConfig.qrRevealStyle });
    } else if (typeof viewer.enterAerialScanMode === "function") {
      await viewer.enterAerialScanMode({ style: viewerConfig.qrRevealStyle });
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Estudio Visual 3D de ${nombreDestino}`}
      className="fixed inset-0 z-[75] flex items-center justify-center bg-[#070b0a]/90 p-2 sm:p-5"
      onClick={onCerrar}
    >
      <div
        className={`flex w-full flex-col gap-4 overflow-y-auto rounded-3xl border border-slate-700/80 bg-[#111827] p-4 sm:p-6 text-slate-100 shadow-2xl ${
          agrandado ? "max-w-[96vw] max-h-[95dvh]" : "max-w-[1180px] max-h-[93dvh]"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera del Modal */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex size-9 items-center justify-center rounded-xl bg-teal-900/70 text-emerald-300 border border-emerald-500/30">
              <Icono nombre="sliders" tamano={17} />
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-base sm:text-lg font-bold text-white">
                Visor 3D y Estudio Visual — {nombreDestino}
              </h2>
              <p className="text-xs text-slate-400">
                Ajusta iluminación, ángulo solar, colores, aristas, fondo y animación QR en tiempo real.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAgrandado((v) => !v)}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              <Icono nombre={agrandado ? "minimize" : "maximize"} tamano={14} />
              <span>{agrandado ? "Tamaño estándar" : "Agrandar modelo"}</span>
            </button>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar estudio visual"
              className="inline-flex size-9 items-center justify-center rounded-xl border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white cursor-pointer"
            >
              <Icono nombre="x" tamano={18} />
            </button>
          </div>
        </div>

        {/* Grid principal: Modelo a la izquierda, Estudio Visual al lado */}
        <div
          className={`grid gap-5 items-start ${
            agrandado ? "grid-cols-1" : "lg:grid-cols-[1.45fr_370px]"
          }`}
        >
          {/* Columna izquierda: Visor 3D en vivo */}
          <div className="flex flex-col gap-3 min-w-0">
            <VisorQr3D
              urlVisita={urlVisita}
              nombreDestino={nombreDestino}
              slugDestino={slug}
              qrId3d={qrId3d}
              modeloGlbUrl={modeloGlbUrl}
              imagenAsignadaUrl={imagenAsignadaUrl}
              colorPrimario={colorPrimario}
              viewerConfig={viewerConfig}
              fondoImagenUrl={
                fondoResuelto.usarImagen ? fondoResuelto.imagenUrl : null
              }
              fondoOscuridad={fondoResuelto.oscuridad}
              permitirAgrandar={false}
              ocultarPie={true}
              alturaClase={
                agrandado
                  ? "h-[60dvh] sm:h-[68dvh]"
                  : "h-[340px] sm:h-[470px] lg:h-[520px]"
              }
              onViewerInstancia={(el) => {
                viewerRef.current = el;
              }}
              onConfigToolbarChange={(parcial) => {
                onChangeViewerConfig({ ...viewerConfig, ...parcial });
              }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-800 bg-slate-900/90 px-4 py-2.5 text-xs">
              <span className="inline-flex items-center gap-2 text-slate-300">
                <span
                  className={`size-2 rounded-full ${
                    qrId3d ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                <span>
                  {qrId3d
                    ? `Sincronizado con API 3D-QR (${qrId3d})`
                    : "Vista local Three.js"}
                </span>
              </span>

              {qrId3d && (
                <button
                  type="button"
                  onClick={() => void alternarAnimacionQrEnEstudio()}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/70 px-3 font-semibold text-emerald-200 hover:bg-emerald-900/80 cursor-pointer"
                >
                  <Icono nombre="scan" tamano={14} />
                  <span>Probar animación QR 90°</span>
                </button>
              )}
            </div>
          </div>

          {/* Columna derecha: Panel Estético (Automático / Manual) */}
          <aside className="flex flex-col gap-3 rounded-2xl border border-slate-800 bg-[#0f172a] p-4 lg:max-h-[600px] lg:overflow-y-auto">
            {/* Pestañas Automático / Manual */}
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-800 p-1">
              <button
                type="button"
                onClick={cambiarAModoAuto}
                className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  !isManual
                    ? "bg-[#174238] text-white shadow-xs"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Icono nombre="sparkles" tamano={14} />
                <span>Automático</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  actualizarManual({
                    preset:
                      viewerConfig.preset === "auto"
                        ? "archaeological"
                        : viewerConfig.preset,
                  })
                }
                className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  isManual
                    ? "bg-[#174238] text-white shadow-xs"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <Icono nombre="sliders" tamano={14} />
                <span>Manual</span>
              </button>
            </div>

            {!isManual ? (
              <div className="space-y-3 rounded-xl border border-emerald-500/25 bg-emerald-950/25 p-3.5 text-xs leading-relaxed text-slate-300">
                <p className="font-bold text-emerald-200">
                  Calibración Inteligente Activa
                </p>
                <p>El visor ajusta tu modelo automáticamente:</p>
                <ul className="list-disc space-y-1 pl-4 text-emerald-100/80">
                  <li>
                    Sol lateral cálido (-108°) para resaltar relieves y sombras
                    naturales.
                  </li>
                  <li>
                    Corrección automática de colores lavados en modelos glTF/GLB.
                  </li>
                  <li>
                    Aristas inteligentes: marca la arquitectura y evita rayar
                    terrenos orgánicos.
                  </li>
                </ul>
                <button
                  type="button"
                  onClick={() =>
                    actualizarManual({ preset: "archaeological" })
                  }
                  className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-3 text-xs font-semibold text-white hover:bg-slate-700 cursor-pointer"
                >
                  <Icono nombre="sliders" tamano={14} />
                  <span>Ajustar luz, color y ángulo manualmente</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {/* Estilos Rápidos */}
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Estilos Rápidos (1 clic)
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {ESTILOS_RAPIDOS.map((chip) => (
                    <button
                      key={chip.id}
                      type="button"
                      onClick={() => aplicarPreset(chip.id)}
                      className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-all cursor-pointer ${
                        viewerConfig.preset === chip.id
                          ? "border-emerald-400 bg-emerald-950/70 text-emerald-100"
                          : "border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-500"
                      }`}
                    >
                      <Icono nombre={chip.icono} tamano={13} />
                      <span className="truncate">{chip.label}</span>
                    </button>
                  ))}
                </div>

                {/* Iluminación y Sol */}
                <p className="pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Iluminación y Sol
                </p>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <Icono nombre="sun" tamano={13} />
                      <span>Azimut solar</span>
                    </span>
                    <span className="font-mono text-emerald-300">
                      {Math.round(viewerConfig.sunAzimuth)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={viewerConfig.sunAzimuth}
                    onChange={(e) =>
                      actualizarManual({ sunAzimuth: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <Icono nombre="ruler" tamano={13} />
                      <span>Altura del sol</span>
                    </span>
                    <span className="font-mono text-emerald-300">
                      {Math.round(viewerConfig.sunElevation)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={85}
                    step={1}
                    value={viewerConfig.sunElevation}
                    onChange={(e) =>
                      actualizarManual({ sunElevation: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <Icono nombre="lightbulb" tamano={13} />
                      <span>Fuerza del sol</span>
                    </span>
                    <span className="font-mono text-emerald-300">
                      {viewerConfig.sunIntensity.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.8}
                    step={0.05}
                    value={viewerConfig.sunIntensity}
                    onChange={(e) =>
                      actualizarManual({ sunIntensity: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <Icono nombre="sun-dim" tamano={13} />
                      <span>Exposición / Brillo</span>
                    </span>
                    <span className="font-mono text-emerald-300">
                      {viewerConfig.exposure.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.45}
                    max={1.7}
                    step={0.02}
                    value={viewerConfig.exposure}
                    onChange={(e) =>
                      actualizarManual({ exposure: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <Icono nombre="cloud-sun" tamano={13} />
                      <span>Luz ambiental (sombras)</span>
                    </span>
                    <span className="font-mono text-emerald-300">
                      {viewerConfig.ambientIntensity.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.85}
                    step={0.02}
                    value={viewerConfig.ambientIntensity}
                    onChange={(e) =>
                      actualizarManual({
                        ambientIntensity: Number(e.target.value),
                      })
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs text-slate-300">
                    Comportamiento del sol al girar
                  </label>
                  <select
                    value={viewerConfig.sunMode}
                    onChange={(e) =>
                      actualizarManual({
                        sunMode: e.target.value === "model" ? "model" : "scene",
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-100"
                  >
                    <option value="scene">
                      Dinámico — Se mueve todo al girar
                    </option>
                    <option value="model">
                      Fijo al modelo — Sombra del modelo inmóvil
                    </option>
                  </select>
                </div>

                {/* Color y Nitidez */}
                <p className="pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Color y Nitidez
                </p>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 text-slate-200">
                      <Icono nombre="palette" tamano={13} />
                      <span>Intensidad de color</span>
                    </span>
                    <span className="font-mono text-emerald-300">
                      {viewerConfig.colorBoost.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.65}
                    max={1.55}
                    step={0.02}
                    value={viewerConfig.colorBoost}
                    onChange={(e) =>
                      actualizarManual({ colorBoost: Number(e.target.value) })
                    }
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block text-xs text-slate-300">
                    Corregir tonos lavados (sRGB)
                  </label>
                  <select
                    value={viewerConfig.fixSrgb}
                    onChange={(e) =>
                      actualizarManual({
                        fixSrgb: e.target.value as "auto" | "on" | "off",
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-100"
                  >
                    <option value="auto">Automático (detectar modelo)</option>
                    <option value="on">Sí — Realzar colores pálidos</option>
                    <option value="off">No — Colores originales</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-xs text-slate-300">
                    Aristas / Bordes 3D
                  </label>
                  <select
                    value={viewerConfig.edgeMode}
                    onChange={(e) =>
                      actualizarManual({
                        edgeMode: e.target.value as "smart" | "all" | "off",
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-100"
                  >
                    <option value="smart">Inteligente (solo arquitectura)</option>
                    <option value="all">Todas (modo técnico)</option>
                    <option value="off">Desactivadas (superficie limpia)</option>
                  </select>
                </div>

                {/* Fondo del Escenario e Imagen de Visitantes */}
                <p className="pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Fondo del Escenario e Imagen Munay
                </p>
                {onChangeFondo3d && (
                  <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-2.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>Imagen de fondo (Visitantes 3D)</span>
                      <select
                        value={fondoResuelto.modo}
                        onChange={(e) => {
                          const nextModo = e.target.value as ModoFondoVisitantes3D;
                          onChangeFondo3d({
                            fondo3dModo: nextModo,
                            ...(nextModo === "defecto"
                              ? { fondo3dUrl: IMAGEN_FONDO_VISITANTES_DEFECTO }
                              : {}),
                          });
                        }}
                        className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-100"
                      >
                        <option value="defecto">Escenario Munay (Por defecto)</option>
                        <option value="destino">Foto del atractivo</option>
                        <option value="personalizado">URL personalizada</option>
                        <option value="solido">Solo color sólido</option>
                      </select>
                    </div>
                    {fondoResuelto.modo !== "solido" && (
                      <>
                        <div className="flex flex-wrap gap-1">
                          {FONDOS_GALERIA_MUNAY.map((item) => (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() =>
                                onChangeFondo3d({
                                  fondo3dModo:
                                    item.url === IMAGEN_FONDO_VISITANTES_DEFECTO
                                      ? "defecto"
                                      : "personalizado",
                                  fondo3dUrl: item.url,
                                })
                              }
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
                                fondoResuelto.imagenUrl === item.url
                                  ? "border-emerald-400 bg-emerald-950 text-emerald-200"
                                  : "border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700"
                              }`}
                            >
                              {item.titulo}
                            </button>
                          ))}
                        </div>
                        <input
                          type="text"
                          value={fondo3dUrl}
                          onChange={(e) =>
                            onChangeFondo3d({
                              fondo3dModo: "personalizado",
                              fondo3dUrl: e.target.value,
                            })
                          }
                          placeholder="/fondos/escenario-visitantes-3d.jpg o https://..."
                          className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-mono text-slate-100"
                        />
                        <div className="flex items-center gap-2 text-[10px] text-slate-300">
                          <span className="shrink-0">Contraste</span>
                          <input
                            type="range"
                            min={0}
                            max={80}
                            step={2}
                            value={fondoResuelto.oscuridad}
                            onChange={(e) =>
                              onChangeFondo3d({
                                fondo3dOscuridad: Number(e.target.value),
                              })
                            }
                            className="w-full accent-emerald-500 cursor-pointer"
                          />
                          <span className="font-mono text-emerald-300 w-7 text-right">
                            {fondoResuelto.oscuridad}%
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  {FONDOS_SWATCHES.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      title={sw.titulo}
                      onClick={() => {
                        if (sw.id === "transparent") {
                          onChangeFondo3d?.({ fondo3dModo: "defecto" });
                        } else {
                          onChangeFondo3d?.({ fondo3dModo: "solido" });
                        }
                        actualizarManual({ backgroundPreset: sw.id });
                      }}
                      className={`size-7 rounded-lg border transition-transform cursor-pointer ${
                        viewerConfig.backgroundPreset === sw.id
                          ? "border-emerald-400 ring-2 ring-emerald-400/40 scale-105"
                          : "border-slate-600 hover:scale-105"
                      }`}
                      style={{ background: sw.estiloFondo }}
                    />
                  ))}
                  <input
                    type="color"
                    title="Color de fondo personalizado"
                    value={viewerConfig.backgroundColor || "#1a1612"}
                    onChange={(e) => {
                      onChangeFondo3d?.({ fondo3dModo: "solido" });
                      actualizarManual({
                        backgroundPreset: "custom",
                        backgroundColor: e.target.value,
                      });
                    }}
                    className="h-7 w-8 cursor-pointer rounded-md border border-slate-600 bg-transparent"
                  />
                </div>

                {/* Interfaz y Animación QR */}
                <p className="pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Interfaz y Animación QR
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-300">
                      Tema UI
                    </label>
                    <select
                      value={viewerConfig.uiTheme}
                      onChange={(e) =>
                        actualizarManual({
                          uiTheme: e.target.value as
                            | "auto"
                            | "light"
                            | "dark"
                            | "custom",
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="auto">Automático</option>
                      <option value="light">Claro</option>
                      <option value="dark">Oscuro</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] text-slate-300">
                      Animación QR 90°
                    </label>
                    <select
                      value={viewerConfig.qrRevealStyle}
                      onChange={(e) =>
                        actualizarManual({
                          qrRevealStyle:
                            e.target.value === "fade" ? "fade" : "blocks",
                        })
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2 py-1.5 text-xs text-slate-100"
                    >
                      <option value="blocks">Bloques 3D</option>
                      <option value="fade">Suave (Fade)</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <Icono nombre="palette" tamano={13} />
                    <span>Color de acento propio</span>
                  </span>
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(viewerConfig.accentColor)}
                      onChange={(e) =>
                        actualizarManual({
                          accentColor: e.target.checked ? "#0f3d2e" : null,
                        })
                      }
                      className="accent-emerald-500"
                    />
                    <input
                      type="color"
                      value={viewerConfig.accentColor || "#0f3d2e"}
                      onChange={(e) =>
                        actualizarManual({ accentColor: e.target.value })
                      }
                      className="h-6 w-7 cursor-pointer rounded border border-slate-600 bg-transparent"
                    />
                  </span>
                </label>

                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <Icono nombre="wrench" tamano={13} />
                    <span>Mostrar barra de herramientas</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={viewerConfig.showToolbar}
                    onChange={(e) =>
                      actualizarManual({ showToolbar: e.target.checked })
                    }
                    className="accent-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <Icono nombre="message-square" tamano={13} />
                    <span>Mostrar hint inferior</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={viewerConfig.showHint}
                    onChange={(e) =>
                      actualizarManual({ showHint: e.target.checked })
                    }
                    className="accent-emerald-500"
                  />
                </label>

                {/* Escena y Encuadre */}
                <p className="pt-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Escena y Encuadre
                </p>

                <div className="space-y-1">
                  <label className="inline-flex items-center gap-1.5 text-xs text-slate-300">
                    <Icono nombre="video" tamano={13} />
                    <span>Estilo de Cámara</span>
                  </label>
                  <select
                    value={viewerConfig.cameraMode}
                    onChange={(e) =>
                      actualizarManual({
                        cameraMode:
                          e.target.value === "direct" ? "direct" : "smooth",
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-xs text-slate-100"
                  >
                    <option value="smooth">
                      Cinematográfica (suave con inercia)
                    </option>
                    <option value="direct">Directa 1:1 (sin inercia)</option>
                  </select>
                </div>

                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <Icono nombre="refresh" tamano={13} />
                    <span>Auto-giro al abrir</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={viewerConfig.autoRotate}
                    onChange={(e) =>
                      actualizarManual({ autoRotate: e.target.checked })
                    }
                    className="accent-emerald-500"
                  />
                </label>

                <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
                  <span className="inline-flex items-center gap-1.5">
                    <Icono nombre="qr-code" tamano={13} />
                    <span>Mostrar Tótem QR 3D</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={viewerConfig.showTotem}
                    onChange={(e) =>
                      actualizarManual({ showTotem: e.target.checked })
                    }
                    className="accent-emerald-500"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={fijarVistaActual}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 cursor-pointer"
                  >
                    <Icono nombre="camera" tamano={13} />
                    <span>Fijar vista</span>
                  </button>
                  <button
                    type="button"
                    onClick={restablecerVistaAuto}
                    className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 cursor-pointer"
                  >
                    <Icono nombre="rotate-ccw" tamano={13} />
                    <span>Vista auto</span>
                  </button>
                </div>
                <p className="text-[11px] text-slate-400">
                  {viewerConfig.cameraPose
                    ? "Encuadre: vista personalizada fijada"
                    : "Encuadre: automático"}
                </p>
              </div>
            )}

            {/* Botones de guardar y restablecer */}
            <div className="mt-2 space-y-2 border-t border-slate-800 pt-3">
              <button
                type="button"
                disabled={guardando}
                onClick={() => void guardarEstiloVisual()}
                className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#174238] px-4 text-xs font-bold text-white hover:bg-[#23574a] disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <Icono nombre="save" tamano={14} />
                <span>
                  {guardando ? "Guardando estilo…" : "Guardar Estilo Visual"}
                </span>
              </button>
              <button
                type="button"
                onClick={cambiarAModoAuto}
                className="inline-flex min-h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                <Icono nombre="rotate-ccw" tamano={13} />
                <span>Restablecer estilo recomendado</span>
              </button>

              {estadoGuardado && (
                <p
                  role={estadoGuardado.tipo === "error" ? "alert" : "status"}
                  className={`flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold ${
                    estadoGuardado.tipo === "ok"
                      ? "bg-emerald-950/80 text-emerald-300 border border-emerald-500/30"
                      : "bg-rose-950/80 text-rose-300 border border-rose-500/30"
                  }`}
                >
                  <Icono
                    nombre={
                      estadoGuardado.tipo === "ok"
                        ? "check-circle"
                        : "alert-triangle"
                    }
                    tamano={14}
                  />
                  <span>{estadoGuardado.texto}</span>
                </p>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
