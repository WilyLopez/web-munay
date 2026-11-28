import { NextRequest, NextResponse } from "next/server";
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

/**
 * Valida que el usuario tenga acceso como administrador al destino solicitado
 */
async function validarAccesoDestino(slug: string) {
  const perfil = await accesoPanel();
  if (!perfil) return { autorizado: false, estado: 401, error: "Sesión no válida" };

  if (perfil.rol === "SUPER_ADMIN") {
    return { autorizado: true, perfil };
  }

  // Si es ADMIN_DESTINO, validar que el slug pertenezca a sus destinos
  const respuesta = await solicitarVisitas<{ id: string }>(
    `/destinos/administracion/${encodeURIComponent(slug)}/ficha`
  );
  if (!respuesta.ok) {
    return {
      autorizado: false,
      estado: respuesta.estado === 404 ? 404 : 403,
      error: "No tienes permiso para administrar este atractivo turístico.",
    };
  }

  return { autorizado: true, perfil };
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
      // 1. Salud del microservicio
      const resSalud = await fetch(`${URL_API_3D}/health`, {
        method: "GET",
        headers: { "x-api-key": CLAVE_API_3D },
        cache: "no-store",
      }).catch(() => null);

      if (!resSalud || !resSalud.ok) {
        return NextResponse.json({
          disponible: false,
          conectado: false,
          error: "Microservicio 3D fuera de línea",
        });
      }

      // 2. Buscar si existe un QR para este destino
      const resListado = await fetch(`${URL_API_3D}/api/qr`, {
        method: "GET",
        headers: { "x-api-key": CLAVE_API_3D },
        cache: "no-store",
      });

      if (!resListado.ok) {
        return NextResponse.json({
          disponible: true,
          conectado: true,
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
        item: itemEncontrado,
      });
    } catch (err) {
      return NextResponse.json(
        { disponible: false, error: err instanceof Error ? err.message : "Error al conectar con la API 3D" },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ error: "Acción no soportada" }, { status: 400 });
}

/**
 * POST /api/administracion/qr3d
 * Body: { accion: "sincronizar" | "rotar", slug, ... }
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      accion: string;
      slug: string;
      nombre?: string;
      urlDestino?: string;
      qrId?: string;
      rotation_strategy?: "static" | "one_time" | "timed" | "dynamic";
      color_primary?: string;
      color_secondary?: string;
    };

    if (!body?.slug || !body?.accion) {
      return NextResponse.json(
        { error: "Faltan parámetros obligatorios (slug, accion)" },
        { status: 400 }
      );
    }

    const validacion = await validarAccesoDestino(body.slug);
    if (!validacion.autorizado) {
      return NextResponse.json({ error: validacion.error }, { status: validacion.estado });
    }

    if (body.accion === "rotar") {
      if (!body.qrId) {
        return NextResponse.json({ error: "Falta el identificador qrId" }, { status: 400 });
      }

      const resRotar = await fetch(`${URL_API_3D}/api/qr/${encodeURIComponent(body.qrId)}/rotate`, {
        method: "POST",
        headers: { "x-api-key": CLAVE_API_3D },
      });

      if (!resRotar.ok) {
        return NextResponse.json(
          { error: `Fallo al rotar código en la API 3D: HTTP ${resRotar.status}` },
          { status: 502 }
        );
      }

      return NextResponse.json({ exito: true });
    }

    if (body.accion === "sincronizar") {
      const formData = new FormData();
      formData.append("title", body.nombre || body.slug);
      formData.append(
        "target_url",
        body.urlDestino ||
          `http://localhost:3000/verificar-visita?destino=${encodeURIComponent(body.slug)}`
      );
      formData.append("rotation_strategy", body.rotation_strategy || "one_time");
      formData.append("max_scans", "1");
      formData.append("color_primary", body.color_primary || "#14312b");
      formData.append("color_secondary", body.color_secondary || "#fdfcf7");

      const resSync = await fetch(`${URL_API_3D}/api/qr`, {
        method: "POST",
        headers: { "x-api-key": CLAVE_API_3D },
        body: formData,
      });

      if (!resSync.ok) {
        return NextResponse.json(
          { error: `Error en la API 3D al registrar QR: HTTP ${resSync.status}` },
          { status: 502 }
        );
      }

      const nuevoItem = (await resSync.json()) as ItemQr3D;
      return NextResponse.json({ exito: true, item: nuevoItem });
    }

    return NextResponse.json({ error: "Acción no reconocida" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Error interno del servidor" },
      { status: 500 }
    );
  }
}
