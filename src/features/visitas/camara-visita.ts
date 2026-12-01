type DispositivosCamara = Pick<MediaDevices, "getUserMedia">;

export interface OpcionesCamara {
  modo?: "environment" | "user";
  dispositivoId?: string;
}

export async function solicitarCamaraVisita(
  dispositivos?: DispositivosCamara,
  opciones?: OpcionesCamara
) {
  if (!dispositivos?.getUserMedia) {
    throw new DOMException(
      "La captura de cámara no está disponible.",
      "NotSupportedError",
    );
  }

  const modo = opciones?.modo || "environment";
  const videoConstraints: MediaTrackConstraints = opciones?.dispositivoId
    ? { deviceId: { exact: opciones.dispositivoId } }
    : { facingMode: { ideal: modo }, width: { ideal: 1280 }, height: { ideal: 720 } };

  return dispositivos.getUserMedia({
    audio: false,
    video: videoConstraints,
  });
}

export async function listarCamarasDisponibles(): Promise<
  Array<{ id: string; etiqueta: string }>
> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices?.enumerateDevices
  ) {
    return [];
  }
  try {
    const dispositivos = await navigator.mediaDevices.enumerateDevices();
    return dispositivos
      .filter((d) => d.kind === "videoinput")
      .map((d, index) => ({
        id: d.deviceId,
        etiqueta: d.label || `Cámara ${index + 1}`,
      }));
  } catch {
    return [];
  }
}

export function reproducirSonidoExitoEscaneo() {
  if (typeof window === "undefined") return;
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    // Tono agradable de éxito (Sol a Do agudo)
    osc.frequency.setValueAtTime(784, ctx.currentTime);
    osc.frequency.setValueAtTime(1046.5, ctx.currentTime + 0.08);

    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.23);
  } catch {
    // AudioContext puede estar silenciado por políticas de navegador
  }
}

export function mensajeErrorCamara(error: unknown) {
  switch (error instanceof Error ? error.name : undefined) {
    case "NotSupportedError":
      return "Para usar la cámara, abre Munay en un navegador compatible desde su dirección HTTPS o localhost.";
    case "NotAllowedError":
    case "SecurityError":
      return "Necesitas permitir el acceso a la cámara para escanear aquí. Abre los permisos de Munay junto a la barra de direcciones o en los ajustes del navegador, cambia Cámara a Permitir y vuelve a pulsar «Activar cámara».";
    case "NotFoundError":
      return "El navegador no encontró una cámara conectada. Conecta una cámara o abre Munay en otro dispositivo y vuelve a intentarlo.";
    case "NotReadableError":
    case "AbortError":
      return "No pudimos iniciar la cámara. Cierra otras aplicaciones que la estén usando y vuelve a pulsar «Activar cámara».";
    default:
      return "No pudimos abrir la cámara. Comprueba que esté disponible y vuelve a intentarlo.";
  }
}
