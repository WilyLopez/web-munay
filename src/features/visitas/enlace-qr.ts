const codigoVisita =
  /^munay:visita:([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/;
const identificador = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const slugDestino = /^[a-z0-9]+(?:-+[a-z0-9]+)*$/;
const rutaVisita = "/verificar-visita";

export function rutaEscanerVisita(destino?: string, id?: string) {
  const parametros = new URLSearchParams();
  if (id && identificador.test(id)) parametros.set("codigo", id);
  if (destino && destino.length <= 160 && slugDestino.test(destino))
    parametros.set("destino", destino);
  return parametros.size ? `${rutaVisita}?${parametros}` : rutaVisita;
}

export function rutaQrVisita(id: string) {
  return identificador.test(id) ? rutaEscanerVisita(undefined, id) : null;
}

export function codigoQrVisita(id: string | undefined) {
  return id && identificador.test(id) ? `munay:visita:${id}` : null;
}

export function generarEnlaceQr(valor: string, origen: string) {
  const id = codigoVisita.exec(valor)?.[1];
  const ruta = id && rutaQrVisita(id);
  return ruta ? new URL(ruta, origen).href : valor;
}

/**
 * Lectura flexible e infalible de códigos QR de Munay
 * Soporta formato canónico "munay:visita:<uuid>", UUIDs puros,
 * y URLs completas o relativas en cualquier host, puerto o dominio.
 */
export function leerCodigoQr(valor: string, _origen?: string): string | null {
  if (!valor) return null;
  const texto = valor.trim();

  // 1. Formato canónico munay:visita:<uuid>
  if (codigoVisita.test(texto)) return texto;

  // 2. UUID puro sin prefijo
  if (identificador.test(texto)) return `munay:visita:${texto}`;

  // 3. URLs completas o relativas
  try {
    const url = URL.canParse(texto)
      ? new URL(texto)
      : URL.canParse(texto, "http://localhost")
        ? new URL(texto, "http://localhost")
        : null;

    if (url) {
      // Caso ruta /verificar-visita con ?codigo=...
      if (
        url.pathname === "/verificar-visita" ||
        url.pathname.endsWith("/verificar-visita")
      ) {
        const codigoParam = url.searchParams.get("codigo");
        if (codigoParam) {
          if (codigoVisita.test(codigoParam)) return codigoParam;
          if (identificador.test(codigoParam))
            return `munay:visita:${codigoParam}`;
        }
      }

      // Parámetro código genérico
      const codigoGenerico =
        url.searchParams.get("codigo") || url.searchParams.get("code");
      if (codigoGenerico && identificador.test(codigoGenerico)) {
        return `munay:visita:${codigoGenerico}`;
      }
    }
  } catch {
    // URL no parseable
  }

  return null;
}

export type ResultadoLecturaQr =
  | { tipo: "codigo"; codigo: string; destino?: string }
  | { tipo: "destino"; destino: string }
  | { tipo: "scan_3d"; urlScan: string; destino?: string }
  | { tipo: "invalido"; mensaje: string };

/**
 * Resuelve asíncronamente una lectura de cámara que pueda provenir
 * de Munay directo, de una URL externa o de la API 3D-QR (/scan/...).
 */
export async function resolverLecturaQrCamara(
  valor: string
): Promise<ResultadoLecturaQr> {
  const codigo = leerCodigoQr(valor);
  if (codigo) {
    let destinoExtraido: string | undefined;
    try {
      if (URL.canParse(valor)) {
        const url = new URL(valor);
        const d = url.searchParams.get("destino");
        if (d && slugDestino.test(d)) destinoExtraido = d;
      }
    } catch {
      // Ignorar
    }
    return { tipo: "codigo", codigo, destino: destinoExtraido };
  }

  const texto = valor.trim();

  // Enlace de escaneo de la API 3D-QR (/scan/:qrId...)
  if (texto.includes("/scan/")) {
    try {
      const res = await fetch(texto, {
        method: "GET",
        headers: { Accept: "application/json, text/html" },
        cache: "no-store",
      });

      const urlFinal = res.url;
      const codigoRedirigido = leerCodigoQr(urlFinal);
      if (codigoRedirigido) {
        let destino: string | undefined;
        try {
          const u = new URL(urlFinal);
          const d = u.searchParams.get("destino");
          if (d && slugDestino.test(d)) destino = d;
        } catch {
          // Ignorar
        }
        return { tipo: "codigo", codigo: codigoRedirigido, destino };
      }

      const textoHtml = await res.text();
      if (
        textoHtml.includes("Expirado") ||
        textoHtml.includes("Ya Utilizado") ||
        textoHtml.includes("hourglass")
      ) {
        return {
          tipo: "invalido",
          mensaje:
            "Este código QR desechable ya fue escaneado o ha expirado. Observa la pantalla para ver el código nuevo.",
        };
      }
    } catch {
      return {
        tipo: "scan_3d",
        urlScan: texto,
      };
    }
  }

  // URL con destino pero sin código
  try {
    if (URL.canParse(texto)) {
      const u = new URL(texto);
      const d = u.searchParams.get("destino");
      if (d && slugDestino.test(d)) {
        return { tipo: "destino", destino: d };
      }
    }
  } catch {
    // Ignorar
  }

  return {
    tipo: "invalido",
    mensaje:
      "Este código no es un QR de visita de Munay. Escanea el que muestra el encargado.",
  };
}

export function regresoQrVisita(valor: string) {
  if (valor === rutaVisita) return rutaVisita;
  if (!valor.startsWith(`${rutaVisita}?`) || valor.length > 260) return null;
  const parametros = new URLSearchParams(valor.slice(rutaVisita.length + 1));
  const ruta = rutaEscanerVisita(
    parametros.get("destino") ?? undefined,
    parametros.get("codigo") ?? undefined,
  );
  return ruta === valor ? ruta : null;
}

export function ingresoParaVisita(destino?: string, codigo?: string) {
  const id = codigo && codigoVisita.exec(codigo)?.[1];
  return `/ingresar?${new URLSearchParams({ aviso: "sesion", volver: rutaEscanerVisita(destino, id || undefined) })}`;
}
