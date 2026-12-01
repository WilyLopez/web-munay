"use server";

import { revalidatePath } from "next/cache";
import { solicitarVisitas } from "@/features/visitas/api";

export async function actualizarPerfilVisitante(
  _estado: { ok: boolean; mensaje: string },
  datos: FormData,
) {
  const entrada = datos.get("nombreCompleto");
  const nombreCompleto =
    typeof entrada === "string"
      ? entrada.trim().replace(/\s+/g, " ")
      : "";
  if (
    nombreCompleto.length < 2 ||
    nombreCompleto.length > 120 ||
    !/\p{L}/u.test(nombreCompleto) ||
    /[\p{C}]/u.test(nombreCompleto)
  ) {
    return {
      ok: false,
      mensaje: "Escribe un nombre válido entre 2 y 120 caracteres.",
    };
  }
  const respuesta = await solicitarVisitas(
    "/autenticacion/sesion/perfil-visitante",
    { nombreCompleto },
    { metodo: "PATCH" },
  );
  if (!respuesta.ok) return { ok: false, mensaje: respuesta.mensaje };
  revalidatePath("/", "layout");
  revalidatePath("/mi-perfil");
  return { ok: true, mensaje: "Tu nombre se actualizó correctamente." };
}
