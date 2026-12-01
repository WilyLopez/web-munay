"use client";

import { useEffect, useState, useTransition } from "react";
import { createClient } from "@supabase/supabase-js";
import { obtenerConfiguracionSupabase } from "@/features/autenticacion/supabase/configuracion";
import { prepararSubidaDestino } from "@/features/administracion/ficha-operativa";
import { Icono, type NombreIcono } from "@/features/ui/iconos";
import {
  DURACION_QR_DEFECTO_SEG,
  DURACION_QR_MAX_SEG,
  DURACION_QR_MIN_SEG,
  etiquetaPresetVisor3D,
  FONDOS_GALERIA_MUNAY,
  formatearDuracionQr,
  IMAGEN_FONDO_VISITANTES_DEFECTO,
  normalizarDuracionQrSegundos,
  OSCURIDAD_FONDO_DEFECTO,
  PRESETS_DURACION_QR_SEG,
  PRESETS_VISOR_3D,
  resolverFondoVisitantes3D,
  type ModoFondoVisitantes3D,
  type PresetVisor3D,
  type ViewerConfig3D,
} from "./config-visor-3d";
import {
  listarModelosApi3D,
  type ItemQr3D,
  type ModeloCatalogo3D,
} from "./servicio-api-qr3d";

export type PropositoQr =
  | "validacion_visita"
  | "resena_verificada"
  | "ficha_destino"
  | "personalizado";

export interface ConfiguracionQr3DLocal {
  qrId3d?: string;
  tituloQr3d: string;
  propositoQr3d: PropositoQr;
  enlaceQr3d: string;
  imagen3dUrl: string;
  modelo3dUrl: string;
  fondo3dModo?: ModoFondoVisitantes3D;
  fondo3dUrl?: string;
  fondo3dOscuridad?: number;
  color3d: string;
  estrategia3d: "one_time" | "timed" | "static";
  duracionQrSegundos?: number;
  viewerConfig: ViewerConfig3D;
}

export function SelectorDuracionQr({
  estrategia,
  duracionSegundos,
  onChangeDuracion,
}: {
  estrategia: "one_time" | "timed" | "static";
  duracionSegundos?: number;
  onChangeDuracion: (segundos: number) => void;
}) {
  const duracionNorm = normalizarDuracionQrSegundos(duracionSegundos);
  const [unidadManual, setUnidadManual] = useState<"seg" | "min" | null>(null);
  const [borrador, setBorrador] = useState<string | null>(null);

  if (estrategia === "static") {
    return (
      <div className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-[11px] text-stone-600">
        El código fijo institucional no caduca ni rota automáticamente por tiempo.
      </div>
    );
  }

  const unidad: "seg" | "min" =
    unidadManual ?? (duracionNorm < 60 || duracionNorm % 60 !== 0 ? "seg" : "min");
  const valorMostrado =
    unidad === "min" ? Math.max(1, Math.round(duracionNorm / 60)) : duracionNorm;

  return (
    <div className="space-y-2 rounded-xl border border-teal-900/15 bg-[#f7faf8] p-3">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-950">
          <Icono nombre="clock" tamano={13} className="text-teal-800" />
          <span>
            {estrategia === "timed"
              ? "Intervalo de rotación automática"
              : "Duración de cada QR descartable"}
          </span>
        </span>
        <span className="rounded-full bg-white border border-teal-800/20 px-2 py-0.5 text-[11px] font-bold text-teal-900">
          {formatearDuracionQr(duracionNorm)}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {PRESETS_DURACION_QR_SEG.map((seg) => (
          <button
            key={seg}
            type="button"
            onClick={() => {
              setUnidadManual(null);
              setBorrador(null);
              onChangeDuracion(seg);
            }}
            className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              duracionNorm === seg
                ? "border-teal-800 bg-teal-950 text-white"
                : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
            }`}
          >
            {formatearDuracionQr(seg)}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 pt-0.5">
        <label className="text-[11px] font-medium text-stone-600 shrink-0">
          Personalizado:
        </label>
        <input
          type="number"
          min={unidad === "min" ? 1 : DURACION_QR_MIN_SEG}
          max={unidad === "min" ? 1440 : DURACION_QR_MAX_SEG}
          value={borrador ?? String(valorMostrado)}
          onChange={(e) => {
            const raw = e.target.value;
            setBorrador(raw);
            const num = Number(raw);
            if (!Number.isFinite(num) || num <= 0) return;
            const seg = unidad === "min" ? Math.round(num * 60) : Math.round(num);
            if (seg >= DURACION_QR_MIN_SEG) {
              onChangeDuracion(Math.min(DURACION_QR_MAX_SEG, seg));
            }
          }}
          onBlur={() => {
            const num = borrador !== null ? Number(borrador) : valorMostrado;
            setBorrador(null);
            if (Number.isFinite(num) && num > 0) {
              const seg = unidad === "min" ? Math.round(num * 60) : Math.round(num);
              onChangeDuracion(normalizarDuracionQrSegundos(seg));
            }
          }}
          className="w-20 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-xs font-semibold text-stone-800 focus:border-teal-800 focus:outline-none"
        />
        <select
          aria-label="Unidad de duración del QR"
          value={unidad}
          onChange={(e) => {
            const nextU = e.target.value === "min" ? "min" : "seg";
            setUnidadManual(nextU);
            setBorrador(null);
          }}
          className="rounded-lg border border-stone-300 bg-white px-2 py-1 text-xs font-semibold text-stone-700"
        >
          <option value="seg">Segundos</option>
          <option value="min">Minutos</option>
        </select>
      </div>

      <p className="text-[11px] text-stone-600 leading-snug">
        {estrategia === "timed"
          ? "Al cumplirse este tiempo se genera automáticamente un nuevo QR en la pantalla."
          : "Mínimo 10 s · Máximo 24 h. Si nadie lo escanea antes de este tiempo, caduca y se genera otro código."}
      </p>
    </div>
  );
}

interface PropsPanelConfigQr3D {
  slug: string;
  destinoId: string;
  nombrePorDefecto: string;
  imagenPorDefecto?: string | null;
  itemQr3d?: ItemQr3D | null;
  config: ConfiguracionQr3DLocal;
  onChangeConfig: (nueva: ConfiguracionQr3DLocal) => void;
  onAbrirEstudio: () => void;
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
      return (
        enlacePersonalizado ||
        `${base}/verificar-visita?destino=${encodeURIComponent(slug)}`
      );
  }
}

const PRESETS_RESUMEN: Array<{
  id: Exclude<PresetVisor3D, "custom">;
  label: string;
  sub: string;
  icono: NombreIcono;
}> = [
  { id: "auto", label: "Automático", sub: "Calibrado natural", icono: "sparkles" },
  { id: "warm_sand", label: "Arena cálida", sub: "Tono Munay", icono: "mountain" },
  { id: "archaeological", label: "Arqueológico", sub: "Cálido suave", icono: "compass" },
  { id: "museum_night", label: "Museo oscuro", sub: "Alto contraste", icono: "moon" },
  { id: "studio", label: "Estudio claro", sub: "Luz difusa", icono: "lightbulb" },
  { id: "outdoor", label: "Exterior día", sub: "Luz solar", icono: "sun" },
];

export function PanelConfigQr3D({
  slug,
  destinoId,
  nombrePorDefecto,
  imagenPorDefecto,
  itemQr3d,
  config,
  onChangeConfig,
  onAbrirEstudio,
  onSincronizado,
}: PropsPanelConfigQr3D) {
  const [abierto, setAbierto] = useState(true);
  const [subiendoArchivo, setSubiendoArchivo] = useState(false);
  const [subiendoFondo, setSubiendoFondo] = useState(false);
  const [archivoPendiente, setArchivoPendiente] = useState<File | null>(null);
  const [modelosApi, setModelosApi] = useState<ModeloCatalogo3D[]>([]);
  const [modeloSeleccionadoApi, setModeloSeleccionadoApi] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");
  const [guardando, startTransition] = useTransition();

  useEffect(() => {
    let cancelado = false;
    void listarModelosApi3D().then((lista) => {
      if (!cancelado) setModelosApi(lista);
    });
    return () => {
      cancelado = true;
    };
  }, []);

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
      localStorage.setItem(
        `munay_config_qr3d_${slug}`,
        JSON.stringify(siguiente),
      );
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  function aplicarPresetRapido(preset: Exclude<PresetVisor3D, "custom">) {
    const base = PRESETS_VISOR_3D[preset];
    actualizar({
      fondo3dModo: preset === "auto" ? "defecto" : "solido",
      viewerConfig: {
        ...base,
        sunMode: config.viewerConfig.sunMode,
        autoRotate: config.viewerConfig.autoRotate,
        cameraMode: config.viewerConfig.cameraMode,
        showTotem: config.viewerConfig.showTotem,
        cameraPose: config.viewerConfig.cameraPose,
      },
    });
  }

  async function manejarSubidaArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    const esGlb = archivo.name.toLowerCase().endsWith(".glb");
    const esImagen = ["image/jpeg", "image/png", "image/webp"].includes(
      archivo.type,
    );

    if (!esGlb && !esImagen) {
      setError(
        "Formato no válido. Sube un archivo 3D (.glb) o una imagen (JPG, PNG, WebP).",
      );
      return;
    }

    if (archivo.size > 25 * 1024 * 1024) {
      setError("El archivo supera los 25 MB permitidos.");
      return;
    }

    setError("");
    setMensaje("");
    setArchivoPendiente(archivo);
    setModeloSeleccionadoApi("");
    setSubiendoArchivo(true);

    try {
      const mime = esGlb ? "model/gltf-binary" : archivo.type;
      let urlFinal = "";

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
            // Continuar con fallback en servidor Next.js
          }
        }
      }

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
            datosSubida.error ||
              "No se pudo transferir el archivo al almacenamiento.",
          );
        }
        urlFinal = datosSubida.url;
      }

      if (esGlb) {
        actualizar({ modelo3dUrl: urlFinal });
        setMensaje(
          "Modelo 3D (.glb) cargado y asignado. Haz clic en Guardar ajustes para sincronizarlo.",
        );
      } else {
        actualizar({ imagen3dUrl: urlFinal });
        setMensaje(
          "Imagen asignada cargada correctamente. Haz clic en Guardar ajustes para sincronizarla.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al cargar archivo.");
    } finally {
      setSubiendoArchivo(false);
    }
  }

  async function manejarSubidaFondo(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    const esImagen = ["image/jpeg", "image/png", "image/webp"].includes(
      archivo.type,
    );
    if (!esImagen) {
      setError("La imagen de fondo debe ser JPG, PNG o WebP.");
      return;
    }
    if (archivo.size > 15 * 1024 * 1024) {
      setError("La imagen de fondo supera los 15 MB permitidos.");
      return;
    }

    setError("");
    setMensaje("");
    setSubiendoFondo(true);

    try {
      let urlFinal = "";
      if (destinoId) {
        const prep = await prepararSubidaDestino(destinoId, archivo.type);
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
                contentType: archivo.type,
                cacheControl: "86400",
              });
            if (!errorStorage) {
              urlFinal = prep.url;
            }
          } catch {
            // Respaldo en servidor Next.js
          }
        }
      }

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
            datosSubida.error ||
              "No se pudo subir la imagen de fondo al almacenamiento.",
          );
        }
        urlFinal = datosSubida.url;
      }

      actualizar({
        fondo3dModo: "personalizado",
        fondo3dUrl: urlFinal,
      });
      setMensaje(
        "Imagen de fondo cargada para visitantes. Haz clic en Guardar ajustes para aplicarla.",
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Error al subir imagen de fondo.",
      );
    } finally {
      setSubiendoFondo(false);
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
        if (config.qrId3d) form.append("qrId", config.qrId3d);
        form.append("nombre", config.tituloQr3d || nombrePorDefecto);
        form.append("urlDestino", enlaceCalculado);
        form.append("propositoQr3d", config.propositoQr3d);
        const duracionSeg = normalizarDuracionQrSegundos(
          config.duracionQrSegundos,
        );
        form.append("rotation_strategy", config.estrategia3d);
        form.append("duracionQrSegundos", String(duracionSeg));
        form.append(
          "rotation_interval_seconds",
          config.estrategia3d === "static" ? "0" : String(duracionSeg),
        );
        form.append("color_primary", config.color3d || "#14312b");
        form.append("color_secondary", "#fdfcf7");
        form.append("fondo3dModo", config.fondo3dModo || "defecto");
        form.append("fondo3dUrl", config.fondo3dUrl || "");
        form.append(
          "fondo3dOscuridad",
          String(config.fondo3dOscuridad ?? OSCURIDAD_FONDO_DEFECTO),
        );
        form.append("viewer_config", JSON.stringify(config.viewerConfig));

        if (config.imagen3dUrl && !config.imagen3dUrl.startsWith("blob:")) {
          form.append("imagen3dUrl", config.imagen3dUrl);
        }
        if (config.modelo3dUrl && !config.modelo3dUrl.startsWith("blob:")) {
          form.append("modelo3dUrl", config.modelo3dUrl);
        }
        if (modeloSeleccionadoApi) {
          const elegido = modelosApi.find(
            (m) => m.id === modeloSeleccionadoApi,
          );
          if (elegido?.savedModelId) {
            form.append("saved_model_id", elegido.savedModelId);
          } else if (elegido?.modelPreset) {
            form.append("model_preset", elegido.modelPreset);
          }
        }
        if (archivoPendiente) {
          form.append("archivo", archivoPendiente);
        }

        const res = await fetch("/api/administracion/qr3d", {
          method: "POST",
          body: form,
        });
        const datos = (await res.json()) as {
          error?: string;
          mensaje?: string;
          item?: ItemQr3D | null;
          viewerConfig?: ViewerConfig3D;
        };
        if (!res.ok) {
          throw new Error(datos.error || "No se pudo guardar la configuración.");
        }

        const siguienteConfig: ConfiguracionQr3DLocal = {
          ...config,
          qrId3d: datos.item?.id || config.qrId3d,
          viewerConfig: datos.viewerConfig || config.viewerConfig,
        };
        onChangeConfig(siguienteConfig);
        try {
          localStorage.setItem(
            `munay_config_qr3d_${slug}`,
            JSON.stringify(siguienteConfig),
          );
        } catch {
          // ignore
        }

        setArchivoPendiente(null);
        setModeloSeleccionadoApi("");
        const msg =
          datos.mensaje || "Configuración guardada y sincronizada correctamente.";
        setMensaje(msg);
        onSincronizado?.(datos.item || null, msg);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Error al sincronizar.",
        );
      }
    });
  }

  function quitarMaqueta3d() {
    setError("");
    setMensaje("");
    setArchivoPendiente(null);
    setModeloSeleccionadoApi("");
    startTransition(async () => {
      try {
        const res = await fetch("/api/administracion/qr3d", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accion: "quitar_modelo",
            slug,
            qrId: config.qrId3d || itemQr3d?.id,
            nombre: config.tituloQr3d || nombrePorDefecto,
            urlDestino: enlaceCalculado,
            rotation_strategy: config.estrategia3d,
            color_primary: config.color3d || "#14312b",
            color_secondary: "#fdfcf7",
            viewer_config: config.viewerConfig,
          }),
        });
        const datos = (await res.json()) as {
          error?: string;
          mensaje?: string;
          item?: ItemQr3D | null;
          viewerConfig?: ViewerConfig3D;
        };
        if (!res.ok) {
          throw new Error(datos.error || "No se pudo quitar la maqueta 3D.");
        }

        const siguienteConfig: ConfiguracionQr3DLocal = {
          ...config,
          modelo3dUrl: "",
          qrId3d: datos.item?.id || config.qrId3d,
          viewerConfig: datos.viewerConfig || config.viewerConfig,
        };
        onChangeConfig(siguienteConfig);
        try {
          localStorage.setItem(
            `munay_config_qr3d_${slug}`,
            JSON.stringify(siguienteConfig),
          );
        } catch {
          // ignore
        }
        const msg =
          datos.mensaje ||
          "Maqueta 3D retirada. El visor usa el soporte estándar sin maqueta.";
        setMensaje(msg);
        onSincronizado?.(datos.item || null, msg);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Error al quitar la maqueta 3D.",
        );
      }
    });
  }

  const imagenMostrar = config.imagen3dUrl || imagenPorDefecto || "";
  const fondoPreview = resolverFondoVisitantes3D({
    modo: config.fondo3dModo,
    urlPersonalizada: config.fondo3dUrl,
    oscuridad: config.fondo3dOscuridad,
    imagenDestinoUrl: imagenMostrar,
  });
  const tieneMaquetaApi = Boolean(
    itemQr3d?.model_filename && itemQr3d.model_filename !== "model.glb",
  );
  const tieneGlb = Boolean(
    config.modelo3dUrl || modeloSeleccionadoApi || tieneMaquetaApi,
  );
  const presetActual =
    config.viewerConfig.mode === "auto"
      ? "auto"
      : config.viewerConfig.preset;

  return (
    <section className="rounded-3xl border border-teal-900/15 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-teal-950 flex items-center gap-2">
            <Icono nombre="settings" tamano={18} className="text-teal-900" />
            <span>Ajustes del QR, Modelo 3D e Iluminación</span>
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">
            Configura el modelo 3D (.GLB), el estilo visual del visor, el propósito de validación y la rotación antifraude.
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

            <div className="space-y-2">
              <label className="block text-xs font-bold text-teal-950">
                Cargar modelo 3D (.GLB) o Imagen asignada
              </label>
              <div className="flex items-center gap-3">
                {tieneGlb ? (
                  <div
                    className="size-12 rounded-xl bg-teal-900 text-white flex flex-col items-center justify-center text-xs font-bold shrink-0 shadow-xs"
                    title="Modelo 3D (.glb) cargado y activo"
                  >
                    <Icono nombre="cube" tamano={18} />
                    <span className="text-[9px] tracking-tighter">.GLB</span>
                  </div>
                ) : imagenMostrar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imagenMostrar}
                    alt="Imagen asignada"
                    className="size-12 rounded-xl object-cover border border-stone-200 shrink-0"
                  />
                ) : (
                  <div className="size-12 rounded-xl border border-dashed border-stone-300 bg-stone-50 text-teal-900 flex items-center justify-center shrink-0">
                    <Icono nombre="landmark" tamano={20} />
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

              {modelosApi.length > 0 && (
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-stone-600">
                    O elige un modelo guardado en la API 3D-QR:
                  </label>
                  <select
                    value={modeloSeleccionadoApi}
                    onChange={(e) => setModeloSeleccionadoApi(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-800"
                  >
                    <option value="">Mantener modelo actual</option>
                    {modelosApi.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nombre} {m.tamano ? `(${m.tamano})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {tieneGlb ? (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-teal-900 bg-teal-50/80 px-2.5 py-1.5 rounded-lg border border-teal-200">
                  <span className="inline-flex items-center gap-1.5 font-medium truncate">
                    <Icono nombre="check" tamano={13} className="text-emerald-700" />
                    <span className="truncate">
                      {modeloSeleccionadoApi
                        ? "Maqueta seleccionada para sincronizar"
                        : itemQr3d?.model_filename &&
                            itemQr3d.model_filename !== "model.glb"
                          ? `Maqueta activa: ${itemQr3d.model_filename}`
                          : "Archivo .GLB cargado y listo"}
                    </span>
                  </span>
                  <button
                    type="button"
                    disabled={guardando}
                    onClick={quitarMaqueta3d}
                    className="inline-flex items-center gap-1 text-rose-700 hover:text-rose-900 underline font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    <Icono nombre="trash" tamano={12} />
                    <span>Quitar maqueta 3D</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
                  <span>
                    Sube el archivo <code>.glb</code> del atractivo o usa el soporte 3D estándar sin maqueta.
                  </span>
                  {itemQr3d?.id && (
                    <button
                      type="button"
                      disabled={guardando}
                      onClick={quitarMaqueta3d}
                      className="text-stone-600 hover:text-rose-700 underline font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Restablecer sin maqueta
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Fila 2: Validación de Visita y Redirección del QR */}
          <div className="space-y-2 rounded-2xl bg-[#f5f7f4] p-4 border border-stone-200/70">
            <label className="block text-xs font-bold text-teal-950">
              Validación y propósito del QR de visitas
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  {
                    id: "validacion_visita",
                    icono: "map-pin",
                    titulo: "Validación de visita + GPS (Recomendado)",
                    desc: "El QR valida la ubicación del visitante in situ y desbloquea su reseña verificada en Munay.",
                  },
                  {
                    id: "resena_verificada",
                    icono: "star",
                    titulo: "Ir directo a reseña (con validación de QR)",
                    desc: "Redirige al formulario de reseña verificada comprobando la presencia física del turista.",
                  },
                  {
                    id: "ficha_destino",
                    icono: "map",
                    titulo: "Ficha del atractivo en Munay",
                    desc: "Muestra la ficha turística oficial con horarios e historia del lugar.",
                  },
                  {
                    id: "personalizado",
                    icono: "link",
                    titulo: "Enlace personalizado",
                    desc: "Enlace web específico configurado manualmente por el administrador.",
                  },
                ] as const
              ).map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() =>
                    actualizar({ propositoQr3d: op.id as PropositoQr })
                  }
                  className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                    config.propositoQr3d === op.id
                      ? "border-teal-800 bg-white ring-2 ring-teal-800/20"
                      : "border-stone-200 bg-white/60 hover:bg-white"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
                    <Icono nombre={op.icono} tamano={14} className="text-teal-800" />
                    <span>{op.titulo}</span>
                  </span>
                  <span className="block text-[11px] text-stone-600 mt-1 leading-snug">
                    {op.desc}
                  </span>
                </button>
              ))}
            </div>

            {config.propositoQr3d === "personalizado" && (
              <div className="pt-2">
                <input
                  type="url"
                  value={config.enlaceQr3d}
                  onChange={(e) => actualizar({ enlaceQr3d: e.target.value })}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-mono text-stone-800"
                />
              </div>
            )}
          </div>

          {/* Fila 3: Estética, Iluminación y Estudio Visual 3D */}
          <div className="space-y-3 rounded-2xl bg-[#faf9f5] p-4 border border-stone-200/70">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
                  <Icono nombre="sun" tamano={14} className="text-amber-600" />
                  <span>Estética, Iluminación y Posición Solar (API 3D-QR)</span>
                </p>
                <p className="text-[11px] text-stone-600 mt-0.5">
                  Perfil activo:{" "}
                  <strong className="text-teal-950">
                    {etiquetaPresetVisor3D(presetActual)}
                  </strong>{" "}
                  · Azimut {Math.round(config.viewerConfig.sunAzimuth)}° · Elevación{" "}
                  {Math.round(config.viewerConfig.sunElevation)}° · Exposición{" "}
                  {config.viewerConfig.exposure.toFixed(2)}
                </p>
              </div>
              <button
                type="button"
                onClick={onAbrirEstudio}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl bg-[#174238] px-3.5 text-xs font-bold text-white hover:bg-[#23574a] cursor-pointer shadow-xs"
              >
                <Icono nombre="sliders" tamano={14} />
                <span>Abrir Estudio Visual 3D</span>
              </button>
            </div>

            <div className="grid gap-2 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
              {PRESETS_RESUMEN.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => aplicarPresetRapido(p.id)}
                  className={`rounded-xl border p-2 text-left transition-all cursor-pointer ${
                    presetActual === p.id
                      ? "border-teal-800 bg-teal-50 ring-1 ring-teal-800 text-teal-950 font-bold"
                      : "border-stone-200 bg-white hover:bg-stone-50 text-stone-700"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold">
                    <Icono nombre={p.icono} tamano={13} />
                    <span>{p.label}</span>
                  </span>
                  <span className="block text-[10px] text-stone-500 mt-0.5">
                    {p.sub}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Fila 3B: Parámetro de Imagen de Fondo para Vista de Visitantes (Munay) */}
          <div className="space-y-3 rounded-2xl bg-[#f4f7f5] p-4 border border-stone-200/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-bold text-teal-950">
                  <Icono nombre="camera" tamano={14} className="text-teal-800" />
                  <span>Imagen de fondo en pantalla de visitantes (Munay 3D)</span>
                </p>
                <p className="text-[11px] text-stone-600 mt-0.5">
                  Personaliza el escenario de fondo detrás de la experiencia 3D pública (<code>?fondo=...</code> o guardado por atractivo).
                </p>
              </div>
              <span className="rounded-full border border-teal-800/20 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-900">
                {fondoPreview.modo === "defecto"
                  ? "Por defecto: Galería Museo Munay"
                  : fondoPreview.modo === "destino"
                    ? "Foto oficial del atractivo"
                    : fondoPreview.modo === "personalizado"
                      ? "Imagen personalizada"
                      : "Solo color del Estudio"}
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {(
                [
                  {
                    id: "defecto",
                    titulo: "Escenario Munay 3D",
                    sub: "Por defecto · Resalta el 3D",
                    icono: "sparkles",
                  },
                  {
                    id: "destino",
                    titulo: "Foto del atractivo",
                    sub: "Usa la imagen principal",
                    icono: "landmark",
                  },
                  {
                    id: "personalizado",
                    titulo: "Imagen personalizada",
                    sub: "URL o archivo propio",
                    icono: "upload",
                  },
                  {
                    id: "solido",
                    titulo: "Solo color sólido",
                    sub: "Usa el color del Estudio",
                    icono: "palette",
                  },
                ] as const
              ).map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() =>
                    actualizar({
                      fondo3dModo: op.id,
                      ...(op.id === "defecto"
                        ? { fondo3dUrl: IMAGEN_FONDO_VISITANTES_DEFECTO }
                        : {}),
                    })
                  }
                  className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                    fondoPreview.modo === op.id
                      ? "border-teal-800 bg-white ring-2 ring-teal-800/20 text-teal-950"
                      : "border-stone-200 bg-white/70 hover:bg-white text-stone-700"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-xs font-bold">
                    <Icono nombre={op.icono} tamano={13} className="text-teal-800" />
                    <span>{op.titulo}</span>
                  </span>
                  <span className="block text-[10px] text-stone-500 mt-0.5">
                    {op.sub}
                  </span>
                </button>
              ))}
            </div>

            {fondoPreview.modo !== "solido" && (
              <div className="grid gap-4 lg:grid-cols-[180px_1fr] items-start pt-1">
                <div className="relative h-28 w-full overflow-hidden rounded-xl border border-stone-300 bg-[#091210] shadow-inner">
                  {fondoPreview.imagenUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={fondoPreview.imagenUrl}
                      alt="Vista previa del fondo 3D de visitantes"
                      className="size-full object-cover"
                    />
                  )}
                  <div
                    className="absolute inset-0"
                    style={{
                      backgroundColor: `rgba(6, 12, 10, ${(
                        fondoPreview.oscuridad / 100
                      ).toFixed(2)})`,
                    }}
                  />
                  <span className="absolute bottom-1.5 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    Vista previa
                  </span>
                </div>

                <div className="space-y-3 min-w-0">
                  <div className="space-y-1.5">
                    <span className="block text-[11px] font-semibold text-stone-700">
                      Galería rápida recomendada:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {FONDOS_GALERIA_MUNAY.map((item) => {
                        const activo =
                          (fondoPreview.imagenUrl || "") === item.url;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() =>
                              actualizar({
                                fondo3dModo:
                                  item.url === IMAGEN_FONDO_VISITANTES_DEFECTO
                                    ? "defecto"
                                    : "personalizado",
                                fondo3dUrl: item.url,
                              })
                            }
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              activo
                                ? "border-teal-800 bg-teal-950 text-white"
                                : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                            }`}
                          >
                            {item.titulo}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-stone-700">
                        URL o ruta de imagen de fondo
                      </label>
                      <input
                        type="text"
                        value={config.fondo3dUrl ?? IMAGEN_FONDO_VISITANTES_DEFECTO}
                        onChange={(e) =>
                          actualizar({
                            fondo3dModo: "personalizado",
                            fondo3dUrl: e.target.value,
                          })
                        }
                        placeholder="/fondos/escenario-visitantes-3d.jpg o https://..."
                        className="w-full rounded-xl border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-mono text-stone-800 focus:border-teal-800 focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold text-stone-700">
                        O subir imagen (JPG, PNG, WebP)
                      </label>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={subiendoFondo}
                        onChange={manejarSubidaFondo}
                        className="block w-full text-xs file:mr-2 file:py-1.5 file:px-2.5 file:rounded-lg file:border-0 file:text-[11px] file:font-semibold file:bg-teal-950 file:text-white hover:file:bg-teal-800 file:cursor-pointer"
                      />
                      {subiendoFondo && (
                        <span className="text-[11px] text-teal-800 font-medium">
                          Subiendo imagen de fondo…
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-stone-700">
                      <span className="font-semibold">
                        Contraste oscuro para resaltar el modelo 3D y QR
                      </span>
                      <span className="font-mono font-bold text-teal-900">
                        {fondoPreview.oscuridad}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={80}
                      step={2}
                      value={fondoPreview.oscuridad}
                      onChange={(e) =>
                        actualizar({
                          fondo3dOscuridad: Number(e.target.value),
                        })
                      }
                      className="w-full accent-teal-800 cursor-pointer"
                    />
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
                    estrategia3d: e.target.value as
                      | "one_time"
                      | "timed"
                      | "static",
                  })
                }
                className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800"
              >
                <option value="one_time">
                  Código QR descartable (Se renueva al escanear · Antifraude Munay)
                </option>
                <option value="timed">
                  Rotación automática periódica (Según la duración configurada)
                </option>
                <option value="static">
                  Código fijo institucional (Para soportes o tótems físicos impresos)
                </option>
              </select>
              <SelectorDuracionQr
                estrategia={config.estrategia3d}
                duracionSegundos={config.duracionQrSegundos}
                onChangeDuracion={(segundos) =>
                  actualizar({ duracionQrSegundos: segundos })
                }
              />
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
                <span className="font-semibold text-teal-950">
                  Verde Bosque Munay (#14312b)
                </span>
                <span className="text-[11px] text-stone-500 ml-auto">
                  Por defecto
                </span>
              </div>
              <p className="text-[11px] text-stone-500">
                Configurado automáticamente según la identidad visual de Munay.
              </p>
            </div>
          </div>

          {mensaje && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-900"
            >
              <Icono nombre="check-circle" tamano={14} />
              <span>{mensaje}</span>
            </p>
          )}
          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-800"
            >
              <Icono nombre="alert-triangle" tamano={14} />
              <span>{error}</span>
            </p>
          )}

          {/* Guardar y aplicar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              disabled={guardando}
              onClick={guardarYSincronizar}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#174238] px-5 text-xs font-bold text-white hover:bg-[#23574a] disabled:opacity-50 transition-all cursor-pointer shadow-xs"
            >
              <Icono nombre="save" tamano={14} />
              <span>
                {guardando
                  ? "Guardando y sincronizando…"
                  : "Guardar ajustes y sincronizar 3D"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                actualizar({
                  tituloQr3d: nombrePorDefecto,
                  propositoQr3d: "validacion_visita",
                  color3d: "#14312b",
                  estrategia3d: "one_time",
                  duracionQrSegundos: DURACION_QR_DEFECTO_SEG,
                  fondo3dModo: "defecto",
                  fondo3dUrl: IMAGEN_FONDO_VISITANTES_DEFECTO,
                  fondo3dOscuridad: OSCURIDAD_FONDO_DEFECTO,
                  viewerConfig: { ...PRESETS_VISOR_3D.auto },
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
