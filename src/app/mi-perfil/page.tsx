import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Navbar } from "@/features/navegacion/navbar";
import { PiePagina } from "@/features/navegacion/pie-pagina";
import {
  EsqueletoActividad,
  HistorialPerfil,
} from "@/features/perfil/historial";
import { EditarPerfilVisitante } from "@/features/perfil/editar-perfil-visitante";
import { enlaceHistorial, type ResumenPerfil } from "@/features/perfil/tipos";
import { solicitarVisitas } from "@/features/visitas/api";
import { BotonActualizarPanel } from "@/features/visitas/boton-actualizar-panel";
import { Icono } from "@/features/ui/iconos";

export const metadata: Metadata = {
  title: "Mi perfil · Munay",
  robots: { index: false, follow: false },
};

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const niveles = [
  { nombre: "Explorador", minimo: 0 },
  { nombre: "Colaborador", minimo: 50 },
  { nombre: "Guía Munay", minimo: 150 },
  { nombre: "Embajador", minimo: 300 },
];

const numero = new Intl.NumberFormat("es-PE");
const fechaMiembro = new Intl.DateTimeFormat("es-PE", {
  month: "long",
  year: "numeric",
  timeZone: "America/Lima",
});
const panel = "rounded-2xl border border-[#d5e0d6] bg-white p-5 shadow-xs";
const distribucion =
  "grid min-w-0 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_19.5rem] xl:grid-cols-[minmax(0,1fr)_22rem]";

function Ranking({ resumen }: { resumen: ResumenPerfil }) {
  function filas(inicio: number, fin?: number) {
    return resumen.ranking.slice(inicio, fin).map((fila, indice) => (
      <li
        key={`${fila.posicion}-${inicio + indice}`}
        className={`flex min-w-0 items-center gap-3 rounded-xl px-2.5 py-2.5 text-sm ${
          fila.propia
            ? "border border-[#b7ccbc] bg-[#edf4ed] font-semibold"
            : ""
        }`}
      >
        <span
          className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold tabular-nums ${
            fila.posicion === 1
              ? "bg-amber-100 text-amber-900"
              : fila.posicion === 2
                ? "bg-stone-200 text-stone-800"
                : fila.posicion === 3
                  ? "bg-orange-100 text-orange-900"
                  : "text-[#526a60]"
          }`}
        >
          {fila.posicion}
        </span>
        <span className="min-w-0 flex-1 wrap-anywhere text-[#14382e]">
          {fila.nombre}
          {fila.propia && (
            <span className="ml-1.5 text-xs font-medium text-[#174238]">
              (tú)
            </span>
          )}
        </span>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-[#174238]">
          {numero.format(fila.saldo)} pts
        </span>
      </li>
    ));
  }

  return (
    <section id="ranking" className={`${panel} scroll-mt-28`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-serif text-xl font-bold text-[#14382e]">
          Comunidad Munay
        </h2>
        {resumen.posicion && (
          <span className="rounded-full bg-[#edf4ed] px-2.5 py-0.5 text-xs font-bold text-[#174238]">
            Puesto #{resumen.posicion}
          </span>
        )}
      </div>
      <p className="mt-1.5 text-xs leading-relaxed text-[#526a60]">
        {resumen.posicion
          ? `Ocupas la posición ${resumen.posicion} entre los viajeros que comparten experiencias.`
          : "Comparte tu primera reseña verificada para ingresar al ranking."}
      </p>

      {resumen.ranking.length > 0 && (
        <div className="mt-3 space-y-2">
          <ol aria-label="Top 3 colaboradores" className="space-y-1.5">
            {filas(0, 3)}
          </ol>
          {resumen.ranking.length > 3 && (
            <details className="pt-1">
              <summary className="min-h-9 cursor-pointer content-center text-xs font-semibold text-[#174238] underline underline-offset-4">
                Ver top 10 completo
              </summary>
              <ol
                aria-label="Posiciones 4 a 10 de colaboradores"
                className="mt-2 divide-y divide-[#edf3ec]"
              >
                {filas(3)}
              </ol>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

async function ContenidoPerfil({ searchParams }: Props) {
  await connection();
  const [respuesta, consulta] = await Promise.all([
    solicitarVisitas<ResumenPerfil>("/puntos/mi-resumen"),
    searchParams,
  ]);
  if (!respuesta.ok) {
    if (respuesta.estado === 401) redirect("/ingresar?aviso=sesion");
    if (respuesta.estado === 403) redirect("/destinos");
    return (
      <div className={`${panel} space-y-3`}>
        <h1 className="font-serif text-2xl">Tu perfil en Munay</h1>
        <p role="alert" className="text-sm text-stone-700">
          No pudimos cargar tu perfil. Tu actividad estará disponible cuando
          restablezcamos la conexión.
        </p>
        <BotonActualizarPanel reintentar />
      </div>
    );
  }
  const resumen = respuesta.datos;
  const saldoNivel = Math.max(0, resumen.saldo);
  const indice = Math.max(
    0,
    niveles.findLastIndex(({ minimo }) => saldoNivel >= minimo),
  );
  const nivel = niveles[indice];
  const siguiente = niveles[indice + 1];
  const progreso = siguiente
    ? Math.min(
        100,
        Math.max(
          0,
          Math.floor(
            (100 * (saldoNivel - nivel.minimo)) /
              (siguiente.minimo - nivel.minimo),
          ),
        ),
      )
    : 100;
  const iniciales = resumen.nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((parte) => parte[0])
    .join("")
    .toLocaleUpperCase("es-PE");

  const canjesVigentes = resumen.canjesVigentes ?? 0;

  const metricas = [
    {
      nombre: "Visitas verificadas",
      valor: resumen.visitas,
      enlace: enlaceHistorial("visitas"),
      detalle: "Lugares escaneados con QR",
    },
    {
      nombre: "Reseñas publicadas",
      valor: resumen.resenas,
      enlace: enlaceHistorial("resenas"),
      detalle: `${numero.format(resumen.fotos)} con fotografía`,
    },
    {
      nombre: "Puntos disponibles",
      valor: resumen.saldo,
      enlace: enlaceHistorial("puntos"),
      detalle: "Consulta tus movimientos",
    },
    {
      nombre: "Canjes activos",
      valor: canjesVigentes,
      enlace: "/beneficios?seccion=canjes",
      detalle: `${numero.format(resumen.totalCanjes ?? 0)} canjes totales`,
    },
  ];

  return (
    <>
      <header className="flex flex-col gap-5 rounded-3xl border border-[#d5e0d6] bg-white p-5 shadow-xs sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <div
            aria-hidden="true"
            className="grid size-16 shrink-0 place-items-center rounded-2xl bg-[#174238] font-serif text-2xl text-white sm:size-20 sm:text-3xl"
          >
            {iniciales || "M"}
          </div>
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#174238] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {nivel.nombre}
              </span>
              {resumen.miembroDesde && (
                <span className="text-xs text-[#526a60]">
                  Miembro desde{" "}
                  {fechaMiembro.format(new Date(resumen.miembroDesde))}
                </span>
              )}
            </div>
            <h1 className="wrap-anywhere font-serif text-2xl font-bold leading-tight text-[#14382e] sm:text-3xl">
              {resumen.nombre}
            </h1>
            <p className="text-xs text-[#526a60]">
              {numero.format(resumen.favoritos)} favoritos guardados ·{" "}
              {numero.format(resumen.respuestas)} respuestas publicadas
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/destinos"
            className="inline-flex min-h-10 items-center justify-center rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#23574a]"
          >
            Explorar lugares
          </Link>
          <EditarPerfilVisitante
            nombre={resumen.nombre}
            correo={resumen.correo}
          />
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metricas.map((metrica) => (
          <div
            key={metrica.nombre}
            className="min-w-0 rounded-2xl border border-[#d5e0d6] bg-white p-4 shadow-xs transition-shadow hover:shadow-sm"
          >
            <dt className="text-xs font-semibold uppercase tracking-wider text-[#526a60]">
              {metrica.nombre}
            </dt>
            <dd className="mt-1.5">
              <Link
                href={metrica.enlace}
                className="inline-flex items-center gap-2 font-bold text-[#14382e] hover:text-[#174238] focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <span className="text-2xl tabular-nums sm:text-3xl">
                  {numero.format(metrica.valor)}
                </span>
                <Icono nombre="arrow-up-right" tamano={16} className="text-[#638d77]" />
                <span className="sr-only">{metrica.detalle}</span>
              </Link>
            </dd>
            <dd className="mt-1 text-xs text-[#526a60]">{metrica.detalle}</dd>
          </div>
        ))}
      </dl>

      <div className={distribucion}>
        <div className="min-w-0">
          <HistorialPerfil consulta={consulta} resumen={resumen} />
        </div>
        <aside className="min-w-0 space-y-4">
          <section className="rounded-2xl bg-[#174238] p-5 text-white shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#dcebe1]">
                Tu nivel en Munay
              </p>
              <span className="rounded-lg bg-white/15 px-2.5 py-0.5 text-xs font-bold">
                {numero.format(resumen.saldo)} pts
              </span>
            </div>
            <h2 className="mt-1 font-serif text-2xl font-bold">
              {nivel.nombre}
            </h2>
            <div
              role="progressbar"
              aria-valuenow={progreso}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={
                siguiente
                  ? `Progreso hacia ${siguiente.nombre}`
                  : "Nivel máximo alcanzado"
              }
              className="mt-3 h-2 overflow-hidden rounded-full bg-white/20"
            >
              <div
                className="h-full rounded-full bg-[#b6d6b6] transition-all"
                style={{ width: `${progreso}%` }}
              />
            </div>
            <p className="mt-2.5 text-xs leading-relaxed text-[#dcebe1]">
              {siguiente
                ? `Te faltan ${numero.format(siguiente.minimo - saldoNivel)} puntos para alcanzar el nivel ${siguiente.nombre}.`
                : "Alcanzaste el nivel más alto. Sigue compartiendo tus experiencias con la comunidad."}
            </p>
            {resumen.puntosPendientes > 0 && (
              <p className="mt-3 rounded-xl bg-white/10 p-3 text-xs leading-relaxed">
                Tienes hasta {numero.format(resumen.puntosPendientes)} puntos en
                revisión pendientes de acreditar.
              </p>
            )}
            <details className="mt-3 border-t border-white/20 pt-2">
              <summary className="min-h-9 cursor-pointer content-center text-xs font-semibold">
                Cómo sumar más puntos
              </summary>
              <ul className="space-y-1.5 pb-1 text-xs leading-relaxed text-[#dcebe1]">
                <li>• 10 puntos por cada reseña con visita verificada.</li>
                <li>• 5 puntos extra por incluir fotografía en el lugar.</li>
                <li>• Los puntos se acreditan tras validar la publicación.</li>
              </ul>
            </details>
          </section>

          <section className={panel}>
            <h2 className="font-serif text-xl font-bold text-[#14382e]">
              Beneficios y canjes
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[#526a60]">
              {canjesVigentes > 0
                ? `Tienes ${numero.format(canjesVigentes)} ${canjesVigentes === 1 ? "comprobante vigente listo" : "comprobantes vigentes listos"} para presentar en el atractivo.`
                : `Cuentas con ${numero.format(resumen.saldo)} puntos para canjear recuerdos, entradas y experiencias aprobadas.`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link
                href="/beneficios"
                className="inline-flex min-h-9 items-center rounded-xl bg-[#174238] px-3.5 text-xs font-semibold text-white hover:bg-[#23574a]"
              >
                Explorar beneficios
              </Link>
              <Link
                href="/beneficios?seccion=canjes"
                className="inline-flex min-h-9 items-center rounded-xl border border-[#c7d7cb] px-3.5 text-xs font-semibold text-[#174238] hover:bg-[#edf4ed]"
              >
                Mis comprobantes ({canjesVigentes})
              </Link>
            </div>
          </section>

          <Ranking resumen={resumen} />
        </aside>
      </div>
    </>
  );
}

function EsqueletoPerfil() {
  return (
    <div role="status" className="space-y-6 motion-safe:animate-pulse">
      <span className="sr-only">Cargando tu perfil</span>
      <div
        aria-hidden="true"
        className="flex gap-4 rounded-3xl border border-[#d5e0d6] bg-white p-6"
      >
        <div className="size-20 rounded-2xl bg-[#dce6dc]" />
        <div className="flex-1 space-y-3 py-2">
          <div className="h-4 w-24 rounded bg-[#dce6dc]" />
          <div className="h-8 w-3/5 max-w-sm rounded bg-[#dce6dc]" />
        </div>
      </div>
      <div aria-hidden="true" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <div key={item} className="h-28 rounded-2xl bg-[#dce6dc]" />
        ))}
      </div>
      <div className={distribucion}>
        <div className={panel}>
          <EsqueletoActividad />
        </div>
        <div aria-hidden="true" className="h-72 rounded-2xl bg-[#dce6dc]" />
      </div>
    </div>
  );
}

export default function PaginaMiPerfil(props: Props) {
  return (
    <div className="flex min-h-dvh flex-col bg-[#f4f6f0] text-[#173b32]">
      <Navbar />
      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-7 sm:px-8 sm:py-10">
        <Suspense fallback={<EsqueletoPerfil />}>
          <ContenidoPerfil {...props} />
        </Suspense>
      </main>
      <PiePagina />
    </div>
  );
}
