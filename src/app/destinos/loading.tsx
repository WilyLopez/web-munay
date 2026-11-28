import { Navbar } from "@/features/navegacion/navbar";
import { PiePagina } from "@/features/navegacion/pie-pagina";
import { EsqueletoCatalogo } from "@/features/destinos/esqueletos";

export default function Loading() {
  return (
    <div className="min-h-dvh flex flex-col bg-[#f8f4ea] text-[#193b33]">
      <Navbar />
      <main className="mx-auto w-full max-w-[82rem] flex-1 px-4 pb-12 sm:px-8 lg:px-12">
        <header className="border-b border-[#d9d2c2] py-7 sm:py-10">
          <div className="h-12 w-64 rounded-lg bg-[#dfd9cd] animate-pulse" />
          <div className="mt-3 h-5 w-96 rounded-lg bg-[#dfd9cd] animate-pulse" />
        </header>
        <EsqueletoCatalogo />
      </main>
      <PiePagina />
    </div>
  );
}
