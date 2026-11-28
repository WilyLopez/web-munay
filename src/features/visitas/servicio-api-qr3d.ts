/**
 * Servicio de integración cliente con la API 3D-QR de Munay
 * Conecta con el microservicio Fastify (puerto 3100 por defecto)
 * para sincronizar QRs 3D interactivos, modelos GLB y enlaces desechables.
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
  title: string;
  target_url: string;
  scan_url?: string;
  viewUrl?: string;
  rotation_strategy?: "static" | "one_time" | "timed" | "dynamic";
  scan_count?: number;
  max_scans?: number;
  is_active?: boolean;
  color_primary?: string;
  color_secondary?: string;
  model_filename?: string;
  created_at?: string;
  updated_at?: string;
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
 * Lista todos los QRs 3D registrados en la API
 */
export async function listarQrs3D(): Promise<ItemQr3D[]> {
  try {
    const res = await fetch(`${URL_BASE_API_QR3D}/api/qr`, {
      method: "GET",
      headers: {
        "x-api-key": API_KEY_QR3D,
      },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const data = (await res.json()) as RespuestaListadoQr3D;
    return data.items || [];
  } catch {
    return [];
  }
}

/**
 * Busca si existe un QR 3D para un destino específico de Munay
 */
export async function obtenerQr3DPorDestino(
  slugDestino: string,
  nombreDestino: string
): Promise<ItemQr3D | null> {
  const items = await listarQrs3D();
  if (!items.length) return null;

  // Comparar por slug en target_url o coincidencia en el título
  const slugNorm = slugDestino.toLowerCase().trim();
  const nombreNorm = nombreDestino.toLowerCase().trim();

  const encontrado = items.find((item) => {
    const targetNorm = (item.target_url || "").toLowerCase();
    const tituloNorm = (item.title || "").toLowerCase();
    return (
      targetNorm.includes(slugNorm) ||
      tituloNorm.includes(nombreNorm) ||
      nombreNorm.includes(tituloNorm)
    );
  });

  return encontrado || null;
}

/**
 * Sincroniza o crea el QR 3D asociado a un destino de Munay
 */
export async function asegurarQr3DParaDestino(
  slugDestino: string,
  nombreDestino: string,
  urlVerificacionMunay: string
): Promise<ItemQr3D | null> {
  try {
    // 1. Verificar si ya existe
    const existente = await obtenerQr3DPorDestino(slugDestino, nombreDestino);
    if (existente) {
      // Si la URL destino cambió o no apunta a Munay, actualizar
      if (
        existente.target_url !== urlVerificacionMunay &&
        urlVerificacionMunay
      ) {
        try {
          await fetch(`${URL_BASE_API_QR3D}/api/qr/${existente.id}/link`, {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              "x-api-key": API_KEY_QR3D,
            },
            body: JSON.stringify({
              target_url: urlVerificacionMunay,
            }),
          });
          existente.target_url = urlVerificacionMunay;
        } catch {
          // Ignorar fallo no bloqueante
        }
      }
      return existente;
    }

    // 2. Si no existe, crear un nuevo QR 3D interactivo en la API
    const formData = new FormData();
    formData.append("title", nombreDestino);
    formData.append(
      "target_url",
      urlVerificacionMunay || `http://localhost:3000/verificar-visita?destino=${encodeURIComponent(slugDestino)}`
    );
    formData.append("rotation_strategy", "one_time"); // desechable por escaneo
    formData.append("max_scans", "1");
    formData.append("color_primary", "#14312b"); // Verde institucional Munay
    formData.append("color_secondary", "#fdfcf7"); // Fondo crema suave

    const res = await fetch(`${URL_BASE_API_QR3D}/api/qr`, {
      method: "POST",
      headers: {
        "x-api-key": API_KEY_QR3D,
      },
      body: formData,
    });

    if (!res.ok) {
      return null;
    }

    const nuevo = (await res.json()) as ItemQr3D;
    return nuevo;
  } catch {
    return null;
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
  if (item.view_token) return `${URL_BASE_API_QR3D}/view/${item.view_token}`;
  return `${URL_BASE_API_QR3D}/view/${item.id}`;
}

/**
 * Construye la URL de la imagen PNG directa del QR generado por la API 3D
 */
export function construirUrlPngQr3D(qrId: string): string {
  return `${URL_BASE_API_QR3D}/api/qr/${qrId}/image`;
}
