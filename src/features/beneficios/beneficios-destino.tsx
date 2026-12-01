import Link from "next/link";

type BeneficioPublico = {
  id: string;
  nombre: string;
  categoria: string;
  local: string;
  condiciones: string;
  horario: string;
  costo: number;
  disponibles: number;
  tipo: "PORCENTAJE" | "IMPORTE" | "ENTRADA" | "EXPERIENCIA" | "OBSEQUIO";
  valor: number | null;
  dias: number[];
  horaInicio: string | null;
  horaFin: string | null;
  reservaPrevia: boolean;
  acumulable: boolean;
  venceEn: string;
};

const categorias: Record<string, string> = {
  EXPERIENCIAS: "Experiencias",
  GASTRONOMIA: "Gastronomía",
  RECUERDOS: "Recuerdos y fotografías",
  ENTRADAS: "Entradas y accesos",
};

function valor(beneficio: BeneficioPublico) {
  if (beneficio.tipo === "PORCENTAJE" && beneficio.valor)
    return `${beneficio.valor}% de descuento`;
  if (beneficio.tipo === "IMPORTE" && beneficio.valor)
    return `S/ ${(beneficio.valor / 100).toFixed(2)} de descuento`;
  if (beneficio.tipo === "ENTRADA") return "Entrada incluida";
  if (beneficio.tipo === "OBSEQUIO") return "Obsequio incluido";
  return "Experiencia incluida";
}

export function BeneficiosDestino({
  beneficios,
  slug,
}: {
  beneficios: BeneficioPublico[];
  slug: string;
}) {
  if (!beneficios.length) return null;
  return (
    <section
      id="beneficios"
      className="scroll-mt-28 overflow-hidden rounded-2xl border border-[#c7d7cb] bg-[#e8f0e7]"
    >
      <div className="flex flex-wrap items-end justify-between gap-4 p-5 sm:p-6">
        <div className="max-w-2xl">
          <h2 className="font-serif text-3xl tracking-tight">
            Beneficios de este lugar
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#40594f]">
            Este atractivo tiene recompensas activas para visitantes de Munay.
            Revisa las condiciones antes de usar tus puntos.
          </p>
        </div>
        <Link
          href={`/beneficios?destino=${encodeURIComponent(slug)}`}
          className="inline-flex min-h-11 items-center rounded-full border border-[#174238] bg-white px-4 text-sm font-semibold text-[#174238] hover:bg-[#f7fbf6]"
        >
          Ver todos los beneficios
        </Link>
      </div>
      <div className="grid gap-px border-y border-[#c7d7cb] bg-[#c7d7cb] md:grid-cols-2 xl:grid-cols-3">
        {beneficios.map((beneficio) => (
          <article key={beneficio.id} className="flex min-w-0 flex-col bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <span className="rounded-full bg-[#edf4ed] px-3 py-1 text-xs font-semibold">
                {categorias[beneficio.categoria] ?? beneficio.categoria}
              </span>
              <span className="shrink-0 text-sm font-semibold tabular-nums text-[#174238]">
                {beneficio.costo} pts
              </span>
            </div>
            <h3 className="mt-4 font-serif text-2xl leading-tight">
              {beneficio.nombre}
            </h3>
            <p className="mt-2 text-sm font-semibold text-[#174238]">
              {valor(beneficio)}
            </p>
            <p className="mt-2 text-sm text-[#526a60]">{beneficio.local}</p>
            <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-[#526a60]">
              {beneficio.condiciones}
            </p>
            <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#e1e8df] pt-4 text-xs text-[#526a60]">
              <span>{beneficio.disponibles} disponibles</span>
              <Link
                href={`/beneficios?destino=${encodeURIComponent(slug)}`}
                className="font-semibold text-[#174238] underline underline-offset-4"
              >
                Revisar y canjear
              </Link>
            </div>
          </article>
        ))}
      </div>
      <p className="px-5 py-4 text-xs leading-relaxed text-[#526a60] sm:px-6">
        El canje se confirma en tu cuenta Munay. Los puntos se descuentan solo
        después de tu confirmación y según la disponibilidad vigente.
      </p>
    </section>
  );
}

export type { BeneficioPublico };
