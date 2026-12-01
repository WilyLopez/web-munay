import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DURACION_QR_DEFECTO_SEG,
  formatearDuracionQr,
  IMAGEN_FONDO_VISITANTES_DEFECTO,
  normalizarDuracionQrSegundos,
  OSCURIDAD_FONDO_DEFECTO,
  resolverFondoVisitantes3D,
  sanitizarUrlImagenFondo,
} from "../src/features/visitas/config-visor-3d.ts";

test("usa el escenario Museo Munay por defecto para visitantes 3D", () => {
  const res = resolverFondoVisitantes3D({});
  assert.equal(res.modo, "defecto");
  assert.equal(res.usarImagen, true);
  assert.equal(res.imagenUrl, IMAGEN_FONDO_VISITANTES_DEFECTO);
  assert.equal(res.oscuridad, OSCURIDAD_FONDO_DEFECTO);
});

test("soporta parámetro query ?fondo= para url, destino, defecto o sólido", () => {
  const porDestino = resolverFondoVisitantes3D({
    imagenDestinoUrl: "/destinos/tucume.webp",
    parametroQuery: "destino",
  });
  assert.equal(porDestino.modo, "destino");
  assert.equal(porDestino.usarImagen, true);
  assert.equal(porDestino.imagenUrl, "/destinos/tucume.webp");

  const porUrl = resolverFondoVisitantes3D({
    parametroQuery: "https://cdn.munay.pe/fondos/custom.webp",
  });
  assert.equal(porUrl.modo, "personalizado");
  assert.equal(porUrl.usarImagen, true);
  assert.equal(porUrl.imagenUrl, "https://cdn.munay.pe/fondos/custom.webp");

  const solido = resolverFondoVisitantes3D({
    modo: "defecto",
    parametroQuery: "solido",
  });
  assert.equal(solido.modo, "solido");
  assert.equal(solido.usarImagen, false);
  assert.equal(solido.imagenUrl, null);
});

test("sanitizarUrlImagenFondo rechaza protocolos o rutas peligrosas", () => {
  assert.equal(sanitizarUrlImagenFondo("javascript:alert(1)"), null);
  assert.equal(sanitizarUrlImagenFondo("//evil.example/a.png"), null);
  assert.equal(sanitizarUrlImagenFondo("/fondos/escenario.jpg"), "/fondos/escenario.jpg");
  assert.equal(sanitizarUrlImagenFondo("https://munay.pe/img.webp"), "https://munay.pe/img.webp");
});

test("acota oscuridad entre 0 y 85", () => {
  assert.equal(resolverFondoVisitantes3D({ oscuridad: -15 }).oscuridad, 0);
  assert.equal(resolverFondoVisitantes3D({ oscuridad: 120 }).oscuridad, 85);
});

test("normalizarDuracionQrSegundos y formatearDuracionQr respetan límites y defecto", () => {
  assert.equal(normalizarDuracionQrSegundos(undefined), DURACION_QR_DEFECTO_SEG);
  assert.equal(normalizarDuracionQrSegundos(4), 10);
  assert.equal(normalizarDuracionQrSegundos(200000), 86400);
  assert.equal(normalizarDuracionQrSegundos(45), 45);
  assert.equal(formatearDuracionQr(30), "30 s");
  assert.equal(formatearDuracionQr(900), "15 min");
  assert.equal(formatearDuracionQr(3600), "1 h");
});
