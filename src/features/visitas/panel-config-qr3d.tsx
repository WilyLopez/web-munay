"use client";

import { useState, useTransition } from "react";
import { createClient } from "@supabase/supabase-js";
import { obtenerConfiguracionSupabase } from "@/features/autenticacion/supabase/configuracion";
import { prepararSubidaDestino } from "@/features/administracion/ficha-operativa";
import type { ItemQr3D } from "./servicio-api-qr3d";

export type PropositoQr =
  | "validacion_visita"
  | "resena_verificada"
  | "ficha_destino"
  | "personalizado";

export type PresetIluminacion =
  | "auto"
  | "archaeological"
  | "museum_night"
  | "studio"
  | "outdoor"
  | "manual";

export interface ConfiguracionLuz3D {
  luzPreset?: PresetIluminacion;
  sunAzimuth?: number;
  sunElevation?: number;
  sunIntensity?: number;
  ambientIntensity?: number;
  exposure?: number;
}

export const PRESETS_ILUMINACION_3D: Record<
  Exclude<PresetIluminacion, "manual">,
  Required<Omit<ConfiguracionLuz3D, "luzPreset">>
> = {
  auto: {
    sunAzimuth: -108,
    sunElevation: 40,
    sunIntensity: 1.55,
    ambientIntensity: 0.18,
    exposure: 0.96,
  },
  archaeological: {
    sunAzimuth: -108,
    sunElevation: 38,
    sunIntensity: 1.65,
    ambientIntensity: 0.14,
    exposure: 0.92,
  },
  museum_night: {
    sunAzimuth: -52,
    sunElevation: 48,
    sunIntensity: 1.75,
    ambientIntensity: 0.12,
    exposure: 1.0,
  },
  studio: {
    sunAzimuth: -45,
    sunElevation: 52,
    sunIntensity: 1.35,
    ambientIntensity: 0.42,
    exposure: 1.02,
  },
  outdoor: {
    sunAzimuth: -120,
    sunElevation: 55,
    sunIntensity: 1.55,
    ambientIntensity: 0.34,
    exposure: 0.98,
  },
};

export interface ConfiguracionQr3DLocal extends ConfiguracionLuz3D {
  tituloQr3d: string;
  propositoQr3d: PropositoQr;
  enlaceQr3d: string;
  imagen3dUrl: string;
  modelo3dUrl: string;
  color3d: string;
  estrategia3d: "one_time" | "timed" | "static";
}

interface PropsPanelConfigQr3D {
  slug: string;
  destinoId: string;
  nombrePorDefecto: string;
  imagenPorDefecto?: string | null;
  config: ConfiguracionQr3DLocal;
  onChangeConfig: (nueva: ConfiguracionQr3DLocal) => void;
  onSincronizado?: (item: ItemQr3D | null, mensaje: string) => void;
}

export function construirEnlaceSegunProposito(
  proposito: PropositoQr,
  slug: string,
  enlacePersonalizado: string,
  origin: string,
): string {
  const base = origin || "http://localhost:3000";
  switch (proposito) {
    case "validacion_visita":
      return `${base}/verificar-visita?destino=${encodeURIComponent(slug)}`;
    case "resena_verificada":
      return `${base}/verificar-visita?destino=${encodeURIComponent(slug)}&redirigir=resena`;
    case "ficha_destino":
      return `${base}/destinos/${encodeURIComponent(slug)}`;
    case "personalizado":
      return enlacePersonalizado || `${base}/verificar-visita?destino=${encodeURIComponent(slug)}`;
  }
}

export function PanelConfigQr3D({
  slug,
  destinoId,
  nombrePorDefecto,
  imagenPorDefecto,
  config,
  onChangeConfig,
  onSincronizado,
}: PropsPanelConfigQr3D) {
  const [abierto, setAbierto] = useState(true);
  const [mostrarAvanzadoLuz, setMostrarAvanzadoLuz] = useState(false);
  const [subiendoArchivo, setSubiendoArchivo] = useState(false);
  const [archivoPendiente, setArchivoPendiente] = useState<File | null>(null);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [guardando, startTransition] = useTransition();

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const enlaceCalculado = construirEnlaceSegunProposito(
    config.propositoQr3d,
    slug,
    config.enlaceQr3d,
    origin,
  );

  function actualizar(parcial: Partial<ConfiguracionQr3DLocal>) {
    const siguiente = { ...config, ...parcial };
    onChangeConfig(siguiente);
    try {
      localStorage.setItem(`munay_config_qr3d_${slug}`, JSON.stringify(siguiente));
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  function aplicarPresetLuz(preset: PresetIluminacion) {
    if (preset === "manual") {
      actualizar({ luzPreset: "manual" });
      setMostrarAvanzadoLuz(true);
      return;
    }
    const valores = PRESETS_ILUMINACION_3D[preset];
    actualizar({
      luzPreset: preset,
      ...valores,
    });
  }

  async function manejarSubidaArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    const esGlb = archivo.name.toLowerCase().endsWith(".glb");
    const esImagen = ["image/jpeg", "image/png", "image/webp"].includes(archivo.type);

    if (!esGlb && !esImagen) {
      setError("Formato no válido. Sube un archivo 3D (.glb) o una imagen (JPG, PNG, WebP).");
      return;
    }

    if (archivo.size > 25 * 1024 * 1024) {
      setError("El archivo supera los 25 MB permitidos.");
      return;
    }

    setError("");
    setMensaje("");
    setArchivoPendiente(archivo);
    setSubiendoArchivo(true);

    try {
      const mime = esGlb ? "model/gltf-binary" : archivo.type;
      let urlFinal = "";

      // 1. Intentar subida a Supabase Storage con URL prefirmada
      if (destinoId) {
        const prep = await prepararSubidaDestino(destinoId, mime);
        if (!prep.error && prep.token && prep.url && prep.archivo) {
          try {
            const { url, clave } = obtenerConfiguracionSupabase();
            const supabase = createClient(url, clave, {
              auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false,
              },
            });
            const { error: errorStorage } = await supabase.storage
              .from("destinos")
              .uploadToSignedUrl(prep.archivo, prep.token, archivo, {
                contentType: mime,
                cacheControl: "86400",
              });
            if (!errorStorage) {
              urlFinal = prep.url;
            }
          } catch {
            // Continuar con fallback en el servidor Next.js
          }
        }
      }

      // 2. Almacenamiento local directo en servidor
      if (!urlFinal) {
        const formSubida = new FormData();
        formSubida.append("accion", "subir_archivo");
        formSubida.append("slug", slug);
        formSubida.append("archivo", archivo);

        const resSubida = await fetch("/api/administracion/qr3d", {
          method: "POST",
          body: formSubida,
        });
        const datosSubida = (await resSubida.json()) as {
          exito?: boolean;
          url?: string;
          error?: string;
        };
        if (!resSubida.ok || !datosSubida.url) {
          throw new Error(
            datosSubida.error || "No se pudo transferir el archivo al almacenamiento."
          );
        }
        urlFinal = datosSubida.url;
      }

      if (esGlb) {
        actualizar({ modelo3dUrl: urlFinal });
        setMensaje("Modelo 3D (.glb) cargado y asignado. Haz clic en Guardar ajustes para sincronizarlo.");
      } else {
        actualizar({ imagen3dUrl: urlFinal });
        setMensaje("Imagen asignada cargada correctamente. Haz clic en Guardar ajustes para sincronizarla.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar archivo.");
    } finally {
      setSubiendoArchivo(false);
    }
  }

  function guardarYSincronizar() {
    setError("");
    setMensaje("");
    startTransition(async () => {
      try {
        const form = new FormData();
        form.append("accion", "sincronizar");
        form.append("slug", slug);
        form.append("nombre", config.tituloQr3d || nombrePorDefecto);
        form.append("urlDestino", enlaceCalculado);
        form.append("propositoQr3d", config.propositoQr3d);
        form.append("rotation_strategy", config.estrategia3d);
        form.append("color_primary", config.color3d || "#14312b");
        form.append("color_secondary", "#fdfcf7");
        form.append("luzPreset", config.luzPreset || "auto");
        form.append("sunAzimuth", String(config.sunAzimuth ?? -108));
        form.append("sunElevation", String(config.sunElevation ?? 40));
        form.append("sunIntensity", String(config.sunIntensity ?? 1.55));
        form.append("ambientIntensity", String(config.ambientIntensity ?? 0.18));
        form.append("exposure", String(config.exposure ?? 0.96));

        if (config.imagen3dUrl && !config.imagen3dUrl.startsWith("blob:")) {
          form.append("imagen3dUrl", config.imagen3dUrl);
        }
        if (config.modelo3dUrl && !config.modelo3dUrl.startsWith("blob:")) {
          form.append("modelo3dUrl", config.modelo3dUrl);
        }
        if (archivoPendiente) {
          form.append("archivo", archivoPendiente);
        }

        const res = await fetch("/api/administracion/qr3d", {
          method: "POST",
          body: form,
        });
        const datos = await res.json();
        if (!res.ok) {
          throw new Error(datos.error || "No se pudo guardar la configuración.");
        }

        try {
          localStorage.setItem(`munay_config_qr3d_${slug}`, JSON.stringify(config));
        } catch {
          // ignore
        }

        const msg = datos.mensaje || "Configuración guardada y sincronizada correctamente.";
        setMensaje(msg);
        if (onSincronizado) {
          onSincronizado(datos.item || null, msg);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Error al sincronizar.");
      }
    });
  }

  const imagenMostrar = config.imagen3dUrl || imagenPorDefecto || "";
  const tieneGlb = Boolean(config.modelo3dUrl);

  const presetActual = config.luzPreset || "auto";
  const sunAzimuth = config.sunAzimuth ?? -108;
  const sunElevation = config.sunElevation ?? 40;
  const sunIntensity = config.sunIntensity ?? 1.55;
  const ambientIntensity = config.ambientIntensity ?? 0.18;
  const exposure = config.exposure ?? 0.96;

  return (
    <section className="rounded-3xl border border-teal-900/15 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-teal-950 flex items-center gap-2">
            <span>⚙️</span>
            <span>Ajustes del QR, Modelo 3D e Iluminación</span>
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">
            Configura el modelo 3D (.GLB), la iluminación de la escena, el enlace de validación y la rotación antifraude.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100 cursor-pointer"
        >
          {abierto ? "Ocultar ajustes" : "Mostrar ajustes"}
        </button>
      </div>

      {abierto && (
        <div className="space-y-5 pt-2 border-t border-stone-100">
          {/* Fila 1: Título del QR y Carga del Archivo GLB / Imagen */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Nombre del lugar / QR */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-teal-950">
                Nombre del lugar / Título del QR
              </label>
              <input
                type="text"
                value={config.tituloQr3d}
                onChange={(e) => actualizar({ tituloQr3d: e.target.value })}
                placeholder={nombrePorDefecto}
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-teal-800 focus:outline-none"
              />
              <p className="text-[11px] text-stone-500">
                Se muestra en el encabezado de la pantalla de visualización 3D.
              </p>
            </div>

            {/* Subida del Modelo .GLB o Imagen del Atractivo */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-teal-950">
                Cargar modelo 3D (.GLB) o Imagen asignada
              </label>
              <div className="flex items-center gap-3">
                {tieneGlb ? (
                  <div
                    className="size-12 rounded-xl bg-teal-900 text-white flex flex-col items-center justify-center text-xs font-bold shrink-0 shadow-xs"
                    title="Modelo 3D (.glb) cargado y activo"
                  >
                    <span>🏺</span>
                    <span className="text-[9px] tracking-tighter">.GLB</span>
                  </div>
                ) : imagenMostrar ? (
                  <img
                    src={imagenMostrar}
                    alt="Imagen asignada"
                    className="size-12 rounded-xl object-cover border border-stone-200 shrink-0"
                  />
                ) : (
                  <div className="size-12 rounded-xl border border-dashed border-stone-300 bg-stone-50 flex items-center justify-center text-lg shrink-0">
                    🏺
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <input
                    type="file"
                    accept=".glb,image/jpeg,image/png,image/webp"
                    disabled={subiendoArchivo}
                    onChange={manejarSubidaArchivo}
                    className="block w-full text-xs file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-teal-950 file:text-white hover:file:bg-teal-800 file:cursor-pointer"
                  />
                  {subiendoArchivo && (
                    <span className="text-[11px] text-teal-800 font-medium">
                      Subiendo archivo…
                    </span>
                  )}
                </div>
              </div>

              {tieneGlb ? (
                <div className="flex items-center justify-between text-[11px] text-teal-900 bg-teal-50/80 px-2.5 py-1 rounded-lg border border-teal-200">
                  <span className="font-medium truncate">
                    ✓ Archivo .GLB cargado y listo
                  </span>
                  <button
                    type="button"
                    onClick={() => actualizar({ modelo3dUrl: "" })}
                    className="text-rose-700 underline font-semibold ml-2 shrink-0 cursor-pointer"
                  >
                    Quitar GLB
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-stone-500">
                  Sube el archivo <code>.glb</code> del atractivo. Se proyectará directamente en la escena 3D.
                </p>
              )}
            </div>
          </div>

          {/* Fila 2: Validación de Visita y Redirección al QR */}
          <div className="space-y-2 rounded-2xl bg-[#f5f7f4] p-4 border border-stone-200/70">
            <label className="block text-xs font-bold text-teal-950">
              Validación y redirección del QR de visitas
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                {
                  id: "validacion_visita",
                  titulo: "📍 Validación de visita + GPS (Recomendado)",
                  desc: "El QR valida la ubicación del visitante in situ y desbloquea su reseña verificada en Munay.",
                },
                {
                  id: "resena_verificada",
                  titulo: "⭐ Ir directo a reseña (con validación de QR)",
                  desc: "Redirige al formulario de reseña verificada comprobando la presencia física del turista.",
                },
                {
                  id: "ficha_destino",
                  titulo: "🗺️ Ficha del atractivo en Munay",
                  desc: "Muestra la ficha turística oficial con horarios e historia del lugar.",
                },
                {
                  id: "personalizado",
                  titulo: "🔗 Enlace personalizado",
                  desc: "Enlace web específico configurado manualmente por el administrador.",
                },
              ].map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => actualizar({ propositoQr3d: op.id as PropositoQr })}
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    config.propositoQr3d === op.id
                      ? "border-teal-800 bg-white ring-2 ring-teal-800/20"
                      : "border-stone-200 bg-white/60 hover:bg-white"
                  }`}
                >
                  <span className="block text-xs font-bold text-teal-950">
                    {op.titulo}
                  </span>
                  <span className="block text-[11px] text-stone-600 mt-0.5 leading-snug">
                    {op.desc}
                  </span>
                </button>
              ))}
            </div>

            {config.propositoQr3d === "personalizado" ? (
              <div className="pt-2">
                <input
                  type="url"
                  value={config.enlaceQr3d}
                  onChange={(e) => actualizar({ enlaceQr3d: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-mono text-stone-800"
                />
              </div>
            ) : (
              <p className="text-[11px] font-mono text-teal-900 bg-white/80 rounded-lg px-2.5 py-1.5 border border-stone-200 break-all">
                Enlace al que redirige el QR: {enlaceCalculado}
              </p>
            )}
          </div>

          {/* Fila 3: Ajustes de Iluminación y Luz 3D (API 3D) */}
          <div className="space-y-3 rounded-2xl bg-[#faf9f5] p-4 border border-stone-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-bold text-teal-950">
                  ☀️ Ajuste de Iluminación y Posición de Luz (API 3D)
                </label>
                <p className="text-[11px] text-stone-600">
                  Controla la orientación del sol, el grado de elevación y el brillo de la maqueta 3D.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMostrarAvanzadoLuz((v) => !v)}
                className="text-xs font-semibold text-teal-900 underline hover:text-teal-950 cursor-pointer"
              >
                {mostrarAvanzadoLuz ? "Ocultar controles precisos" : "Ajustar grados y posición"}
              </button>
            </div>

            {/* Presets de iluminación rápida de la API 3D */}
            <div className="grid gap-2 grid-cols-2 sm:grid-cols-5">
              {[
                { id: "auto", label: "⚡ Automático", sub: "Equilibrado natural" },
                { id: "archaeological", label: "🏺 Arqueológico", sub: "Cálido y sombras suaves" },
                { id: "museum_night", label: "🌙 Noche Museo", sub: "Alto contraste" },
                { id: "studio", label: "💡 Estudio", sub: "Luz difusa neutra" },
                { id: "outdoor", label: "☀️ Exterior Solar", sub: "Luz cenital intensa" },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => aplicarPresetLuz(p.id as PresetIluminacion)}
                  className={`rounded-xl border p-2 text-left transition-all cursor-pointer ${
                    presetActual === p.id
                      ? "border-teal-800 bg-teal-50 ring-1 ring-teal-800 text-teal-950 font-bold"
                      : "border-stone-200 bg-white hover:bg-stone-50 text-stone-700"
                  }`}
                >
                  <span className="block text-xs font-semibold">{p.label}</span>
                  <span className="block text-[10px] text-stone-500">{p.sub}</span>
                </button>
              ))}
            </div>

            {/* Controles deslizantes de Posición de Luz, Grados e Intensidad */}
            {mostrarAvanzadoLuz && (
              <div className="grid gap-3 pt-3 border-t border-stone-200/60 sm:grid-cols-3">
                {/* Azimut / Posición angular de luz */}
                <div className="space-y-1 bg-white p-2.5 rounded-xl border border-stone-200/80">
                  <div className="flex justify-between text-[11px] font-semibold text-teal-950">
                    <span>Posición del Sol (Azimut)</span>
                    <span className="font-mono text-teal-900">{sunAzimuth}°</span>
                  </div>
                  <input
                    type="range"
                    min="-180"
                    max="180"
                    step="2"
                    value={sunAzimuth}
                    onChange={(e) =>
                      actualizar({
                        luzPreset: "manual",
                        sunAzimuth: Number(e.target.value),
                      })
                    }
                    className="w-full accent-teal-800 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-stone-400">
                    <span>-180°</span>
                    <span>0°</span>
                    <span>+180°</span>
                  </div>
                </div>

                {/* Grado de Elevación Solar */}
                <div className="space-y-1 bg-white p-2.5 rounded-xl border border-stone-200/80">
                  <div className="flex justify-between text-[11px] font-semibold text-teal-950">
                    <span>Elevación / Altura Solar</span>
                    <span className="font-mono text-teal-900">{sunElevation}°</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="85"
                    step="1"
                    value={sunElevation}
                    onChange={(e) =>
                      actualizar({
                        luzPreset: "manual",
                        sunElevation: Number(e.target.value),
                      })
                    }
                    className="w-full accent-teal-800 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-stone-400">
                    <span>10° Rasante</span>
                    <span>85° Cenital</span>
                  </div>
                </div>

                {/* Grado / Intensidad de la Luz */}
                <div className="space-y-1 bg-white p-2.5 rounded-xl border border-stone-200/80">
                  <div className="flex justify-between text-[11px] font-semibold text-teal-950">
                    <span>Intensidad de Luz</span>
                    <span className="font-mono text-teal-900">{sunIntensity.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="3.0"
                    step="0.05"
                    value={sunIntensity}
                    onChange={(e) =>
                      actualizar({
                        luzPreset: "manual",
                        sunIntensity: Number(e.target.value),
                      })
                    }
                    className="w-full accent-teal-800 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-stone-400">
                    <span>0.5x Tenue</span>
                    <span>3.0x Brillante</span>
                  </div>
                </div>

                {/* Luz Ambiental Difusa */}
                <div className="space-y-1 bg-white p-2.5 rounded-xl border border-stone-200/80">
                  <div className="flex justify-between text-[11px] font-semibold text-teal-950">
                    <span>Luz Ambiental (Relleno)</span>
                    <span className="font-mono text-teal-900">{ambientIntensity.toFixed(2)}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.05"
                    max="0.8"
                    step="0.02"
                    value={ambientIntensity}
                    onChange={(e) =>
                      actualizar({
                        luzPreset: "manual",
                        ambientIntensity: Number(e.target.value),
                      })
                    }
                    className="w-full accent-teal-800 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-stone-400">
                    <span>0.05x</span>
                    <span>0.8x</span>
                  </div>
                </div>

                {/* Exposición de la Cámara */}
                <div className="space-y-1 bg-white p-2.5 rounded-xl border border-stone-200/80">
                  <div className="flex justify-between text-[11px] font-semibold text-teal-950">
                    <span>Exposición de Cámara</span>
                    <span className="font-mono text-teal-900">{exposure.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="1.8"
                    step="0.02"
                    value={exposure}
                    onChange={(e) =>
                      actualizar({
                        luzPreset: "manual",
                        exposure: Number(e.target.value),
                      })
                    }
                    className="w-full accent-teal-800 cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] text-stone-400">
                    <span>0.5</span>
                    <span>1.8</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Fila 4: Estrategia de Rotación Munay y Color Institucional */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-teal-950">
                Estrategia de rotación antifraude (Munay)
              </label>
              <select
                value={config.estrategia3d}
                onChange={(e) =>
                  actualizar({
                    estrategia3d: e.target.value as "one_time" | "timed" | "static",
                  })
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800"
              >
                <option value="one_time">
                  Código QR descartable (Se renueva al escanear · Antifraude Munay)
                </option>
                <option value="timed">
                  Rotación automática periódica (Cada 60 segundos en pantalla)
                </option>
                <option value="static">
                  Código fijo institucional (Para soportes o tótems físicos impresos)
                </option>
              </select>
              <p className="text-[11px] text-stone-500">
                Garantiza que el visitante esté físicamente en el lugar para verificar su visita.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-teal-950">
                Paleta institucional de Munay
              </label>
              <div className="flex items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700">
                <span className="size-3.5 rounded-full bg-[#14312b] border border-stone-300 shrink-0" />
                <span className="font-semibold text-teal-950">Verde Bosque Munay (#14312b)</span>
                <span className="text-[11px] text-stone-500 ml-auto">Por defecto</span>
              </div>
              <p className="text-[11px] text-stone-500">
                Configurado automáticamente según la identidad visual de Munay.
              </p>
            </div>
          </div>

          {mensaje && (
            <p role="status" className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-900">
              {mensaje}
            </p>
          )}
          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800">
              {error}
            </p>
          )}

          {/* Guardar y aplicar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={guardando}
              onClick={guardarYSincronizar}
              className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#174238] px-5 text-xs font-bold text-white hover:bg-[#23574a] disabled:opacity-50 transition-all cursor-pointer shadow-xs"
            >
              {guardando ? "Guardando y sincronizando…" : "Guardar ajustes y sincronizar 3D"}
            </button>
            <button
              type="button"
              onClick={() => {
                actualizar({
                  tituloQr3d: nombrePorDefecto,
                  propositoQr3d: "validacion_visita",
                  color3d: "#14312b",
                  estrategia3d: "one_time",
                  luzPreset: "auto",
                  ...PRESETS_ILUMINACION_3D.auto,
                });
              }}
              className="text-xs font-semibold text-stone-600 underline hover:text-stone-900 cursor-pointer"
            >
              Restablecer valores recomendados
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
