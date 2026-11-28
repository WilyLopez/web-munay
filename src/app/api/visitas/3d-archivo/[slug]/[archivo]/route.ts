import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";

const MIME_POR_EXTENSION: Record<string, string> = {
  ".glb": "model/gltf-binary",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ slug: string; archivo: string }> },
) {
  const { slug, archivo } = await context.params;

  if (
    !/^[a-z0-9-]+$/i.test(slug) ||
    !/^[a-z0-9._-]+$/i.test(archivo) ||
    archivo.includes("..")
  ) {
    return NextResponse.json({ error: "Ruta no válida" }, { status: 400 });
  }

  const ext = path.extname(archivo).toLowerCase();
  const contentType = MIME_POR_EXTENSION[ext];
  if (!contentType) {
    return NextResponse.json({ error: "Tipo no permitido" }, { status: 400 });
  }

  const rutaArchivo = path.join(
    process.cwd(),
    ".munay-3d-uploads",
    slug,
    archivo,
  );

  try {
    const buffer = await readFile(rutaArchivo);
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Archivo no encontrado" }, { status: 404 });
  }
}
