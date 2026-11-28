"use client";

import { useState, useTransition } from "react";
import { createClient } from "@supabase/supabase-js";
import { obtenerConfiguracionSupabase } from "@/features/autenticacion/supabase/configuracion";
import { prepararSubidaDestino } from "@/features/administracion/ficha-operativa";
import { inferirModeloDestino, type EstiloComposicion } from "./visor-qr-3d";
import type { ItemQr3D } from "./servicio-api-qr3d";

export type PropositoQr =
  | "validacion_visita"
  | "resena_verificada"
  | "ficha_destino"
  | "personalizado";

export interface ConfiguracionQr3DLocal {
  tituloQr3d: string;
  propositoQr3d: PropositoQr;
  enlaceQr3d: string;
  imagen3dUrl: string;
  modelo3dUrl: string;
  estilo3d: EstiloComposicion;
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
      return `${base}/resenas/escribir?destino=${encodeURIComponent(slug)}`;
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

  async function manejarSubidaArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    const esGlb = archivo.name.toLowerCase().endsWith(".glb");
    const esImagen = ["image/jpeg", "image/png", "image/webp"].includes(archivo.type);

    if (!esGlb && !esImagen) {
      setError("Formato no válido. Sube una imagen (JPG, PNG, WebP) o un modelo 3D (.glb).");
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

      // 1. Intentar subida firmada a Supabase Storage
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
            // Continuamos con el respaldo en el servidor BFF
          }
        }
      }

      // 2. Respaldo automático en el servidor Next.js (útil si el bucket Supabase restringe archivos .glb)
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
        actualizar({ modelo3dUrl: urlFinal, estilo3d: "modelo_personalizado" });
        setMensaje("Modelo 3D (.glb) cargado correctamente. Haz clic en Guardar ajustes para aplicarlo.");
      } else {
        actualizar({ imagen3dUrl: urlFinal });
        setMensaje("Imagen asignada cargada correctamente. Haz clic en Guardar ajustes para aplicarla.");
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
        form.append("color_primary", config.color3d);
        form.append("color_secondary", "#fdfcf7");
        form.append("estilo3d", config.estilo3d);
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

        const msg = datos.mensaje || "Configuración guardada y sincronizada.";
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

  return (
    <section className="rounded-3xl border border-teal-900/15 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-teal-950 flex items-center gap-2">
            <span>⚙️</span>
            <span>Ajustes del QR, Imagen y Modelo 3D</span>
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">
            Personaliza la imagen asignada, el nombre, el enlace de validación de ubicación/reseña y el modelo 3D que verán los visitantes.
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
          {/* Fila 1: Nombre e Imagen Asignada */}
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
                Se muestra en el encabezado de la vista 3D y en la API 3D.
              </p>
            </div>

            {/* Subida de Imagen Asignada o Modelo .GLB */}
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-teal-950">
                Imagen asignada del administrador (o archivo .GLB)
              </label>
              <div className="flex items-center gap-3">
                {imagenMostrar ? (
                  <img
                    src={imagenMostrar}
                    alt="Imagen asignada"
                    className="size-12 rounded-xl object-cover border border-stone-200 shrink-0"
                  />
                ) : (
                  <div className="size-12 rounded-xl border border-dashed border-stone-300 bg-stone-50 flex items-center justify-center text-lg shrink-0">
                    🖼️
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,.glb"
                    disabled={subiendoArchivo}
                    onChange={manejarSubidaArchivo}
                    className="block w-full text-xs file:mr-2.5 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-teal-950 file:text-white hover:file:bg-teal-800 file:cursor-pointer"
                  />
                  {subiendoArchivo && (
                    <span className="text-[11px] text-teal-800 font-medium">
                      Cargando archivo…
                    </span>
                  )}
                </div>
              </div>
              {config.imagen3dUrl && (
                <button
                  type="button"
                  onClick={() => actualizar({ imagen3dUrl: "" })}
                  className="text-[11px] text-rose-700 underline cursor-pointer"
                >
                  Quitar imagen personalizada
                </button>
              )}
            </div>
          </div>

          {/* Fila 2: Tipo de lugar / Validación de Reseña y Enlace */}
          <div className="space-y-2 rounded-2xl bg-[#f5f7f4] p-4 border border-stone-200/70">
            <label className="block text-xs font-bold text-teal-950">
              Tipo de validación y enlace al que refiere el QR
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                {
                  id: "validacion_visita",
                  titulo: "📍 Validación de visita + ubicación (Reseñas)",
                  desc: "Valida el QR y el GPS del visitante en el atractivo para habilitar su reseña verificada.",
                },
                {
                  id: "resena_verificada",
                  titulo: "⭐ Ir a escribir reseña (con validación)",
                  desc: "Redirige al formulario de reseñas exigiendo la validación previa de ubicación.",
                },
                {
                  id: "ficha_destino",
                  titulo: "🗺️ Ficha pública del atractivo",
                  desc: "Muestra información, historia y horarios del atractivo en Munay.",
                },
                {
                  id: "personalizado",
                  titulo: "🔗 Enlace personalizado",
                  desc: "Define manualmente la URL de destino para este punto QR.",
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
                Destino: {enlaceCalculado}
              </p>
            )}
          </div>

          {/* Fila 3: Selector de los 3 Modelos 3D Cargados + Vóxeles + GLB */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-teal-950">
              Modelo 3D en la pantalla de visualización
            </label>
            <div className="grid gap-2 grid-cols-2 sm:grid-cols-4">
              {[
                { id: "tucume", label: "🏯 Túcume", sub: "Pirámides de adobe" },
                { id: "sipan", label: "🏛️ Sipán", sub: "Tumbas Reales" },
                { id: "pomac", label: "🌳 Pómac", sub: "Santuario y bosque" },
                { id: "bloques", label: "🧱 Vóxeles QR", sub: "Píxeles 3D" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => actualizar({ estilo3d: m.id as EstiloComposicion })}
                  className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                    config.estilo3d === m.id
                      ? "border-teal-800 bg-teal-50 ring-1 ring-teal-800"
                      : "border-stone-200 hover:bg-stone-50"
                  }`}
                >
                  <span className="block text-xs font-bold text-teal-950">{m.label}</span>
                  <span className="block text-[10px] text-stone-500">{m.sub}</span>
                </button>
              ))}
            </div>
            {config.modelo3dUrl && (
              <button
                type="button"
                onClick={() => actualizar({ estilo3d: "modelo_personalizado" })}
                className={`w-full rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                  config.estilo3d === "modelo_personalizado"
                    ? "border-teal-800 bg-teal-50 ring-1 ring-teal-800"
                    : "border-stone-200 hover:bg-stone-50"
                }`}
              >
                <span className="text-xs font-bold text-teal-950">
                  🏺 Usar modelo 3D personalizado (.GLB cargado)
                </span>
              </button>
            )}
          </div>

          {/* Fila 4: Color y Rotación */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-teal-950">
                Color institucional del QR
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { hex: "#14312b", label: "Munay" },
                  { hex: "#7c341d", label: "Adobe" },
                  { hex: "#982b1d", label: "Sipán" },
                  { hex: "#3e4c5b", label: "Piedra" },
                ].map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => actualizar({ color3d: c.hex })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                      config.color3d === c.hex
                        ? "border-teal-900 bg-stone-100 ring-1 ring-teal-900"
                        : "border-stone-200 hover:bg-stone-50"
                    }`}
                  >
                    <span
                      className="size-3 rounded-full"
                      style={{ backgroundColor: c.hex }}
                    />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-teal-950">
                Estrategia de rotación en API 3D
              </label>
              <select
                value={config.estrategia3d}
                onChange={(e) =>
                  actualizar({
                    estrategia3d: e.target.value as "one_time" | "timed" | "static",
                  })
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800"
              >
                <option value="one_time">Desechable tras cada escaneo (Recomendado)</option>
                <option value="timed">Rotación automática por tiempo</option>
                <option value="static">Estático (fijo)</option>
              </select>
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
              onClick={() =>
                actualizar({
                  tituloQr3d: nombrePorDefecto,
                  propositoQr3d: "validacion_visita",
                  estilo3d: inferirModeloDestino(slug || nombrePorDefecto),
                  color3d: "#14312b",
                })
              }
              className="text-xs font-semibold text-stone-600 underline hover:text-stone-900 cursor-pointer"
            >
              Restablecer valores del atractivo
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
