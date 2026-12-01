import { Suspense } from "react";
import Link from "next/link";
import Form from "next/form";
import { accesoPanel } from "@/features/administracion/acceso";
import { solicitarVisitas } from "@/features/visitas/api";
import { BotonActualizarPanel } from "@/features/visitas/boton-actualizar-panel";
import { ValidarComprobante } from "./gestion";
import { EditorBeneficioModal } from "./editor-beneficio-modal";
import { AjusteRapidoCupos, ModeracionBeneficio } from "./controles-beneficios";
import { valorBeneficio } from "./condiciones";
import {
  categoriasBeneficio,
  estadosBeneficio,
  type CatalogoBeneficios,
  type CanjesRecibidos,
} from "./tipos";

export type ConsultaGestionBeneficios = {
  pagina?: string;
  seccion?: string;
  estado?: string;
  buscar?: string;
  beneficioId?: string;
  editar?: string;
  crear?: string;
};

const campo =
  "min-h-10 w-full rounded-xl border border-[#c7d7cb] bg-white px-3 text-xs text-[#14382e] outline-none focus:border-[#174238]";
const fecha = new Intl.DateTimeFormat("es-PE", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "America/Lima",
});
const formatoIsoPeru = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Lima",
});
const botonSecundario =
  "inline-flex min-h-8 items-center justify-center rounded-lg border border-[#c7d7cb] bg-white px-3 text-xs font-semibold text-[#174238] transition-colors hover:bg-[#edf4ed]";

async function Contenido({
  global,
  consulta,
}: {
  global: boolean;
  consulta: Promise<ConsultaGestionBeneficios>;
}) {
  const perfil = await accesoPanel(global);
  if (!perfil) return null;
  const p = await consulta;
  const seccion = ["canjes", "validar"].includes(p.seccion ?? "")
    ? p.seccion!
    : "beneficios";
  const pagina = /^[1-9]\d{0,3}$/.test(p.pagina ?? "") ? Number(p.pagina) : 1;
  const ruta = global ? "/superadmin/beneficios" : "/administracion/beneficios";
  const filtros = new URLSearchParams({ seccion, pagina: String(pagina) });
  if (p.estado) filtros.set("estado", p.estado);
  if (p.buscar) filtros.set("buscar", p.buscar);
  if (p.beneficioId && seccion === "canjes")
    filtros.set("beneficioId", p.beneficioId);

  const hoy = new Date();
  const enTreintaDias = new Date(hoy.getTime() + 30 * 24 * 60 * 60 * 1000);
  const hoyPeru = formatoIsoPeru.format(hoy);
  const enTreintaDiasPeru = formatoIsoPeru.format(enTreintaDias);

  const [indicadores, resultado] = await Promise.all([
    solicitarVisitas<{
      activos: number;
      pendientes: number;
      entregados: number;
      totalCanjes: number;
      porAprobar?: number;
    }>("/beneficios/administracion/indicadores"),
    seccion === "validar"
      ? Promise.resolve(null)
      : seccion === "canjes"
        ? solicitarVisitas<CanjesRecibidos>(
            `/beneficios/administracion/canjes?${filtros}`,
          )
        : solicitarVisitas<CatalogoBeneficios>(
            `/beneficios/administracion?${filtros}`,
          ),
  ]);

  const volver = `${ruta}?${filtros}`;
  const datos =
    seccion === "beneficios" && resultado?.ok
      ? (resultado.datos as CatalogoBeneficios)
      : null;
  const recibidos =
    seccion === "canjes" && resultado?.ok
      ? (resultado.datos as CanjesRecibidos)
      : null;
  const elegido = datos?.beneficios.find((b) => b.id === p.editar);
  const esSuperAdmin = perfil.rol === "SUPER_ADMIN";

  const enlacePagina = (n: number) => {
    const q = new URLSearchParams(filtros);
    q.set("pagina", String(n));
    return `${ruta}?${q}`;
  };

  const estadosFiltro =
    seccion === "canjes"
      ? [
          ["", "Todos"],
          ["vigentes", "Por utilizar"],
          ["usados", "Utilizados"],
          ["vencidos", "Vencidos"],
        ]
      : [
          ["", "Todos"],
          ["publicado", "Publicados"],
          ["pendiente", "Por aprobar"],
          ["rechazado", "Rechazados"],
          ["borrador", "Borradores"],
          ["pausado", "Pausados"],
          ["agotado", "Agotados"],
          ["vencido", "Vencidos"],
        ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#526a60]">
            {global ? "SuperAdmin · Recompensas" : "Panel de recompensas"}
          </span>
          <h1 className="mt-0.5 font-serif text-3xl font-bold text-[#14382e]">
            {global
              ? "Control de beneficios y acuerdos"
              : "Beneficios de mi atractivo"}
          </h1>
          <p className="mt-1 text-xs text-[#526a60]">
            Configura recompensas canjeables con puntos Munay (como fotografías,
            descuentos en entradas o experiencias).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <BotonActualizarPanel />
          <Link
            href={`${ruta}?seccion=beneficios&crear=1`}
            scroll={false}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[#174238] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#23574a]"
          >
            <span>+ Crear beneficio</span>
          </Link>
        </div>
      </div>

      {indicadores.ok ? (
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="flex items-center justify-between rounded-xl border border-[#d5e0d6] bg-white p-3.5 shadow-xs">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#526a60]">
                Publicados
              </dt>
              <dd className="mt-0.5 text-2xl font-bold tabular-nums text-[#14382e]">
                {indicadores.datos.activos}
              </dd>
            </div>
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900">
              Activos
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#d5e0d6] bg-white p-3.5 shadow-xs">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#526a60]">
                Por aprobar
              </dt>
              <dd className="mt-0.5 text-2xl font-bold tabular-nums text-[#14382e]">
                {indicadores.datos.porAprobar ?? 0}
              </dd>
            </div>
            <span
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                (indicadores.datos.porAprobar ?? 0) > 0
                  ? "bg-amber-50 text-amber-900"
                  : "bg-[#f4f5ef] text-[#526a60]"
              }`}
            >
              Revisión
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#d5e0d6] bg-white p-3.5 shadow-xs">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#526a60]">
                Por entregar
              </dt>
              <dd className="mt-0.5 text-2xl font-bold tabular-nums text-[#14382e]">
                {indicadores.datos.pendientes}
              </dd>
            </div>
            <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-900">
              Vigentes
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#d5e0d6] bg-white p-3.5 shadow-xs">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-[#526a60]">
                Entregados
              </dt>
              <dd className="mt-0.5 flex items-baseline gap-1.5 text-2xl font-bold tabular-nums text-[#14382e]">
                <span>{indicadores.datos.entregados}</span>
                <span className="text-xs font-normal text-[#526a60]">
                  / {indicadores.datos.totalCanjes}
                </span>
              </dd>
            </div>
            <span className="rounded-lg bg-[#edf4ed] px-2.5 py-1 text-[11px] font-semibold text-[#174238]">
              Canjes
            </span>
          </div>
        </dl>
      ) : (
        <p
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs font-semibold text-amber-950"
        >
          No pudimos cargar los indicadores. <BotonActualizarPanel reintentar />
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Secciones de beneficios"
          className="flex flex-wrap gap-1 rounded-2xl border border-[#d5e0d6] bg-white p-1.5 shadow-xs"
        >
          {[
            ["beneficios", "Mis beneficios"],
            ["canjes", "Canjes recibidos"],
            ["validar", "Validar comprobante"],
          ].map(([clave, titulo]) => (
            <Link
              key={clave}
              href={`${ruta}?seccion=${clave}`}
              aria-current={seccion === clave ? "page" : undefined}
              className="inline-flex min-h-9 items-center rounded-xl px-3.5 text-xs font-semibold text-[#526a60] transition-colors hover:bg-[#edf4ed] hover:text-[#174238] aria-[current=page]:bg-[#174238] aria-[current=page]:text-white"
            >
              {titulo}
            </Link>
          ))}
        </nav>

        {seccion !== "validar" && (
          <Form
            key={`${seccion}-${p.buscar ?? ""}-${p.estado ?? ""}`}
            action={ruta}
            className="flex flex-wrap items-center gap-2"
          >
            <input type="hidden" name="seccion" value={seccion} />
            {p.estado && <input type="hidden" name="estado" value={p.estado} />}
            {p.beneficioId && (
              <input type="hidden" name="beneficioId" value={p.beneficioId} />
            )}
            <input
              name="buscar"
              defaultValue={p.buscar}
              maxLength={120}
              aria-label="Buscar"
              placeholder={
                seccion === "canjes"
                  ? "Buscar visitante, beneficio o código…"
                  : "Buscar beneficio o local…"
              }
              className={`${campo} sm:w-64`}
            />
            <button className="inline-flex min-h-10 items-center rounded-xl border border-[#c7d7cb] bg-white px-3.5 text-xs font-semibold text-[#174238] hover:bg-[#edf4ed]">
              Buscar
            </button>
          </Form>
        )}
      </div>

      {seccion !== "validar" && (
        <div className="flex flex-wrap items-center gap-1.5">
          {estadosFiltro.map(([valor, titulo]) => {
            const activo = (p.estado ?? "") === valor;
            const q = new URLSearchParams({ seccion });
            if (valor) q.set("estado", valor);
            if (p.buscar) q.set("buscar", p.buscar);
            if (p.beneficioId && seccion === "canjes")
              q.set("beneficioId", p.beneficioId);
            return (
              <Link
                key={valor || "todos"}
                href={`${ruta}?${q}`}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activo
                    ? "bg-[#174238] text-white shadow-xs"
                    : "border border-[#d5e0d6] bg-white text-[#526a60] hover:bg-[#edf4ed] hover:text-[#174238]"
                }`}
              >
                {titulo}
              </Link>
            );
          })}

          {seccion === "canjes" && p.beneficioId && (
            <Link
              href={`${ruta}?seccion=canjes`}
              className="ml-auto inline-flex items-center gap-1 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900 hover:bg-teal-100"
            >
              <span>Filtrando por beneficio</span>
              <span>×</span>
            </Link>
          )}
        </div>
      )}

      {seccion === "validar" ? (
        <ValidarComprobante />
      ) : (
        <>
          {resultado && !resultado.ok && (
            <div
              role="alert"
              className="space-y-2 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-xs font-semibold text-rose-900"
            >
              <p>{resultado.mensaje}</p>
              <BotonActualizarPanel reintentar />
            </div>
          )}

          {datos && (
            <section className="overflow-hidden rounded-2xl border border-[#dce3da] bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edf3ec] px-4 py-3 text-xs font-semibold text-[#526a60]">
                <span>{datos.total} beneficios encontrados</span>
                {(p.estado || p.buscar) && (
                  <Link
                    href={`${ruta}?seccion=beneficios`}
                    className="text-[#174238] hover:underline"
                  >
                    Limpiar filtros
                  </Link>
                )}
              </div>

              {datos.beneficios.length ? (
                <div className="divide-y divide-[#edf3ec]">
                  {datos.beneficios.map((b) => {
                    const totalCanjes = b.totalCanjes ?? 0;
                    const entregados = b.canjesEntregados ?? 0;
                    const capacidad = b.disponibles + totalCanjes;
                    const porcentajeUsado =
                      capacidad > 0
                        ? Math.round((totalCanjes / capacidad) * 100)
                        : 0;

                    return (
                      <article
                        key={b.id}
                        className="flex flex-col gap-3 p-4 transition-colors hover:bg-[#f9fbf9] lg:flex-row lg:items-center lg:justify-between"
                      >
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-[#174238] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                              {b.costo} pts
                            </span>
                            <Estado estado={b.estadoVista} />
                            <span className="rounded-full bg-[#edf4ed] px-2 py-0.5 text-[11px] font-medium text-[#174238]">
                              {categoriasBeneficio[b.categoria] ?? b.categoria}
                            </span>
                          </div>

                          <h2 className="wrap-anywhere text-sm font-bold text-[#14382e]">
                            {b.nombre}
                          </h2>

                          <p className="text-xs text-[#526a60]">
                            {valorBeneficio(b)} · {b.local} · {b.destino.nombre}
                          </p>

                          {b.estado === "rechazado" && b.motivoRechazo && (
                            <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs text-rose-900">
                              <strong>Motivo:</strong> {b.motivoRechazo}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-4 lg:shrink-0">
                          <div className="w-40 space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold">
                              <span className="text-[#14382e]">
                                {b.disponibles} disponibles
                              </span>
                              <span className="text-[#526a60]">
                                {totalCanjes} canjes ({entregados} entr.)
                              </span>
                            </div>
                            <div
                              aria-hidden="true"
                              className="h-1.5 overflow-hidden rounded-full bg-[#e5eee7]"
                            >
                              <div
                                className="h-full rounded-full bg-[#52836d]"
                                style={{
                                  width: `${Math.min(100, porcentajeUsado)}%`,
                                }}
                              />
                            </div>
                            <p className="text-[11px] text-[#526a60]">
                              Hasta {fecha.format(new Date(b.venceEn))}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {esSuperAdmin && (
                              <ModeracionBeneficio beneficio={b} compacto />
                            )}
                            <AjusteRapidoCupos beneficio={b} compacto />
                            <Link
                              href={`${ruta}?seccion=canjes&beneficioId=${b.id}`}
                              className={botonSecundario}
                            >
                              Canjes ({totalCanjes})
                            </Link>
                            <Link
                              href={`${volver}&editar=${b.id}`}
                              scroll={false}
                              className={`${botonSecundario} border-[#174238]/30 bg-[#edf4ed]`}
                            >
                              Gestionar
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-[#526a60]">
                  <p className="font-semibold text-[#174238]">
                    No hay beneficios que coincidan con estos filtros
                  </p>
                  <p className="mt-1">
                    Crea un nuevo beneficio o cambia el estado seleccionado.
                  </p>
                </div>
              )}
            </section>
          )}

          {recibidos && (
            <section className="space-y-3">
              <div className="flex items-center justify-between text-xs font-semibold text-[#526a60]">
                <span>{recibidos.total} canjes encontrados</span>
              </div>
              {recibidos.canjes.length ? (
                <div className="grid items-start gap-3.5 lg:grid-cols-2">
                  {recibidos.canjes.map((c) => (
                    <article
                      key={c.id}
                      className="space-y-2.5 rounded-2xl border border-[#dce3da] bg-white p-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[#14382e]">
                            {c.nombre}
                          </h3>
                          <p className="text-xs text-[#526a60]">
                            {c.usuario.nombreCompleto} · {c.local}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            c.estado === "usado"
                              ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
                              : c.estado === "vencido"
                                ? "bg-stone-100 text-stone-700"
                                : "bg-amber-50 text-amber-900 border border-amber-200"
                          }`}
                        >
                          {c.estado === "usado"
                            ? "Utilizado"
                            : c.estado === "vencido"
                              ? "Vencido"
                              : "Por utilizar"}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f7faf7] px-3 py-2 text-xs">
                        <span className="font-semibold text-[#174238]">
                          {c.costo} puntos · Código {c.codigoParcial}
                        </span>
                        <span className="text-[#526a60]">
                          Vence {fecha.format(new Date(c.venceEn))}
                        </span>
                      </div>

                      {c.usadoEn && (
                        <p className="rounded-xl bg-[#edf4ed] px-3 py-2 text-xs text-[#174238]">
                          Entregado el {fecha.format(new Date(c.usadoEn))} ·
                          Responsable:{" "}
                          {c.confirmadoPor ?? "Registro previo"}
                        </p>
                      )}

                      {c.estado === "vigente" && (
                        <div className="flex justify-end pt-1">
                          <Link
                            href={`${ruta}?seccion=validar`}
                            className={botonSecundario}
                          >
                            Validar con el visitante
                          </Link>
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[#d5e0d6] bg-white p-8 text-center text-xs text-[#526a60]">
                  Todavía no hay canjes que coincidan con estos filtros.
                </div>
              )}
            </section>
          )}

          {(pagina > 1 || datos?.hayMas || recibidos?.hayMas) && (
            <nav
              aria-label="Páginas del control de beneficios"
              className="flex items-center justify-between text-xs font-semibold text-[#174238]"
            >
              {pagina > 1 ? (
                <Link href={enlacePagina(pagina - 1)} className={botonSecundario}>
                  ← Anterior
                </Link>
              ) : (
                <div />
              )}
              <span>Página {pagina}</span>
              {(datos?.hayMas || recibidos?.hayMas) ? (
                <Link href={enlacePagina(pagina + 1)} className={botonSecundario}>
                  Siguiente →
                </Link>
              ) : (
                <div />
              )}
            </nav>
          )}
        </>
      )}

      {datos && (p.crear === "1" || elegido) && (
        <EditorBeneficioModal
          key={elegido?.id ?? "nuevo"}
          beneficio={elegido}
          destinos={datos.destinos}
          superadmin={esSuperAdmin}
          volver={volver}
          hoyPeru={hoyPeru}
          enTreintaDiasPeru={enTreintaDiasPeru}
        />
      )}
    </div>
  );
}

function Estado({ estado }: { estado: string }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
        estado === "publicado"
          ? "bg-emerald-50 text-emerald-900 border border-emerald-200"
          : estado === "rechazado"
            ? "bg-rose-50 text-rose-900 border border-rose-200"
            : ["vencido", "agotado"].includes(estado)
              ? "bg-stone-100 text-stone-700"
              : "bg-amber-50 text-amber-900 border border-amber-200"
      }`}
    >
      {estadosBeneficio[estado] ?? estado}
    </span>
  );
}

export function PanelBeneficios({
  global = false,
  consulta,
}: {
  global?: boolean;
  consulta: Promise<ConsultaGestionBeneficios>;
}) {
  return (
    <main className="space-y-5 text-[#14382e]">
      <Suspense
        fallback={
          <div
            role="status"
            className="h-80 rounded-2xl bg-[#e0e9e0] motion-safe:animate-pulse"
          >
            <span className="sr-only">Cargando control de beneficios…</span>
          </div>
        }
      >
        <Contenido global={global} consulta={consulta} />
      </Suspense>
    </main>
  );
}
