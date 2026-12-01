import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  nombreCookieSesion,
  obtenerConfiguracionSupabase,
  opcionesCookies,
} from "./configuracion";

export async function crearSupabaseServidor() {
  const almacen = await cookies();
  const { url, clave } = obtenerConfiguracionSupabase();

  return createServerClient(url, clave, {
    cookieOptions: opcionesCookies,
    cookies: {
      getAll: () => almacen.getAll(),
      setAll: (cambios) => {
        try {
          for (const { name, value, options } of cambios) {
            almacen.set(name, value, options);
          }
        } catch {
          return;
        }
      },
    },
  });
}

export async function obtenerTokenServidor(): Promise<string | undefined> {
  const almacen = await cookies();
  const tieneCookiesAuth = almacen.getAll().some(
    (c) =>
      c.name === nombreCookieSesion ||
      c.name.startsWith(`${nombreCookieSesion}.`) ||
      c.name.startsWith(`${nombreCookieSesion}-`) ||
      c.name.startsWith("sb-") ||
      c.name.includes("auth-token"),
  );
  if (!tieneCookiesAuth) return undefined;
  try {
    const supabase = await crearSupabaseServidor();
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token;
  } catch {
    return undefined;
  }
}

export async function borrarCookiesSesion() {
  const almacen = await cookies();

  for (const { name } of almacen.getAll()) {
    if (
      name === nombreCookieSesion ||
      name.startsWith(`${nombreCookieSesion}.`) ||
      name.startsWith(`${nombreCookieSesion}-`)
    ) {
      almacen.delete(name);
    }
  }
}
