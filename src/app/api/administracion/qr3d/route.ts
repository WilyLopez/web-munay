import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { accesoPanel } from "@/features/administracion/acceso";
import { solicitarVisitas } from "@/features/visitas/api";
import type { ItemQr3D, SaludApiQr } from "@/features/visitas/servicio-api-qr3d";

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

/**
 * Valida que el usuario tenga acceso como administrador al destino solicitado
 */
async function validarAccesoDestino(slug: string) {
  const perfil = await accesoPanel();
  if (!perfil) return { autorizado: false as const, estado: 401, error: "Sesión no válida" };

  const respuesta = await solicitarVisitas<FichaResumenDestino>(
    `/destinos/administracion/${encodeURIComponent(slug)}/ficha`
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

/**
 * GET /api/administracion/qr3d?accion=salud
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
          { disponible: false, error: `Microservicio 3D respondió HTTP ${res.status}` },
          { status: 200 }
        );
      }
      const datos = (await res.json()) as SaludApiQr;
      return NextResponse.json({ disponible: datos.serviceActive ?? true, salud: datos });
    } catch {
      return NextResponse.json(
        { disponible: false, error: "Microservicio 3D (puerto 3100) no disponible" },
        { status: 200 }
      );
    }
  }

  if (accion === "estado" && slug) {
    const validacion = await validarAccesoDestino(slug);
    if (!validacion.autorizado) {
      return NextResponse.json({ error: validacion.error }, { status: validacion.estado });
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
      const slugNorm = slug.toLowerCase();
      const itemEncontrado =
        listado.items?.find((item) =>
          (item.target_url || "").toLowerCase().includes(slugNorm)
        ) || null;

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
          error: err instanceof Error ? err.message : "Error al conectar con la API 3D",
        },
        { status: 200 }
      );
    }
  }

  return NextResponse.json({ error: "Acción no soportada" }, { status: 400 });
}

/**
 * POST /api/administracion/qr3d
 * Soporta tanto JSON como multipart/form-data (con archivo de imagen o modelo GLB)
 * Persiste la configuración en Munay (api-munay) y sincroniza con el microservicio 3D si está disponible.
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
    let luzPreset = "auto";
    let sunAzimuth = -108;
    let sunElevation = 40;
    let sunIntensity = 1.55;
    let ambientIntensity = 0.18;
    let exposure = 0.96;
    let archivoSubido: File | null = null;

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
      luzPreset = String(form.get("luzPreset") || "auto");
      if (form.has("sunAzimuth")) sunAzimuth = Number(form.get("sunAzimuth"));
      if (form.has("sunElevation")) sunElevation = Number(form.get("sunElevation"));
      if (form.has("sunIntensity")) sunIntensity = Number(form.get("sunIntensity"));
      if (form.has("ambientIntensity")) ambientIntensity = Number(form.get("ambientIntensity"));
      if (form.has("exposure")) exposure = Number(form.get("exposure"));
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
        luzPreset?: string;
        sunAzimuth?: number;
        sunElevation?: number;
        sunIntensity?: number;
        ambientIntensity?: number;
        exposure?: number;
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
      if (body?.luzPreset) luzPreset = body.luzPreset;
      if (body?.sunAzimuth !== undefined) sunAzimuth = Number(body.sunAzimuth);
      if (body?.sunElevation !== undefined) sunElevation = Number(body.sunElevation);
      if (body?.sunIntensity !== undefined) sunIntensity = Number(body.sunIntensity);
      if (body?.ambientIntensity !== undefined) ambientIntensity = Number(body.ambientIntensity);
      if (body?.exposure !== undefined) exposure = Number(body.exposure);
    }

    if (!slug || !accion) {
      return NextResponse.json(
        { error: "Faltan parámetros obligatorios (slug, accion)" },
        { status: 400 }
      );
    }

    const validacion = await validarAccesoDestino(slug);
    if (!validacion.autorizado) {
      return NextResponse.json({ error: validacion.error }, { status: validacion.estado });
    }

    if (accion === "subir_archivo") {
      if (!archivoSubido) {
        return NextResponse.json(
          { error: "No se recibió ningún archivo." },
          { status: 400 }
        );
      }
      if (!/^[a-z0-9-]+$/i.test(slug)) {
        return NextResponse.json({ error: "Slug no válido" }, { status: 400 });
      }
      const ext = path.extname(archivoSubido.name).toLowerCase();
      if (![".glb", ".jpg", ".jpeg", ".png", ".webp"].includes(ext)) {
        return NextResponse.json(
          { error: "Formato no permitido. Usa .glb, .jpg, .png o .webp." },
          { status: 400 }
        );
      }
      if (archivoSubido.size > 25 * 1024 * 1024) {
        return NextResponse.json(
          { error: "El archivo supera los 25 MB." },
          { status: 400 }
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
      if (!qrId) {
        return NextResponse.json({ error: "Falta el identificador qrId" }, { status: 400 });
      }

      const resRotar = await fetch(`${URL_API_3D}/api/qr/${encodeURIComponent(qrId)}/rotate`, {
        method: "POST",
        headers: { "x-api-key": CLAVE_API_3D },
      }).catch(() => null);

      if (!resRotar || !resRotar.ok) {
        return NextResponse.json(
          { error: `Microservicio 3D no disponible para rotación` },
          { status: 502 }
        );
      }

      return NextResponse.json({ exito: true });
    }

    if (accion === "sincronizar") {
      // 1. Guardar configuración 3D y de enlace en api-munay (base de datos Prisma)
      await solicitarVisitas(
        `/visitas/administracion/${encodeURIComponent(slug)}/config-3d`,
        {
          tituloQr3d: nombre || null,
          propositoQr3d: propositoQr3d || null,
          enlaceQr3d: urlDestino || null,
          imagen3dUrl: imagen3dUrl || null,
          modelo3dUrl: modelo3dUrl || null,
          estilo3d: estilo3d || null,
          color3d: colorPrimary || "#14312b",
          estrategia3d: rotationStrategy || null,
          luzPreset: luzPreset || "auto",
          sunAzimuth: isNaN(sunAzimuth) ? -108 : sunAzimuth,
          sunElevation: isNaN(sunElevation) ? 40 : sunElevation,
          sunIntensity: isNaN(sunIntensity) ? 1.55 : sunIntensity,
          ambientIntensity: isNaN(ambientIntensity) ? 0.18 : ambientIntensity,
          exposure: isNaN(exposure) ? 0.96 : exposure,
        },
        { metodo: "PUT" }
      );

      revalidatePath("/destinos");
      revalidatePath(`/administracion/visitas`);
      revalidatePath(`/pantalla-qr`);

      // 2. Sincronizar con el microservicio 3D Fastify si está activo
      const formData = new FormData();
      formData.append("title", nombre || slug);
      formData.append(
        "target_url",
        urlDestino ||
          `http://localhost:3000/verificar-visita?destino=${encodeURIComponent(slug)}`
      );
      formData.append("rotation_strategy", rotationStrategy);
      formData.append("max_scans", rotationStrategy === "one_time" ? "1" : "0");
      formData.append("color_primary", colorPrimary);
      formData.append("color_secondary", colorSecondary);

      if (archivoSubido) {
        if (archivoSubido.name.toLowerCase().endsWith(".glb")) {
          formData.append("model", archivoSubido);
        } else {
          formData.append("image", archivoSubido);
        }
      }

      const resSync = await fetch(`${URL_API_3D}/api/qr`, {
        method: "POST",
        headers: { "x-api-key": CLAVE_API_3D },
        body: formData,
      }).catch(() => null);

      if (!resSync) {
        return NextResponse.json({
          exito: true,
          modoLocal: true,
          mensaje:
            "Configuración guardada en Munay (el microservicio externo 3D en puerto 3100 no está activo, se usa el renderizado Three.js nativo).",
        });
      }

      if (!resSync.ok) {
        return NextResponse.json({
          exito: true,
          modoLocal: true,
          mensaje: `Configuración guardada en Munay (aviso de API 3D: HTTP ${resSync.status}).`,
        });
      }

      const nuevoItem = (await resSync.json()) as ItemQr3D;
      return NextResponse.json({
        exito: true,
        item: nuevoItem,
        mensaje: "Configuración guardada y sincronizada con la API 3D.",
      });
    }

    return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error interno del servidor" },
      { status: 500 }
    );
  }
}
