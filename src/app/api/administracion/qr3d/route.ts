import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { accesoPanel } from "@/features/administracion/acceso";
import { solicitarVisitas } from "@/features/visitas/api";
import {
  DURACION_QR_MIN_SEG,
  normalizarDuracionQrSegundos,
  normalizarViewerConfig,
  OSCURIDAD_FONDO_DEFECTO,
  sanitizarUrlImagenFondo,
  type ModoFondoVisitantes3D,
  type ViewerConfig3D,
} from "@/features/visitas/config-visor-3d";
import type {
  ItemQr3D,
  ModeloCatalogo3D,
  SaludApiQr,
} from "@/features/visitas/servicio-api-qr3d";

const URL_API_3D =
  process.env.QR_3D_API_URL ||
  process.env.NEXT_PUBLIC_QR_3D_API_URL ||
  "http://localhost:3100";

const CLAVE_API_3D =
  process.env.QR_3D_API_KEY ||
  process.env.NEXT_PUBLIC_QR_3D_API_KEY ||
  "tk_live_demo_123456789";

type FichaResumenDestino = {
  id: string;
  nombre: string;
  slug: string;
  imagenUrl?: string | null;
  informacion?: Record<string, unknown> | null;
  actualizadoEn?: string;
};

async function validarAccesoDestino(slug: string) {
  const perfil = await accesoPanel();
  if (!perfil)
    return { autorizado: false as const, estado: 401, error: "Sesión no válida" };

  const respuesta = await solicitarVisitas<FichaResumenDestino>(
    `/destinos/administracion/${encodeURIComponent(slug)}/ficha`,
  );
  if (!respuesta.ok && perfil.rol !== "SUPER_ADMIN") {
    return {
      autorizado: false as const,
      estado: respuesta.estado === 404 ? 404 : 403,
      error: "No tienes permiso para administrar este atractivo turístico.",
    };
  }

  return {
    autorizado: true as const,
    perfil,
    destino: respuesta.ok ? respuesta.datos : null,
  };
}

function normalizarTextoComparacion(valor: string): string {
  return valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function buscarItemParaDestino(
  items: ItemQr3D[],
  slug: string,
  nombreDestino?: string,
  qrIdGuardado?: string,
): ItemQr3D | null {
  if (!items.length) return null;
  if (qrIdGuardado) {
    const porId = items.find((i) => i.id === qrIdGuardado);
    if (porId) return porId;
  }

  const slugNorm = slug.toLowerCase();
  const porSlug = items.find((item) =>
    (item.target_url || "").toLowerCase().includes(slugNorm),
  );
  if (porSlug) return porSlug;

  if (nombreDestino) {
    const nomNorm = normalizarTextoComparacion(nombreDestino);
    const porNombre = items.find((item) => {
      const tNorm = normalizarTextoComparacion(item.title || "");
      return tNorm && (tNorm === nomNorm || tNorm.includes(nomNorm) || nomNorm.includes(tNorm));
    });
    if (porNombre) return porNombre;
  }

  return null;
}

async function leerArchivoGlbDesdeUrlLocal(
  modeloUrl: string,
): Promise<{ buffer: Buffer; filename: string } | null> {
  try {
    if (modeloUrl.startsWith("/api/visitas/3d-archivo/")) {
      const partes = modeloUrl.replace("/api/visitas/3d-archivo/", "").split("/");
      if (partes.length === 2) {
        const slugDir = decodeURIComponent(partes[0]);
        const archivo = decodeURIComponent(partes[1]);
        if (/^[a-z0-9-]+$/i.test(slugDir) && /^[\w.-]+$/i.test(archivo)) {
          const ruta = path.join(process.cwd(), ".munay-3d-uploads", slugDir, archivo);
          const buffer = await readFile(ruta);
          return { buffer, filename: archivo };
        }
      }
    } else if (/^https?:\/\//i.test(modeloUrl)) {
      const res = await fetch(modeloUrl, { signal: AbortSignal.timeout(12000) });
      if (res.ok) {
        const ab = await res.arrayBuffer();
        if (ab.byteLength > 0 && ab.byteLength <= 25 * 1024 * 1024) {
          const nombre = path.basename(new URL(modeloUrl).pathname) || "modelo.glb";
          return {
            buffer: Buffer.from(ab),
            filename: nombre.endsWith(".glb") ? nombre : `${nombre}.glb`,
          };
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * GET /api/administracion/qr3d?accion=salud
 * GET /api/administracion/qr3d?accion=modelos
 * GET /api/administracion/qr3d?accion=estado&slug=tucume
 */
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const accion = searchParams.get("accion") || "salud";
  const slug = searchParams.get("slug");

  if (accion === "salud") {
    try {
      const res = await fetch(`${URL_API_3D}/health`, {
        method: "GET",
        headers: { "x-api-key": CLAVE_API_3D },
        cache: "no-store",
      });
      if (!res.ok) {
        return NextResponse.json(
          {
            disponible: false,
            error: `Microservicio 3D respondió HTTP ${res.status}`,
          },
          { status: 200 },
        );
      }
      const datos = (await res.json()) as SaludApiQr;
      return NextResponse.json({
        disponible: datos.serviceActive ?? true,
        salud: datos,
      });
    } catch {
      return NextResponse.json(
        {
          disponible: false,
          error: "Microservicio 3D (puerto 3100) no disponible",
        },
        { status: 200 },
      );
    }
  }

  if (accion === "modelos") {
    const perfil = await accesoPanel();
    if (!perfil) {
      return NextResponse.json({ error: "Sesión no válida" }, { status: 401 });
    }
    try {
      const [resCatalogo, resArchivos] = await Promise.all([
        fetch(`${URL_API_3D}/api/models`, {
          headers: { "x-api-key": CLAVE_API_3D },
          cache: "no-store",
        }).catch(() => null),
        fetch(`${URL_API_3D}/api/files?kind=model`, {
          headers: { "x-api-key": CLAVE_API_3D },
          cache: "no-store",
        }).catch(() => null),
      ]);

      const modelos: ModeloCatalogo3D[] = [];
      const vistos = new Set<string>();

      if (resCatalogo?.ok) {
        const data = (await resCatalogo.json()) as {
          models?: Array<{
            id: string;
            filename: string;
            name: string;
            description?: string;
            sizeFormatted?: string;
          }>;
        };
        for (const m of data.models || []) {
          vistos.add(m.filename);
          modelos.push({
            id: `preset:${m.filename}`,
            origen: "catalogo",
            nombre: m.name || m.filename,
            descripcion: m.description,
            filename: m.filename,
            tamano: m.sizeFormatted,
            modelPreset: m.filename,
          });
        }
      }

      if (resArchivos?.ok) {
        const data = (await resArchivos.json()) as {
          files?: Array<{
            id: string;
            filename: string;
            size_bytes?: number;
          }>;
        };
        for (const f of data.files || []) {
          if (vistos.has(f.filename) && f.filename === "museo_tumbas_reales_sipan.glb") {
            continue;
          }
          const kb = f.size_bytes ? `${(f.size_bytes / 1024).toFixed(1)} KB` : undefined;
          modelos.push({
            id: `file:${f.id}`,
            origen: "archivo_guardado",
            nombre: f.filename.replace(/\.glb$/i, "").replace(/[_-]+/g, " "),
            filename: f.filename,
            tamano: kb,
            savedModelId: f.id,
          });
        }
      }

      return NextResponse.json({ disponible: true, modelos });
    } catch {
      return NextResponse.json({ disponible: false, modelos: [] });
    }
  }

  if (accion === "estado" && slug) {
    const validacion = await validarAccesoDestino(slug);
    if (!validacion.autorizado) {
      return NextResponse.json(
        { error: validacion.error },
        { status: validacion.estado },
      );
    }

    try {
      const resSalud = await fetch(`${URL_API_3D}/health`, {
        method: "GET",
        headers: { "x-api-key": CLAVE_API_3D },
        cache: "no-store",
      }).catch(() => null);

      if (!resSalud || !resSalud.ok) {
        return NextResponse.json({
          disponible: false,
          conectado: false,
          destino: validacion.destino,
          item: null,
        });
      }

      const info = (validacion.destino?.informacion || {}) as Record<
        string,
        unknown
      >;
      const qrIdGuardado =
        typeof info.qrId3d === "string" ? info.qrId3d : undefined;

      if (qrIdGuardado) {
        const resDetalle = await fetch(
          `${URL_API_3D}/api/qr/${encodeURIComponent(qrIdGuardado)}`,
          {
            method: "GET",
            headers: { "x-api-key": CLAVE_API_3D },
            cache: "no-store",
          },
        ).catch(() => null);

        if (resDetalle?.ok) {
          const itemDetalle = (await resDetalle.json()) as ItemQr3D;
          return NextResponse.json({
            disponible: true,
            conectado: true,
            destino: validacion.destino,
            item: itemDetalle,
          });
        }
      }

      const resListado = await fetch(`${URL_API_3D}/api/qr`, {
        method: "GET",
        headers: { "x-api-key": CLAVE_API_3D },
        cache: "no-store",
      }).catch(() => null);

      if (!resListado || !resListado.ok) {
        return NextResponse.json({
          disponible: true,
          conectado: true,
          destino: validacion.destino,
          item: null,
        });
      }

      const listado = (await resListado.json()) as { items?: ItemQr3D[] };
      let itemEncontrado = buscarItemParaDestino(
        listado.items || [],
        slug,
        validacion.destino?.nombre,
        qrIdGuardado,
      );

      // Si aún no existe QR 3D para este destino, crearlo automáticamente una sola vez
      if (!itemEncontrado && validacion.destino) {
        const origin = request.nextUrl.origin || "http://localhost:3000";
        const enlaceDefecto = `${origin}/verificar-visita?destino=${encodeURIComponent(slug)}`;
        const form = new FormData();
        form.append("title", validacion.destino.nombre || slug);
        form.append("target_url", enlaceDefecto);
        form.append("rotation_strategy", "one_time");
        form.append("max_scans", "1");
        form.append("color_primary", "#14312b");
        form.append("color_secondary", "#fdfcf7");
        if (info.viewerConfig3d && typeof info.viewerConfig3d === "object") {
          form.append("viewer_config", JSON.stringify(info.viewerConfig3d));
        }

        const resCrear = await fetch(`${URL_API_3D}/api/qr`, {
          method: "POST",
          headers: { "x-api-key": CLAVE_API_3D },
          body: form,
        }).catch(() => null);

        if (resCrear?.ok) {
          const creado = (await resCrear.json()) as { qr?: ItemQr3D } & ItemQr3D;
          itemEncontrado = creado.qr || creado;
        }
      }

      if (itemEncontrado?.id && itemEncontrado.id !== qrIdGuardado) {
        await solicitarVisitas(
          `/visitas/administracion/${encodeURIComponent(slug)}/config-3d`,
          { qrId3d: itemEncontrado.id },
          { metodo: "PUT" },
        ).catch(() => null);
      }

      return NextResponse.json({
        disponible: true,
        conectado: true,
        destino: validacion.destino,
        item: itemEncontrado,
      });
    } catch (err) {
      return NextResponse.json(
        {
          disponible: false,
          conectado: false,
          destino: validacion.destino,
          error:
            err instanceof Error
              ? err.message
              : "Error al conectar con la API 3D",
        },
        { status: 200 },
      );
    }
  }

  return NextResponse.json({ error: "Acción no soportada" }, { status: 400 });
}

/**
 * POST /api/administracion/qr3d
 * Acciones: subir_archivo | rotar | guardar_estilo | sincronizar
 */
export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let accion = "";
    let slug = "";
    let nombre = "";
    let urlDestino = "";
    let qrId = "";
    let rotationStrategy = "one_time";
    let colorPrimary = "#14312b";
    let colorSecondary = "#fdfcf7";
    let estilo3d = "";
    let propositoQr3d = "";
    let imagen3dUrl = "";
    let modelo3dUrl = "";
    let fondo3dModo: ModoFondoVisitantes3D | undefined = undefined;
    let fondo3dUrl: string | undefined = undefined;
    let fondo3dOscuridad: number | undefined = undefined;
    let duracionQrSegundos: number | undefined = undefined;
    let savedModelId = "";
    let modelPreset = "";
    let removeModel = false;
    let viewerConfigRaw: unknown = undefined;
    let archivoSubido: File | null = null;

    const normalizarModoFondo = (val: unknown): ModoFondoVisitantes3D | undefined => {
      if (val === "defecto" || val === "destino" || val === "personalizado" || val === "solido") {
        return val;
      }
      return undefined;
    };

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      accion = String(form.get("accion") || "sincronizar");
      slug = String(form.get("slug") || "");
      nombre = String(form.get("nombre") || form.get("title") || "");
      urlDestino = String(form.get("urlDestino") || form.get("target_url") || "");
      qrId = String(form.get("qrId") || "");
      rotationStrategy = String(form.get("rotation_strategy") || "one_time");
      colorPrimary = String(form.get("color_primary") || "#14312b");
      colorSecondary = String(form.get("color_secondary") || "#fdfcf7");
      estilo3d = String(form.get("estilo3d") || "");
      propositoQr3d = String(form.get("propositoQr3d") || "");
      imagen3dUrl = String(form.get("imagen3dUrl") || "");
      modelo3dUrl = String(form.get("modelo3dUrl") || "");
      fondo3dModo = normalizarModoFondo(form.get("fondo3dModo"));
      if (form.has("fondo3dUrl")) {
        fondo3dUrl = String(form.get("fondo3dUrl") || "");
      }
      if (form.has("fondo3dOscuridad")) {
        const osc = Number(form.get("fondo3dOscuridad"));
        if (Number.isFinite(osc)) {
          fondo3dOscuridad = Math.max(0, Math.min(85, Math.round(osc)));
        }
      }
      if (
        form.has("duracionQrSegundos") ||
        form.has("rotation_interval_seconds")
      ) {
        const dur = Number(
          form.get("duracionQrSegundos") ?? form.get("rotation_interval_seconds"),
        );
        if (Number.isFinite(dur) && dur >= DURACION_QR_MIN_SEG) {
          duracionQrSegundos = normalizarDuracionQrSegundos(dur);
        }
      }
      savedModelId = String(form.get("saved_model_id") || "");
      modelPreset = String(form.get("model_preset") || "");
      removeModel = ["true", "1", "on"].includes(
        String(form.get("remove_model") || "").toLowerCase(),
      );
      const vcStr = form.get("viewer_config");
      if (typeof vcStr === "string" && vcStr.trim()) {
        try {
          viewerConfigRaw = JSON.parse(vcStr);
        } catch {
          viewerConfigRaw = undefined;
        }
      }
      const archivo = form.get("archivo") || form.get("image") || form.get("file");
      if (archivo instanceof File && archivo.size > 0) {
        archivoSubido = archivo;
      }
    } else {
      const body = (await request.json()) as {
        accion: string;
        slug: string;
        nombre?: string;
        urlDestino?: string;
        qrId?: string;
        rotation_strategy?: "static" | "one_time" | "timed" | "dynamic";
        color_primary?: string;
        color_secondary?: string;
        estilo3d?: string;
        propositoQr3d?: string;
        imagen3dUrl?: string;
        modelo3dUrl?: string;
        fondo3dModo?: string;
        fondo3dUrl?: string | null;
        fondo3dOscuridad?: number;
        duracionQrSegundos?: number;
        rotation_interval_seconds?: number;
        saved_model_id?: string;
        model_preset?: string;
        remove_model?: boolean;
        viewer_config?: Partial<ViewerConfig3D>;
        viewerConfig?: Partial<ViewerConfig3D>;
      };
      accion = body?.accion || "";
      slug = body?.slug || "";
      nombre = body?.nombre || "";
      urlDestino = body?.urlDestino || "";
      qrId = body?.qrId || "";
      rotationStrategy = body?.rotation_strategy || "one_time";
      colorPrimary = body?.color_primary || "#14312b";
      colorSecondary = body?.color_secondary || "#fdfcf7";
      estilo3d = body?.estilo3d || "";
      propositoQr3d = body?.propositoQr3d || "";
      imagen3dUrl = body?.imagen3dUrl || "";
      modelo3dUrl = body?.modelo3dUrl || "";
      fondo3dModo = normalizarModoFondo(body?.fondo3dModo);
      if (body?.fondo3dUrl !== undefined) {
        fondo3dUrl = body.fondo3dUrl || "";
      }
      if (body?.fondo3dOscuridad !== undefined) {
        const osc = Number(body.fondo3dOscuridad);
        if (Number.isFinite(osc)) {
          fondo3dOscuridad = Math.max(0, Math.min(85, Math.round(osc)));
        }
      }
      const rawDur =
        body?.duracionQrSegundos ?? body?.rotation_interval_seconds;
      if (rawDur !== undefined) {
        const dur = Number(rawDur);
        if (Number.isFinite(dur) && dur >= DURACION_QR_MIN_SEG) {
          duracionQrSegundos = normalizarDuracionQrSegundos(dur);
        }
      }
      savedModelId = body?.saved_model_id || "";
      modelPreset = body?.model_preset || "";
      removeModel = body?.remove_model === true;
      viewerConfigRaw = body?.viewer_config ?? body?.viewerConfig;
    }

    const fondo3dUrlSanitizada =
      fondo3dUrl !== undefined ? sanitizarUrlImagenFondo(fondo3dUrl) : undefined;

    if (!slug || !accion) {
      return NextResponse.json(
        { error: "Faltan parámetros obligatorios (slug, accion)" },
        { status: 400 },
      );
    }

    const validacion = await validarAccesoDestino(slug);
    if (!validacion.autorizado) {
      return NextResponse.json(
        { error: validacion.error },
        { status: validacion.estado },
      );
    }

    const infoDestino = (validacion.destino?.informacion || {}) as Record<
      string,
      unknown
    >;
    const qrIdExistente =
      qrId ||
      (typeof infoDestino.qrId3d === "string" ? infoDestino.qrId3d : "");

    if (accion === "subir_archivo") {
      if (!archivoSubido) {
        return NextResponse.json(
          { error: "No se recibió ningún archivo." },
          { status: 400 },
        );
      }
      if (!/^[a-z0-9-]+$/i.test(slug)) {
        return NextResponse.json({ error: "Slug no válido" }, { status: 400 });
      }
      const ext = path.extname(archivoSubido.name).toLowerCase();
      if (![".glb", ".jpg", ".jpeg", ".png", ".webp"].includes(ext)) {
        return NextResponse.json(
          { error: "Formato no permitido. Usa .glb, .jpg, .png o .webp." },
          { status: 400 },
        );
      }
      if (archivoSubido.size > 25 * 1024 * 1024) {
        return NextResponse.json(
          { error: "El archivo supera los 25 MB." },
          { status: 400 },
        );
      }

      const nombreSeguro = `${crypto.randomUUID()}${ext}`;
      const carpeta = path.join(process.cwd(), ".munay-3d-uploads", slug);
      await mkdir(carpeta, { recursive: true });
      const buffer = Buffer.from(await archivoSubido.arrayBuffer());
      await writeFile(path.join(carpeta, nombreSeguro), buffer);

      const urlPublica = `/api/visitas/3d-archivo/${encodeURIComponent(slug)}/${encodeURIComponent(nombreSeguro)}`;
      return NextResponse.json({ exito: true, url: urlPublica });
    }

    if (accion === "rotar") {
      if (!qrIdExistente) {
        return NextResponse.json(
          { error: "Falta el identificador qrId" },
          { status: 400 },
        );
      }

      const resRotar = await fetch(
        `${URL_API_3D}/api/qr/${encodeURIComponent(qrIdExistente)}/rotate`,
        {
          method: "POST",
          headers: { "x-api-key": CLAVE_API_3D },
        },
      ).catch(() => null);

      if (!resRotar || !resRotar.ok) {
        return NextResponse.json(
          { error: "Microservicio 3D no disponible para rotación" },
          { status: 502 },
        );
      }

      return NextResponse.json({ exito: true });
    }

    if (accion === "guardar_estilo") {
      const cfgNormalizada = normalizarViewerConfig(
        viewerConfigRaw && typeof viewerConfigRaw === "object"
          ? (viewerConfigRaw as Record<string, unknown>)
          : undefined,
      );

      await solicitarVisitas(
        `/visitas/administracion/${encodeURIComponent(slug)}/config-3d`,
        {
          ...(qrIdExistente ? { qrId3d: qrIdExistente } : {}),
          ...(fondo3dModo !== undefined ? { fondo3dModo } : {}),
          ...(fondo3dUrl !== undefined ? { fondo3dUrl: fondo3dUrlSanitizada || null } : {}),
          ...(fondo3dOscuridad !== undefined
            ? { fondo3dOscuridad }
            : fondo3dModo !== undefined && infoDestino.fondo3dOscuridad === undefined
              ? { fondo3dOscuridad: OSCURIDAD_FONDO_DEFECTO }
              : {}),
          viewerConfig3d: cfgNormalizada,
          luzPreset:
            cfgNormalizada.mode === "auto" ? "auto" : cfgNormalizada.preset,
          sunAzimuth: cfgNormalizada.sunAzimuth,
          sunElevation: cfgNormalizada.sunElevation,
          sunIntensity: cfgNormalizada.sunIntensity,
          ambientIntensity: cfgNormalizada.ambientIntensity,
          exposure: cfgNormalizada.exposure,
        },
        { metodo: "PUT" },
      );

      revalidatePath("/destinos");
      revalidatePath("/administracion/visitas");
      revalidatePath("/pantalla-qr");

      let itemActualizado: ItemQr3D | null = null;
      if (qrIdExistente) {
        const resPut = await fetch(
          `${URL_API_3D}/api/qr/${encodeURIComponent(qrIdExistente)}`,
          {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              "x-api-key": CLAVE_API_3D,
            },
            body: JSON.stringify({ viewer_config: cfgNormalizada }),
          },
        ).catch(() => null);

        if (resPut?.ok) {
          const data = (await resPut.json()) as { qr?: ItemQr3D } & ItemQr3D;
          itemActualizado = data.qr || data;
        }
      }

      return NextResponse.json({
        exito: true,
        viewerConfig: cfgNormalizada,
        item: itemActualizado,
        mensaje: itemActualizado
          ? "Estilo visual guardado y sincronizado con la API 3D."
          : "Estilo visual guardado en Munay.",
      });
    }

    if (accion === "sincronizar" || accion === "quitar_modelo") {
      const quiereQuitarModelo =
        accion === "quitar_modelo" || removeModel;
      const tieneNuevoModelo = Boolean(
        savedModelId ||
          modelPreset ||
          (archivoSubido && archivoSubido.name.toLowerCase().endsWith(".glb")) ||
          modelo3dUrl,
      );
      const cfgNormalizada =
        viewerConfigRaw !== undefined
          ? normalizarViewerConfig(
              viewerConfigRaw && typeof viewerConfigRaw === "object"
                ? (viewerConfigRaw as Record<string, unknown>)
                : undefined,
            )
          : infoDestino.viewerConfig3d &&
              typeof infoDestino.viewerConfig3d === "object"
            ? normalizarViewerConfig(
                infoDestino.viewerConfig3d as Record<string, unknown>,
              )
            : normalizarViewerConfig(undefined, {
                luzPreset:
                  typeof infoDestino.luzPreset === "string"
                    ? infoDestino.luzPreset
                    : undefined,
                sunAzimuth:
                  typeof infoDestino.sunAzimuth === "number"
                    ? infoDestino.sunAzimuth
                    : undefined,
                sunElevation:
                  typeof infoDestino.sunElevation === "number"
                    ? infoDestino.sunElevation
                    : undefined,
                sunIntensity:
                  typeof infoDestino.sunIntensity === "number"
                    ? infoDestino.sunIntensity
                    : undefined,
                ambientIntensity:
                  typeof infoDestino.ambientIntensity === "number"
                    ? infoDestino.ambientIntensity
                    : undefined,
                exposure:
                  typeof infoDestino.exposure === "number"
                    ? infoDestino.exposure
                    : undefined,
              });

      // 1. Guardar configuración en api-munay
      await solicitarVisitas(
        `/visitas/administracion/${encodeURIComponent(slug)}/config-3d`,
        quiereQuitarModelo
          ? {
              ...(qrIdExistente ? { qrId3d: qrIdExistente } : {}),
              modelo3dUrl: null,
              sinMaqueta3d: true,
              estilo3d: "bloques",
              viewerConfig3d: cfgNormalizada,
            }
          : {
              ...(qrIdExistente ? { qrId3d: qrIdExistente } : {}),
              tituloQr3d: nombre || null,
              propositoQr3d: propositoQr3d || null,
              enlaceQr3d: urlDestino || null,
              imagen3dUrl: imagen3dUrl || null,
              modelo3dUrl: modelo3dUrl || null,
              ...(fondo3dModo !== undefined ? { fondo3dModo } : {}),
              ...(fondo3dUrl !== undefined
                ? { fondo3dUrl: fondo3dUrlSanitizada || null }
                : {}),
              ...(fondo3dOscuridad !== undefined ? { fondo3dOscuridad } : {}),
              ...(tieneNuevoModelo ? { sinMaqueta3d: false } : {}),
              estilo3d: estilo3d || null,
              color3d: colorPrimary || "#14312b",
              estrategia3d: rotationStrategy || null,
              ...(duracionQrSegundos !== undefined
                ? { duracionQrSegundos }
                : {}),
              viewerConfig3d: cfgNormalizada,
              luzPreset:
                cfgNormalizada.mode === "auto" ? "auto" : cfgNormalizada.preset,
              sunAzimuth: cfgNormalizada.sunAzimuth,
              sunElevation: cfgNormalizada.sunElevation,
              sunIntensity: cfgNormalizada.sunIntensity,
              ambientIntensity: cfgNormalizada.ambientIntensity,
              exposure: cfgNormalizada.exposure,
            },
        { metodo: "PUT" },
      );

      revalidatePath("/destinos");
      revalidatePath("/administracion/visitas");
      revalidatePath("/pantalla-qr");

      // 2. Resolver QR existente en api-3Dqr para actualizar (PUT) en vez de duplicar
      let targetQrId = qrIdExistente;
      let targetItemActual: ItemQr3D | null = null;
      const resListado = await fetch(`${URL_API_3D}/api/qr`, {
        method: "GET",
        headers: { "x-api-key": CLAVE_API_3D },
        cache: "no-store",
      }).catch(() => null);

      if (resListado?.ok) {
        const listado = (await resListado.json()) as { items?: ItemQr3D[] };
        const encontrado = buscarItemParaDestino(
          listado.items || [],
          slug,
          validacion.destino?.nombre || nombre,
          qrIdExistente,
        );
        if (encontrado) {
          targetQrId = encontrado.id;
          targetItemActual = encontrado;
        }
      }

      const origin = request.nextUrl.origin || "http://localhost:3000";
      const formData = new FormData();
      formData.append(
        "title",
        nombre ||
          (typeof infoDestino.tituloQr3d === "string" ? infoDestino.tituloQr3d : "") ||
          validacion.destino?.nombre ||
          slug,
      );
      formData.append(
        "target_url",
        urlDestino ||
          targetItemActual?.target_url ||
          `${origin}/verificar-visita?destino=${encodeURIComponent(slug)}`,
      );
      const duracionEfectivaSeg =
        duracionQrSegundos ??
        normalizarDuracionQrSegundos(infoDestino.duracionQrSegundos);
      formData.append("rotation_strategy", rotationStrategy);
      formData.append("max_scans", rotationStrategy === "one_time" ? "1" : "0");
      formData.append(
        "rotation_interval_seconds",
        rotationStrategy === "static" || rotationStrategy === "continuous"
          ? "0"
          : String(duracionEfectivaSeg),
      );
      formData.append("color_primary", colorPrimary);
      formData.append("color_secondary", colorSecondary);
      formData.append("viewer_config", JSON.stringify(cfgNormalizada));

      if (quiereQuitarModelo) {
        formData.append("remove_model", "true");
      } else if (savedModelId) {
        formData.append("saved_model_id", savedModelId);
      } else if (modelPreset) {
        formData.append("model_preset", modelPreset);
      } else if (archivoSubido) {
        if (archivoSubido.name.toLowerCase().endsWith(".glb")) {
          formData.append("model", archivoSubido);
        } else {
          formData.append("image", archivoSubido);
        }
      } else if (
        modelo3dUrl &&
        modelo3dUrl !== infoDestino.modelo3dUrl
      ) {
        const archivoLeido = await leerArchivoGlbDesdeUrlLocal(modelo3dUrl);
        if (archivoLeido) {
          formData.append(
            "model",
            new Blob([new Uint8Array(archivoLeido.buffer)], {
              type: "model/gltf-binary",
            }),
            archivoLeido.filename,
          );
        }
      }

      const endpointSync = targetQrId
        ? `${URL_API_3D}/api/qr/${encodeURIComponent(targetQrId)}`
        : `${URL_API_3D}/api/qr`;
      const metodoSync = targetQrId ? "PUT" : "POST";

      const resSync = await fetch(endpointSync, {
        method: metodoSync,
        headers: { "x-api-key": CLAVE_API_3D },
        body: formData,
      }).catch(() => null);

      if (!resSync) {
        return NextResponse.json({
          exito: true,
          modoLocal: true,
          viewerConfig: cfgNormalizada,
          modeloRetirado: quiereQuitarModelo,
          mensaje: quiereQuitarModelo
            ? "Maqueta 3D retirada en Munay (el microservicio 3D en puerto 3100 no está activo)."
            : "Configuración guardada en Munay (el microservicio 3D en puerto 3100 no está activo).",
        });
      }

      if (!resSync.ok) {
        return NextResponse.json({
          exito: true,
          modoLocal: true,
          viewerConfig: cfgNormalizada,
          modeloRetirado: quiereQuitarModelo,
          mensaje: `Configuración guardada en Munay (aviso de API 3D: HTTP ${resSync.status}).`,
        });
      }

      const respuestaApi = (await resSync.json()) as {
        qr?: ItemQr3D;
      } & ItemQr3D;
      const itemFinal = respuestaApi.qr || respuestaApi;

      if (itemFinal?.id && itemFinal.id !== infoDestino.qrId3d) {
        await solicitarVisitas(
          `/visitas/administracion/${encodeURIComponent(slug)}/config-3d`,
          { qrId3d: itemFinal.id },
          { metodo: "PUT" },
        ).catch(() => null);
      }

      return NextResponse.json({
        exito: true,
        item: itemFinal,
        viewerConfig: cfgNormalizada,
        modeloRetirado: quiereQuitarModelo,
        mensaje: quiereQuitarModelo
          ? "Maqueta 3D retirada. El visor ahora usa el soporte 3D estándar sin maqueta."
          : "Configuración guardada y sincronizada con la API 3D.",
      });
    }

    return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Error interno del servidor",
      },
      { status: 500 },
    );
  }
}
