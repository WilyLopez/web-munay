import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { accesoPanel } from "@/features/administracion/acceso";
import { solicitarVisitas } from "@/features/visitas/api";
import { PantallaQr } from "@/features/visitas/pantalla-qr";
import { SelectorDestinosBuscador } from "@/features/visitas/selector-destinos-buscador";
import type { DestinoVisita } from "@/features/visitas/tipos";

async function Administracion({
  consulta,
}: {
  consulta: Promise<{ destino?: string }>;
}) {
  await connection();
  const [{ destino }, perfil, respuesta] = await Promise.all([
    consulta,
    accesoPanel(),
    solicitarVisitas<DestinoVisita[]>("/visitas/administracion"),
  ]);
  if (!respuesta.ok) {
    if (respuesta.estado === 401) redirect("/ingresar?aviso=sesion");
    return (
      <p role="alert">
        {respuesta.estado === 403
          ? "Esta pantalla requiere una cuenta administradora."
          : respuesta.mensaje}
      </p>
    );
  }

  const destinos = respuesta.datos;
  if (!destinos.length)
    return <p>Tu cuenta todavía no tiene destinos asignados.</p>;
  const seleccionado = destino
    ? destinos.find(({ slug }) => slug === destino)
    : destinos[0];

  return (
    <>
      {(perfil?.rol === "SUPER_ADMIN" || destinos.length > 1) && (
        <SelectorDestinosBuscador
          destinos={destinos}
          slugSeleccionado={seleccionado?.slug ?? ""}
          esSuperAdmin={perfil?.rol === "SUPER_ADMIN"}
        />
      )}
      {seleccionado ? (
        <section className="space-y-4">
          <h2 className="text-2xl font-bold text-teal-950">
            {seleccionado.nombre}
          </h2>
          <PantallaQr
            key={seleccionado.slug}
            slug={seleccionado.slug}
            nombreDestino={seleccionado.nombre}
            destinoId={seleccionado.id}
            imagenUrl={seleccionado.imagenUrl}
            informacion={seleccionado.informacion}
          />
        </section>
      ) : (
        <p role="alert">El destino no está disponible para esta cuenta.</p>
      )}
    </>
  );
}

export default function PaginaAdministracionVisitas({
  searchParams,
}: {
  searchParams: Promise<{ destino?: string }>;
}) {
  return (
    <main className="mx-auto max-w-7xl space-y-5 py-6 sm:py-8">
      <h1 className="text-3xl font-bold text-teal-950">QR de visitas</h1>
      <Suspense
        fallback={<p role="status">Cargando destinos administrados…</p>}
      >
        <Administracion consulta={searchParams} />
      </Suspense>
    </main>
  );
}
