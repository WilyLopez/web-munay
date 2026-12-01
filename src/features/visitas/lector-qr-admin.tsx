"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import type { IScannerControls } from "@zxing/browser";
import {
  mensajeErrorCamara,
  reproducirSonidoExitoEscaneo,
  solicitarCamaraVisita,
} from "./camara-visita";
import {
  resolverLecturaQrCamara,
  type ResultadoLecturaQr,
} from "./enlace-qr";
import { Icono } from "@/features/ui/iconos";

interface PropsLectorQrAdmin {
  codigoActivoEsperado?: string;
  nombreDestino?: string;
  onCerrar?: () => void;
}

export function LectorQrAdmin({
  codigoActivoEsperado,
  nombreDestino,
  onCerrar,
}: PropsLectorQrAdmin) {
  const visor = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const controles = useRef<IScannerControls | null>(null);
  const generacion = useRef(0);

  const [estado, cambiarEstado] = useState<
    "inactivo" | "solicitando" | "activo" | "procesando" | "exito"
  >("inactivo");
  const [mensaje, cambiarMensaje] = useState("");
  const [modoCamara, cambiarModoCamara] = useState<"environment" | "user">(
    "environment"
  );
  const [resultado, setResultado] = useState<{
    lecturaBruta: string;
    detalle: ResultadoLecturaQr;
    fecha: Date;
    coincideConPantalla: boolean;
  } | null>(null);

  const detenerCamara = useCallback(() => {
    generacion.current++;
    controles.current?.stop();
    controles.current = null;
    flujo.current?.getTracks().forEach((pista) => pista.stop());
    flujo.current = null;
    if (visor.current) visor.current.srcObject = null;
  }, []);

  useEffect(() => {
    return () => {
      detenerCamara();
    };
  }, [detenerCamara]);

  const procesarLectura = useCallback(
    async (valorBruto: string) => {
      const intento = ++generacion.current;
      detenerCamara();
      cambiarEstado("procesando");
      cambiarMensaje("");

      try {
        const detalle = await resolverLecturaQrCamara(valorBruto);
        if (intento !== generacion.current) return;

        if (detalle.tipo === "invalido") {
          cambiarEstado("inactivo");
          cambiarMensaje(detalle.mensaje);
          return;
        }

        reproducirSonidoExitoEscaneo();
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate([40, 50, 40]);
        }

        let coincide = false;
        if (detalle.tipo === "codigo" && codigoActivoEsperado) {
          const idDetectado = detalle.codigo.replace("munay:visita:", "");
          const idEsperado = codigoActivoEsperado.replace("munay:visita:", "");
          coincide = idDetectado === idEsperado;
        }

        setResultado({
          lecturaBruta: valorBruto,
          detalle,
          fecha: new Date(),
          coincideConPantalla: coincide,
        });
        cambiarEstado("exito");
      } catch (err) {
        if (intento !== generacion.current) return;
        cambiarEstado("inactivo");
        cambiarMensaje(
          err instanceof Error
            ? err.message
            : "No se pudo procesar el código leído."
        );
      }
    },
    [codigoActivoEsperado, detenerCamara]
  );

  async function iniciarCamara(modo = modoCamara) {
    detenerCamara();
    const intento = ++generacion.current;
    cambiarEstado("solicitando");
    cambiarMensaje("");
    setResultado(null);

    try {
      const camara = await solicitarCamaraVisita(navigator.mediaDevices, {
        modo,
      });

      if (intento !== generacion.current) {
        camara.getTracks().forEach((pista) => pista.stop());
        return;
      }

      flujo.current = camara;

      for (const pista of camara.getVideoTracks()) {
        pista.addEventListener(
          "ended",
          () => {
            if (intento !== generacion.current) return;
            detenerCamara();
            cambiarEstado("inactivo");
            cambiarMensaje(
              "Se interrumpió la señal de la cámara. Pulsa «Escanear con cámara» para reabrirla."
            );
          },
          { once: true }
        );
      }

      const { BrowserQRCodeReader } = await import("@zxing/browser");
      if (intento !== generacion.current || !visor.current) return;

      const lector = new BrowserQRCodeReader();
      const control = await lector.decodeFromStream(
        camara,
        visor.current,
        (lectura) => {
          if (!lectura || intento !== generacion.current) return;
          void procesarLectura(lectura.getText());
        }
      );

      if (intento !== generacion.current) {
        control.stop();
        return;
      }

      controles.current = control;
      cambiarEstado("activo");
    } catch (error) {
      if (intento !== generacion.current) return;
      detenerCamara();
      cambiarEstado("inactivo");
      cambiarMensaje(mensajeErrorCamara(error));
    }
  }

  function alternarCamara() {
    const nuevo = modoCamara === "environment" ? "user" : "environment";
    cambiarModoCamara(nuevo);
    void iniciarCamara(nuevo);
  }

  return (
    <div className="space-y-4 rounded-3xl border border-teal-200 bg-gradient-to-br from-teal-50/70 to-emerald-50/40 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-teal-900 text-white">
            <Icono nombre="camera" tamano={17} />
          </span>
          <div>
            <h3 className="font-semibold text-teal-950">
              Lector de QR con Cámara Web
            </h3>
            <p className="text-xs text-stone-600">
              Prueba la legibilidad del código o escanea al visitante en vivo.
            </p>
          </div>
        </div>
        {onCerrar && (
          <button
            type="button"
            onClick={() => {
              detenerCamara();
              onCerrar();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-100"
          >
            <Icono nombre="x" tamano={13} />
            <span>Cerrar escáner</span>
          </button>
        )}
      </div>

      {estado === "inactivo" && !resultado && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-teal-300 bg-white/80 p-8 text-center">
          <p className="max-w-md text-sm text-stone-700">
            Apunta la cámara de este dispositivo hacia el QR de la pantalla (o el
            código del visitante) para verificar que se lee correctamente.
          </p>
          <button
            type="button"
            onClick={() => void iniciarCamara()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-teal-950 px-5 text-sm font-semibold text-white shadow-sm hover:bg-teal-900 active:scale-95 transition-all"
          >
            <Icono nombre="camera" tamano={16} />
            <span>Activar cámara de prueba</span>
          </button>
        </div>
      )}

      {(estado === "activo" || estado === "solicitando" || estado === "procesando") && (
        <div className="space-y-3">
          <div className="relative aspect-video max-h-72 w-full overflow-hidden rounded-2xl bg-stone-900 shadow-inner">
            <video
              ref={visor}
              muted
              playsInline
              className="size-full object-cover"
              aria-label="Cámara para lectura de QR"
            />
            {estado === "activo" && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 grid place-items-center"
              >
                {/* Cuadro de encuadre con esquinas */}
                <div className="relative aspect-square w-48 rounded-xl border-2 border-emerald-400/90 shadow-[0_0_0_100vmax_rgba(0,0,0,0.45)]">
                  {/* Animación de línea de escáner */}
                  <div className="absolute inset-x-0 h-0.5 bg-emerald-300 shadow-[0_0_8px_#34d399] motion-safe:animate-bounce" />
                </div>
              </div>
            )}
            {estado !== "activo" && (
              <div className="absolute inset-0 grid place-items-center bg-black/60 p-4 text-center text-sm font-medium text-white">
                {estado === "solicitando"
                  ? "Solicitando permiso de cámara…"
                  : "Procesando código capturado…"}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={detenerCamara}
              className="inline-flex min-h-10 items-center rounded-lg border border-stone-300 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Pausar cámara
            </button>
            <button
              type="button"
              onClick={alternarCamara}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-teal-300 bg-teal-100/60 px-3 text-xs font-semibold text-teal-950 hover:bg-teal-200/60"
            >
              <Icono nombre="refresh" tamano={14} />
              <span>
                Cámara {modoCamara === "environment" ? "frontal" : "trasera"}
              </span>
            </button>
          </div>
        </div>
      )}

      {resultado && (
        <div className="space-y-3 rounded-2xl border border-emerald-300 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-full bg-emerald-100 text-emerald-800">
              <Icono nombre="check" tamano={14} />
            </span>
            <h4 className="font-semibold text-emerald-950">
              Código QR leído con éxito con la cámara
            </h4>
          </div>

          <dl className="grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-xl bg-stone-50 p-2.5">
              <dt className="text-stone-500">Tipo detectado</dt>
              <dd className="mt-0.5 font-semibold text-stone-800">
                {resultado.detalle.tipo === "codigo"
                  ? "QR Oficial de Visita Munay"
                  : resultado.detalle.tipo === "scan_3d"
                    ? "Enlace 3D-QR interactivo"
                    : "Destino"}
              </dd>
            </div>
            <div className="rounded-xl bg-stone-50 p-2.5">
              <dt className="text-stone-500">Lectura verificada</dt>
              <dd className="mt-0.5 inline-flex items-center gap-1 font-semibold text-emerald-700">
                <Icono nombre="check" tamano={13} />
                <span>
                  {resultado.coincideConPantalla
                    ? "Coincide con el QR activo en pantalla"
                    : "Código de formato válido"}
                </span>
              </dd>
            </div>
            {resultado.detalle.tipo === "codigo" && (
              <div className="col-span-full rounded-xl bg-teal-50/70 p-2.5">
                <dt className="text-stone-500">Código de sesión</dt>
                <dd className="mt-0.5 break-all font-mono font-medium text-teal-950">
                  {resultado.detalle.codigo}
                </dd>
              </div>
            )}
          </dl>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => void iniciarCamara()}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-teal-950 px-4 text-xs font-semibold text-white hover:bg-teal-900"
            >
              <Icono nombre="camera" tamano={14} />
              <span>Escanear otro código</span>
            </button>
            <button
              type="button"
              onClick={() => setResultado(null)}
              className="inline-flex min-h-10 items-center rounded-xl border border-stone-200 bg-white px-3 text-xs font-semibold text-stone-700 hover:bg-stone-50"
            >
              Limpiar resultado
            </button>
          </div>
        </div>
      )}

      {mensaje && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
        >
          {mensaje}
        </div>
      )}
    </div>
  );
}
