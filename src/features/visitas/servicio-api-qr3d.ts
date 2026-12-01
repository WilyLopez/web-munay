import type { ViewerConfig3D } from "./config-visor-3d";

/**
 * Servicio de integración cliente con la API 3D-QR de Munay
 * Conecta con el microservicio Fastify (puerto 3100 por defecto)
 * para sincronizar QRs 3D interactivos, modelos GLB y estilos visuales.
 */

export const URL_BASE_API_QR3D =
  typeof window !== "undefined"
    ? process.env.NEXT_PUBLIC_QR_3D_API_URL || "http://localhost:3100"
    : process.env.NEXT_PUBLIC_QR_3D_API_URL || "http://localhost:3100";

export const API_KEY_QR3D =
  process.env.NEXT_PUBLIC_QR_3D_API_KEY || "tk_live_demo_123456789";

export interface ItemQr3D {
  id: string;
  tenant_id?: string;
  view_token?: string;
  viewToken?: string;
  title: string;
  target_url: string;
  scan_url?: string;
  viewUrl?: string;
  modelUrl?: string;
  imageUrl?: string;
  rotation_strategy?: "static" | "one_time" | "timed" | "dynamic";
  scan_count?: number;
  max_scans?: number;
  is_active?: boolean;
  color_primary?: string;
  color_secondary?: string;
  model_filename?: string;
  viewerConfig?: Partial<ViewerConfig3D>;
  created_at?: string;
  updated_at?: string;
}

export interface ModeloCatalogo3D {
  id: string;
  origen: "catalogo" | "archivo_guardado";
  nombre: string;
  descripcion?: string;
  filename: string;
  tamano?: string;
  modelPreset?: string;
  savedModelId?: string;
}

export interface RespuestaListadoQr3D {
  summary: {
    totalQrs: number;
    totalScans: number;
    dailyScans: number;
    dailyUniqueVisitors: number;
    todayDate: string;
  };
  items: ItemQr3D[];
}

export interface SaludApiQr {
  status: string;
  serviceActive: boolean;
  databaseReady: boolean;
  storageMode?: string;
  timestamp: string;
}

/**
 * Consulta la disponibilidad de la API 3D-QR
 */
export async function verificarSaludApiQr3D(): Promise<{
  disponible: boolean;
  salud?: SaludApiQr;
  error?: string;
}> {
  try {
    const res = await fetch(`${URL_BASE_API_QR3D}/health`, {
      method: "GET",
      cache: "no-store",
    });
    if (!res.ok) {
      return { disponible: false, error: `HTTP ${res.status}` };
    }
    const salud = (await res.json()) as SaludApiQr;
    return { disponible: salud.serviceActive ?? true, salud };
  } catch (err) {
    return {
      disponible: false,
      error: err instanceof Error ? err.message : "Error de conexión",
    };
  }
}

/**
 * Obtiene el estado sincronizado del QR 3D de un destino a través del BFF seguro de Munay
 */
export async function obtenerEstadoQr3dAdmin(slug: string): Promise<{
  disponible: boolean;
  conectado: boolean;
  item: ItemQr3D | null;
}> {
  try {
    const res = await fetch(
      `/api/administracion/qr3d?accion=estado&slug=${encodeURIComponent(slug)}`,
      { cache: "no-store" },
    );
    if (!res.ok) {
      return { disponible: false, conectado: false, item: null };
    }
    const datos = (await res.json()) as {
      disponible?: boolean;
      conectado?: boolean;
      item?: ItemQr3D | null;
    };
    return {
      disponible: Boolean(datos.disponible),
      conectado: Boolean(datos.conectado),
      item: datos.item || null,
    };
  } catch {
    return { disponible: false, conectado: false, item: null };
  }
}

/**
 * Lista modelos 3D disponibles en la API 3D-QR (integrados + archivos guardados)
 */
export async function listarModelosApi3D(): Promise<ModeloCatalogo3D[]> {
  try {
    const res = await fetch(`/api/administracion/qr3d?accion=modelos`, {
      cache: "no-store",
    });
    if (!res.ok) return [];
    const datos = (await res.json()) as { modelos?: ModeloCatalogo3D[] };
    return datos.modelos || [];
  } catch {
    return [];
  }
}

/**
 * Rota manualmente el QR 3D activo para invalidar el código actual
 */
export async function forzarRotacionQr3D(qrId: string): Promise<boolean> {
  try {
    const res = await fetch(`${URL_BASE_API_QR3D}/api/qr/${qrId}/rotate`, {
      method: "POST",
      headers: {
        "x-api-key": API_KEY_QR3D,
      },
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Construye la URL de vista pública unificada (3D + QR)
 */
export function construirUrlVistaPublica3D(item: ItemQr3D): string {
  if (item.viewUrl) return item.viewUrl;
  const token = item.viewToken || item.view_token;
  if (token) return `${URL_BASE_API_QR3D}/view/${token}`;
  return `${URL_BASE_API_QR3D}/view/${item.id}`;
}

/**
 * Construye la URL de la imagen PNG directa del QR generado por la API 3D
 */
export function construirUrlPngQr3D(qrId: string): string {
  return `${URL_BASE_API_QR3D}/api/qr/${qrId}/image`;
}
