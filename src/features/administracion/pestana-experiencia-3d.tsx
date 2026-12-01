"use client";

import { useEffect, useState, useTransition } from "react";
import { createClient } from "@supabase/supabase-js";
import { obtenerConfiguracionSupabase } from "@/features/autenticacion/supabase/configuracion";
import { Icono } from "@/features/ui/iconos";
import { VisorQr3D } from "@/features/visitas/visor-qr-3d";
import { SelectorDuracionQr } from "@/features/visitas/panel-config-qr3d";
import { normalizarDuracionQrSegundos } from "@/features/visitas/config-visor-3d";
import { prepararSubidaDestino } from "./ficha-operativa";
import type { ItemQr3D } from "@/features/visitas/servicio-api-qr3d";

interface PropsPestanaExperiencia3D {
  slug: string;
  nombre: string;
  destinoId: string;
  informacion?: Record<string, unknown>;
  onGuardado?: (mensaje: string) => void;
}

export function PestanaExperiencia3D({
  slug,
  nombre,
  destinoId,
  informacion,
  onGuardado,
}: PropsPestanaExperiencia3D) {
  const [isPending, startTransition] = useTransition();

  // Estados de conexión con el microservicio 3D
  const [cargandoApi, setCargandoApi] = useState(true);
  const [apiConectada, setApiConectada] = useState(false);
  const [itemQr, setItemQr] = useState<ItemQr3D | null>(null);

  // Estados de configuración visual y 3D
  const [modo, setModo] = useState<"procedural" | "modelo_personalizado">(
    informacion?.modelo3dUrl ? "modelo_personalizado" : "procedural"
  );
  const [modeloGlbUrl, setModeloGlbUrl] = useState<string>(
    typeof informacion?.modelo3dUrl === "string" ? informacion.modelo3dUrl : ""
  );
  const [colorPrimario, setColorPrimario] = useState<string>(
    typeof informacion?.color3d === "string" ? informacion.color3d : "#14312b"
  );
  const [estrategiaRotacion, setEstrategiaRotacion] = useState<
    "one_time" | "timed" | "static"
  >(
    (informacion?.estrategia3d as "one_time" | "timed" | "static") || "one_time"
  );
  const [duracionQrSegundos, setDuracionQrSegundos] = useState<number>(() =>
    normalizarDuracionQrSegundos(informacion?.duracionQrSegundos)
  );

  // Subida de archivos .glb
  const [subiendoGlb, setSubiendoGlb] = useState(false);
  const [errorSubida, setErrorSubida] = useState("");
  const [mensajeEstado, setMensajeEstado] = useState("");
  const [versionModelo, setVersionModelo] = useState(0);

  // Cargar estado inicial de la API 3D vía Proxy Server-Side
  useEffect(() => {
    let cancelado = false;
    async function consultarEstado() {
      setCargandoApi(true);
      try {
        const res = await fetch(
          `/api/administracion/qr3d?accion=estado&slug=${encodeURIComponent(slug)}`,
          { cache: "no-store" }
        );
        if (cancelado) return;
        if (res.ok) {
          const datos = await res.json();
          setApiConectada(datos.conectado ?? false);
          if (datos.item) {
            setItemQr(datos.item);
          }
        } else {
          setApiConectada(false);
        }
      } catch {
        if (!cancelado) setApiConectada(false);
      } finally {
        if (!cancelado) setCargandoApi(false);
      }
    }
    void consultarEstado();
    return () => {
      cancelado = true;
    };
  }, [slug]);

  // Manejar subida de archivo .glb a Supabase Storage
  async function manejarArchivoGlb(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;

    if (!archivo.name.toLowerCase().endsWith(".glb")) {
      setErrorSubida("Selecciona un archivo 3D en formato binario (.glb).");
      return;
    }

    if (archivo.size > 20 * 1024 * 1024) {
      setErrorSubida("El modelo 3D supera el límite de 20 MB recomendado para móviles.");
      return;
    }

    setErrorSubida("");
    setSubiendoGlb(true);

    try {
      let urlFinal = "";
      const preparacion = await prepararSubidaDestino(
        destinoId,
        "model/gltf-binary"
      );
      if (!preparacion.error && preparacion.token && preparacion.url && preparacion.archivo) {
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
            .uploadToSignedUrl(preparacion.archivo, preparacion.token, archivo, {
              contentType: "model/gltf-binary",
              cacheControl: "86400",
            });
          if (!errorStorage) {
            urlFinal = preparacion.url;
          }
        } catch {
          // Respaldo servidor BFF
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

      setModeloGlbUrl(urlFinal);
      setModo("modelo_personalizado");
      setMensajeEstado("Modelo 3D (.glb) subido correctamente.");
    } catch (err) {
      setErrorSubida(
        err instanceof Error ? err.message : "Error al subir el modelo 3D"
      );
    } finally {
      setSubiendoGlb(false);
    }
  }

  // Sincronizar con el microservicio 3D Fastify
  async function sincronizarConApi3D() {
    setMensajeEstado("");
    startTransition(async () => {
      try {
        const urlMunay =
          typeof window !== "undefined"
            ? `${window.location.origin}/verificar-visita?destino=${encodeURIComponent(slug)}`
            : "";

        const res = await fetch("/api/administracion/qr3d", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accion: "sincronizar",
            slug,
            nombre,
            urlDestino: urlMunay,
            rotation_strategy: estrategiaRotacion,
            duracionQrSegundos,
            rotation_interval_seconds:
              estrategiaRotacion === "static" ? 0 : duracionQrSegundos,
            color_primary: colorPrimario,
          }),
        });

        const datos = await res.json();
        if (!res.ok || datos.error) {
          throw new Error(datos.error || "Error al sincronizar con la API 3D.");
        }

        setItemQr(datos.item);
        setVersionModelo((v) => v + 1);
        setApiConectada(true);
        setMensajeEstado("QR y experiencia 3D sincronizados con el microservicio.");
      } catch (err) {
        setMensajeEstado(
          err instanceof Error
            ? `Error: ${err.message}`
            : "No se pudo conectar con el microservicio 3D."
        );
      }
    });
  }

  async function quitarMaqueta3DAhora() {
    startTransition(async () => {
      try {
        const urlMunay =
          typeof window !== "undefined"
            ? `${window.location.origin}/verificar-visita?destino=${encodeURIComponent(slug)}`
            : "";

        const res = await fetch("/api/administracion/qr3d", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accion: "quitar_modelo",
            slug,
            qrId: itemQr?.id,
            nombre,
            urlDestino: urlMunay,
            rotation_strategy: estrategiaRotacion,
            duracionQrSegundos,
            rotation_interval_seconds:
              estrategiaRotacion === "static" ? 0 : duracionQrSegundos,
            color_primary: colorPrimario,
          }),
        });
        const datos = await res.json();
        if (!res.ok || datos.error) {
          throw new Error(datos.error || "No se pudo quitar la maqueta 3D.");
        }
        setModeloGlbUrl("");
        setModo("procedural");
        if (datos.item) setItemQr(datos.item);
        setVersionModelo((v) => v + 1);
        setMensajeEstado("Maqueta 3D retirada. El visor usa el soporte estándar sin maqueta.");
      } catch (err) {
        setMensajeEstado(
          err instanceof Error
            ? `Error: ${err.message}`
            : "No se pudo quitar la maqueta 3D."
        );
      }
    });
  }

  // Forzar rotación de QR en la API 3D
  async function rotarQr3DAhora() {
    if (!itemQr?.id) return;
    startTransition(async () => {
      try {
        const res = await fetch("/api/administracion/qr3d", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            accion: "rotar",
            slug,
            qrId: itemQr.id,
          }),
        });
        const datos = await res.json();
        if (!res.ok || datos.error) throw new Error(datos.error);
        setMensajeEstado("Nuevo código 3D generado inmediatamente.");
      } catch (err) {
        setMensajeEstado(
          err instanceof Error ? `Error: ${err.message}` : "Error al rotar código."
        );
      }
    });
  }

  return (
    <div className="space-y-6">
      {/* Encabezado y Estado de la API 3D */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200/80 bg-stone-50/80 p-4">
        <div>
          <h2 className="text-lg font-bold text-teal-950">
            Experiencia 3D y Tótem Digital
          </h2>
          <p className="text-xs text-stone-600 mt-0.5">
            Configura la exhibición tridimensional interactiva y la estrategia de rotación del QR para {nombre}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-block size-2.5 rounded-full ${
              apiConectada ? "bg-emerald-500" : "bg-amber-400"
            }`}
          />
          <span className="text-xs font-semibold text-stone-700">
            {cargandoApi
              ? "Comprobando microservicio 3D…"
              : apiConectada
              ? "Microservicio 3D (:3100) en línea"
              : "Modo Three.js local activo"}
          </span>
        </div>
      </section>

      {/* Grid Principal: Previsualizador en Vivo y Controles */}
      <div className="grid gap-6 lg:grid-cols-12 items-start">
        {/* Columna Izquierda: Previsualizador Three.js en Tiempo Real */}
        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-3xl border border-stone-200 bg-white p-4 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 mb-2">
              Vista previa en tiempo real
            </h3>
            <div className="relative flex justify-center py-2">
              <VisorQr3D
                urlVisita={`munay:visita:demo-${slug}`}
                nombreDestino={nombre}
                slugDestino={slug}
                qrId3d={itemQr?.id ?? null}
                claveRecarga={`${itemQr?.updated_at ?? ""}-${versionModelo}`}
                modeloGlbUrl={modo === "modelo_personalizado" ? modeloGlbUrl : null}
                estiloInicial={modo === "modelo_personalizado" ? "modelo_personalizado" : "bloques"}
                permitirSelectorEstilo={false}
              />
            </div>
            <p className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-stone-500">
              <Icono nombre="lightbulb" tamano={13} className="shrink-0 text-amber-600" />
              <span>Arrastra para orbitar en 3D. Haz clic en el botón inferior para simular la vista cenital de escaneo.</span>
            </p>
          </div>

          {/* Acciones de la API 3D */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPending}
              onClick={sincronizarConApi3D}
              className="flex-1 min-h-10 rounded-xl bg-teal-950 px-4 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 transition-all cursor-pointer shadow-xs"
            >
              {isPending ? "Sincronizando…" : "Sincronizar con API 3D"}
            </button>
            {itemQr?.id && (
              <button
                type="button"
                disabled={isPending}
                onClick={rotarQr3DAhora}
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50 transition-all cursor-pointer"
                title="Genera un nuevo código desechable de inmediato"
              >
                <Icono nombre="refresh" tamano={14} />
                <span>Forzar rotación</span>
              </button>
            )}
          </div>
        </div>

        {/* Columna Derecha: Parámetros del Atractivo */}
        <div className="lg:col-span-7 space-y-5">
          {/* Selector de Modalidad 3D */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-teal-950">Modalidad Tridimensional</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label
                className={`flex flex-col p-3.5 rounded-xl border cursor-pointer transition-all ${
                  modo === "procedural"
                    ? "border-teal-800 bg-teal-50/60 ring-2 ring-teal-800/20"
                    : "border-stone-200 bg-stone-50/50 hover:bg-stone-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="modo_3d"
                    checked={modo === "procedural"}
                    onChange={() => setModo("procedural")}
                    className="accent-teal-800"
                  />
                  <span className="font-semibold text-xs text-teal-950">
                    Procedural Mochica
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-600">
                  Estructuras escalonadas y huacas de adobe que se nivelan en vista cenital formando el código QR escaneable.
                </p>
              </label>

              <label
                className={`flex flex-col p-3.5 rounded-xl border cursor-pointer transition-all ${
                  modo === "modelo_personalizado"
                    ? "border-teal-800 bg-teal-50/60 ring-2 ring-teal-800/20"
                    : "border-stone-200 bg-stone-50/50 hover:bg-stone-50"
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="modo_3d"
                    checked={modo === "modelo_personalizado"}
                    onChange={() => setModo("modelo_personalizado")}
                    className="accent-teal-800"
                  />
                  <span className="font-semibold text-xs text-teal-950">
                    Modelo 3D Oficial (.glb)
                  </span>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-stone-600">
                  Carga una réplica digital 3D (escaneo de huaca, pieza de museo o monumento) que se desvanece suavemente para escanear.
                </p>
              </label>
            </div>

            {/* Subida o enlace de archivo .glb */}
            {modo === "modelo_personalizado" && (
              <div className="rounded-xl border border-dashed border-teal-800/40 bg-teal-50/30 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-teal-950">
                    Archivo de modelo 3D (.glb)
                  </span>
                  <div className="flex items-center gap-2">
                    {(modeloGlbUrl ||
                      (itemQr?.model_filename &&
                        itemQr.model_filename !== "model.glb")) && (
                      <>
                        <span className="text-[11px] font-mono text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                          Cargado
                        </span>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={quitarMaqueta3DAhora}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 underline hover:text-rose-900 cursor-pointer disabled:opacity-50"
                        >
                          <Icono nombre="trash" tamano={12} />
                          <span>Quitar maqueta 3D</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="file"
                    accept=".glb"
                    disabled={subiendoGlb}
                    onChange={manejarArchivoGlb}
                    className="text-xs file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-teal-950 file:text-white hover:file:bg-teal-800 file:cursor-pointer"
                  />
                  {subiendoGlb && (
                    <span className="text-xs text-stone-500 self-center">
                      Subiendo modelo…
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] text-stone-600">
                    O ingresa la URL HTTPS de tu archivo .glb:
                  </label>
                  <input
                    type="url"
                    value={modeloGlbUrl}
                    onChange={(e) => setModeloGlbUrl(e.target.value)}
                    placeholder="https://.../mi-modelo.glb"
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs text-stone-800 font-mono"
                  />
                </div>

                {errorSubida && (
                  <p className="text-xs text-rose-600 font-semibold">{errorSubida}</p>
                )}
              </div>
            )}
          </div>

          {/* Configuración de Rotación y Seguridad */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-4">
            <h3 className="text-sm font-bold text-teal-950">Estrategia de Rotación del QR</h3>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                {
                  id: "one_time",
                  titulo: "Desechable",
                  sub: "Se renueva tras cada visitante (Anti-fraude)",
                },
                {
                  id: "timed",
                  titulo: "Programada",
                  sub: "Rotación automática según duración",
                },
                {
                  id: "static",
                  titulo: "Fija",
                  sub: "Ideal para impresiones y tótems estáticos",
                },
              ].map((est) => (
                <button
                  key={est.id}
                  type="button"
                  onClick={() => setEstrategiaRotacion(est.id as "one_time" | "timed" | "static")}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    estrategiaRotacion === est.id
                      ? "border-teal-800 bg-teal-50/70 ring-1 ring-teal-800"
                      : "border-stone-200 hover:bg-stone-50"
                  }`}
                >
                  <span className="block text-xs font-bold text-teal-950">
                    {est.titulo}
                  </span>
                  <span className="block text-[11px] text-stone-500 mt-0.5">
                    {est.sub}
                  </span>
                </button>
              ))}
            </div>
            <SelectorDuracionQr
              estrategia={estrategiaRotacion}
              duracionSegundos={duracionQrSegundos}
              onChangeDuracion={setDuracionQrSegundos}
            />
          </div>

          {/* Paleta de Color Institucional */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-teal-950">Paleta de Color Institucional</h3>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { hex: "#14312b", nombre: "Verde Munay" },
                { hex: "#7c341d", nombre: "Adobe Mochica" },
                { hex: "#3e4c5b", nombre: "Piedra Huaca" },
                { hex: "#b88328", nombre: "Oro Ceremonial" },
              ].map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setColorPrimario(c.hex)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                    colorPrimario === c.hex
                      ? "border-teal-900 bg-stone-100 ring-2 ring-teal-900/20"
                      : "border-stone-200 hover:bg-stone-50"
                  }`}
                >
                  <span
                    className="size-3.5 rounded-full border border-black/10"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span>{c.nombre}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Notificaciones y Mensajes de Estado */}
          {mensajeEstado && (
            <div className="rounded-xl bg-teal-50 border border-teal-200 p-3 text-xs font-semibold text-teal-950">
              {mensajeEstado}
            </div>
          )}

          {/* Botón de Guardado Definitivo en la Ficha del Atractivo */}
          <div className="pt-2">
            <p className="text-xs text-stone-500 mb-2">
              Al guardar, los parámetros 3D se aplicarán tanto en la pantalla pública del atractivo como en los tótems interactivos de los visitantes.
            </p>
            <button
              type="button"
              disabled={isPending}
              onClick={async () => {
                await sincronizarConApi3D();
                if (onGuardado) {
                  onGuardado("Preferencias de experiencia 3D guardadas y sincronizadas.");
                }
              }}
              className="w-full sm:w-auto inline-flex min-h-11 items-center justify-center rounded-xl bg-[#174238] px-6 text-sm font-semibold text-white hover:bg-[#23574a] transition-all cursor-pointer shadow-xs disabled:opacity-60"
            >
              {isPending ? "Guardando…" : "Guardar configuración 3D"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
