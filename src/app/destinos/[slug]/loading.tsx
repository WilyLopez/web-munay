import { Navbar } from "@/features/navegacion/navbar";
import { PiePagina } from "@/features/navegacion/pie-pagina";
import { EsqueletoFicha } from "@/features/destinos/esqueletos";

export default function Loading() {
  return (
    <div className="min-h-dvh flex flex-col bg-[#f8f4ea] text-[#193b33]">
      <div className="sticky top-0 z-40">
        <Navbar />
      </div>
      <div className="flex-1">
        <EsqueletoFicha />
      </div>
      <PiePagina className="pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-0" />
    </div>
  );
}
