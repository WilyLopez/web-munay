export type ModoVisor3D = "auto" | "manual";

export type PresetVisor3D =
  | "auto"
  | "warm_sand"
  | "transparent"
  | "archaeological"
  | "museum_night"
  | "studio"
  | "outdoor"
  | "custom";

export type FondoEscenario3D =
  | "auto"
  | "warm_dark"
  | "slate"
  | "night"
  | "light_studio"
  | "outdoor"
  | "warm_sand"
  | "transparent"
  | "custom";

export interface PoseCamara3D {
  position: [number, number, number];
  target: [number, number, number];
  pivotRotY?: number;
}

export interface ViewerConfig3D {
  mode: ModoVisor3D;
  preset: PresetVisor3D;
  exposure: number;
  sunAzimuth: number;
  sunElevation: number;
  sunIntensity: number;
  sunMode: "scene" | "model";
  ambientIntensity: number;
  colorBoost: number;
  fixSrgb: "auto" | "on" | "off";
  edgeMode: "smart" | "all" | "off";
  backgroundPreset: FondoEscenario3D;
  backgroundColor: string;
  showTotem: boolean;
  autoRotate: boolean;
  cameraMode: "smooth" | "direct";
  cameraPose: PoseCamara3D | null;
  uiTheme: "auto" | "light" | "dark" | "custom";
  accentColor: string | null;
  surfaceColor: string | null;
  textColor: string | null;
  showToolbar: boolean;
  showHint: boolean;
  qrRevealStyle: "blocks" | "fade";
}

export const PRESETS_VISOR_3D: Record<
  Exclude<PresetVisor3D, "custom">,
  ViewerConfig3D
> = {
  auto: {
    mode: "auto",
    preset: "auto",
    exposure: 0.96,
    sunAzimuth: -108,
    sunElevation: 40,
    sunIntensity: 1.55,
    sunMode: "scene",
    ambientIntensity: 0.18,
    colorBoost: 1.04,
    fixSrgb: "auto",
    edgeMode: "smart",
    backgroundPreset: "warm_dark",
    backgroundColor: "#1a1612",
    showTotem: true,
    autoRotate: true,
    cameraMode: "smooth",
    cameraPose: null,
    uiTheme: "auto",
    accentColor: null,
    surfaceColor: null,
    textColor: null,
    showToolbar: true,
    showHint: true,
    qrRevealStyle: "blocks",
  },
  warm_sand: {
    mode: "manual",
    preset: "warm_sand",
    exposure: 1.0,
    sunAzimuth: -108,
    sunElevation: 44,
    sunIntensity: 1.48,
    sunMode: "scene",
    ambientIntensity: 0.36,
    colorBoost: 1.06,
    fixSrgb: "auto",
    edgeMode: "smart",
    backgroundPreset: "warm_sand",
    backgroundColor: "#eae1d0",
    showTotem: true,
    autoRotate: true,
    cameraMode: "smooth",
    cameraPose: null,
    uiTheme: "light",
    accentColor: "#0f3d2e",
    surfaceColor: "#ffffff",
    textColor: "#0f3d2e",
    showToolbar: true,
    showHint: true,
    qrRevealStyle: "blocks",
  },
  transparent: {
    mode: "manual",
    preset: "transparent",
    exposure: 0.98,
    sunAzimuth: -108,
    sunElevation: 42,
    sunIntensity: 1.52,
    sunMode: "scene",
    ambientIntensity: 0.28,
    colorBoost: 1.05,
    fixSrgb: "auto",
    edgeMode: "smart",
    backgroundPreset: "transparent",
    backgroundColor: "#eae1d0",
    showTotem: true,
    autoRotate: true,
    cameraMode: "smooth",
    cameraPose: null,
    uiTheme: "auto",
    accentColor: null,
    surfaceColor: null,
    textColor: null,
    showToolbar: true,
    showHint: true,
    qrRevealStyle: "blocks",
  },
  archaeological: {
    mode: "manual",
    preset: "archaeological",
    exposure: 0.92,
    sunAzimuth: -108,
    sunElevation: 38,
    sunIntensity: 1.65,
    sunMode: "scene",
    ambientIntensity: 0.14,
    colorBoost: 1.12,
    fixSrgb: "auto",
    edgeMode: "smart",
    backgroundPreset: "warm_dark",
    backgroundColor: "#1a1612",
    showTotem: true,
    autoRotate: true,
    cameraMode: "smooth",
    cameraPose: null,
    uiTheme: "dark",
    accentColor: null,
    surfaceColor: null,
    textColor: null,
    showToolbar: true,
    showHint: true,
    qrRevealStyle: "blocks",
  },
  museum_night: {
    mode: "manual",
    preset: "museum_night",
    exposure: 1.0,
    sunAzimuth: -52,
    sunElevation: 48,
    sunIntensity: 1.75,
    sunMode: "scene",
    ambientIntensity: 0.12,
    colorBoost: 1.1,
    fixSrgb: "auto",
    edgeMode: "smart",
    backgroundPreset: "night",
    backgroundColor: "#090b10",
    showTotem: true,
    autoRotate: true,
    cameraMode: "smooth",
    cameraPose: null,
    uiTheme: "dark",
    accentColor: null,
    surfaceColor: null,
    textColor: null,
    showToolbar: true,
    showHint: true,
    qrRevealStyle: "blocks",
  },
  studio: {
    mode: "manual",
    preset: "studio",
    exposure: 1.02,
    sunAzimuth: -45,
    sunElevation: 52,
    sunIntensity: 1.35,
    sunMode: "scene",
    ambientIntensity: 0.42,
    colorBoost: 1.0,
    fixSrgb: "auto",
    edgeMode: "smart",
    backgroundPreset: "light_studio",
    backgroundColor: "#e2e8f0",
    showTotem: true,
    autoRotate: true,
    cameraMode: "smooth",
    cameraPose: null,
    uiTheme: "light",
    accentColor: null,
    surfaceColor: null,
    textColor: null,
    showToolbar: true,
    showHint: true,
    qrRevealStyle: "blocks",
  },
  outdoor: {
    mode: "manual",
    preset: "outdoor",
    exposure: 0.98,
    sunAzimuth: -120,
    sunElevation: 55,
    sunIntensity: 1.55,
    sunMode: "scene",
    ambientIntensity: 0.34,
    colorBoost: 1.05,
    fixSrgb: "auto",
    edgeMode: "off",
    backgroundPreset: "outdoor",
    backgroundColor: "#cfe4f2",
    showTotem: true,
    autoRotate: true,
    cameraMode: "smooth",
    cameraPose: null,
    uiTheme: "light",
    accentColor: null,
    surfaceColor: null,
    textColor: null,
    showToolbar: true,
    showHint: true,
    qrRevealStyle: "blocks",
  },
};

export const FONDOS_ESCENARIO_CSS: Record<
  Exclude<FondoEscenario3D, "custom" | "auto">,
  { css: string; claro: boolean; nombre: string }
> = {
  warm_dark: {
    css: "radial-gradient(circle at 50% 38%, #26201b 0%, #12100e 100%)",
    claro: false,
    nombre: "Carbón cálido",
  },
  slate: {
    css: "radial-gradient(circle at 50% 30%, #1e293b 0%, #0f172a 100%)",
    claro: false,
    nombre: "Azul pizarra",
  },
  night: {
    css: "radial-gradient(circle at 50% 35%, #161822 0%, #07080d 100%)",
    claro: false,
    nombre: "Museo noche",
  },
  warm_sand: {
    css: "radial-gradient(circle at 50% 35%, #f5efe4 0%, #dfd4c1 100%)",
    claro: true,
    nombre: "Arena cálida",
  },
  light_studio: {
    css: "radial-gradient(circle at 50% 35%, #f8fafc 0%, #cbd5e1 100%)",
    claro: true,
    nombre: "Estudio claro",
  },
  outdoor: {
    css: "radial-gradient(circle at 50% 25%, #bae6fd 0%, #e0f2fe 58%, #cbd5e1 100%)",
    claro: true,
    nombre: "Cielo día",
  },
  transparent: {
    css: "transparent",
    claro: true,
    nombre: "Transparente",
  },
};

export function normalizarViewerConfig(
  raw?: Partial<ViewerConfig3D> | Record<string, unknown> | null,
  legado?: {
    luzPreset?: string;
    sunAzimuth?: number;
    sunElevation?: number;
    sunIntensity?: number;
    ambientIntensity?: number;
    exposure?: number;
  } | null,
): ViewerConfig3D {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const presetRaw =
    typeof r.preset === "string"
      ? r.preset
      : typeof legado?.luzPreset === "string"
        ? legado.luzPreset
        : "auto";
  const baseKey =
    presetRaw in PRESETS_VISOR_3D
      ? (presetRaw as Exclude<PresetVisor3D, "custom">)
      : "auto";
  const base = PRESETS_VISOR_3D[baseKey];

  const mode: ModoVisor3D =
    r.mode === "manual" ||
    (r.mode !== "auto" &&
      (presetRaw === "manual" ||
        (presetRaw !== "auto" && presetRaw in PRESETS_VISOR_3D) ||
        legado?.luzPreset === "manual"))
      ? "manual"
      : r.mode === "auto"
        ? "auto"
        : base.mode;

  const num = (val: unknown, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  };

  return {
    ...base,
    mode,
    preset:
      typeof r.preset === "string" &&
      (r.preset in PRESETS_VISOR_3D || r.preset === "custom")
        ? (r.preset as PresetVisor3D)
        : base.preset,
    exposure: num(r.exposure ?? legado?.exposure, base.exposure),
    sunAzimuth: num(r.sunAzimuth ?? legado?.sunAzimuth, base.sunAzimuth),
    sunElevation: num(r.sunElevation ?? legado?.sunElevation, base.sunElevation),
    sunIntensity: num(r.sunIntensity ?? legado?.sunIntensity, base.sunIntensity),
    sunMode: r.sunMode === "model" ? "model" : base.sunMode,
    ambientIntensity: num(
      r.ambientIntensity ?? legado?.ambientIntensity,
      base.ambientIntensity,
    ),
    colorBoost: num(r.colorBoost, base.colorBoost),
    fixSrgb:
      r.fixSrgb === "on" || r.fixSrgb === "off" || r.fixSrgb === "auto"
        ? r.fixSrgb
        : base.fixSrgb,
    edgeMode:
      r.edgeMode === "smart" || r.edgeMode === "all" || r.edgeMode === "off"
        ? r.edgeMode
        : base.edgeMode,
    backgroundPreset:
      typeof r.backgroundPreset === "string" &&
      (r.backgroundPreset in FONDOS_ESCENARIO_CSS ||
        r.backgroundPreset === "custom" ||
        r.backgroundPreset === "auto")
        ? (r.backgroundPreset as FondoEscenario3D)
        : base.backgroundPreset,
    backgroundColor:
      typeof r.backgroundColor === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(r.backgroundColor)
        ? r.backgroundColor.toLowerCase()
        : base.backgroundColor,
    showTotem: typeof r.showTotem === "boolean" ? r.showTotem : base.showTotem,
    autoRotate:
      typeof r.autoRotate === "boolean" ? r.autoRotate : base.autoRotate,
    cameraMode: r.cameraMode === "direct" ? "direct" : base.cameraMode,
    cameraPose:
      r.cameraPose && typeof r.cameraPose === "object"
        ? (r.cameraPose as PoseCamara3D)
        : null,
    uiTheme:
      r.uiTheme === "light" ||
      r.uiTheme === "dark" ||
      r.uiTheme === "custom" ||
      r.uiTheme === "auto"
        ? r.uiTheme
        : base.uiTheme,
    accentColor:
      typeof r.accentColor === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(r.accentColor)
        ? r.accentColor.toLowerCase()
        : r.accentColor === null
          ? null
          : base.accentColor,
    surfaceColor:
      typeof r.surfaceColor === "string" &&
      /^#[0-9a-fA-F]{6}$/.test(r.surfaceColor)
        ? r.surfaceColor.toLowerCase()
        : r.surfaceColor === null
          ? null
          : base.surfaceColor,
    textColor:
      typeof r.textColor === "string" && /^#[0-9a-fA-F]{6}$/.test(r.textColor)
        ? r.textColor.toLowerCase()
        : r.textColor === null
          ? null
          : base.textColor,
    showToolbar:
      typeof r.showToolbar === "boolean" ? r.showToolbar : base.showToolbar,
    showHint: typeof r.showHint === "boolean" ? r.showHint : base.showHint,
    qrRevealStyle:
      r.qrRevealStyle === "fade" || r.qrRevealStyle === "blocks"
        ? r.qrRevealStyle
        : base.qrRevealStyle,
  };
}

export function etiquetaPresetVisor3D(preset?: string): string {
  switch (preset) {
    case "warm_sand":
      return "Arena cálida";
    case "transparent":
      return "Transparente";
    case "archaeological":
      return "Arqueológico";
    case "museum_night":
      return "Museo oscuro";
    case "studio":
      return "Estudio claro";
    case "outdoor":
      return "Exterior día";
    case "custom":
      return "Personalizado";
    default:
      return "Automático";
  }
}

export const DURACION_QR_DEFECTO_SEG = 900;
export const DURACION_QR_MIN_SEG = 10;
export const DURACION_QR_MAX_SEG = 86400;

export const PRESETS_DURACION_QR_SEG = [
  30, 60, 120, 300, 600, 900, 1800, 3600,
] as const;

export function normalizarDuracionQrSegundos(raw?: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return DURACION_QR_DEFECTO_SEG;
  return Math.min(
    DURACION_QR_MAX_SEG,
    Math.max(DURACION_QR_MIN_SEG, Math.round(num)),
  );
}

export function formatearDuracionQr(segundos: number): string {
  const seg = normalizarDuracionQrSegundos(segundos);
  if (seg < 60) return `${seg} s`;
  if (seg % 3600 === 0) return `${seg / 3600} h`;
  if (seg % 60 === 0) return `${seg / 60} min`;
  if (seg > 3600) {
    const h = Math.floor(seg / 3600);
    const m = Math.floor((seg % 3600) / 60);
    return m > 0 ? `${h} h ${m} min` : `${h} h`;
  }
  const min = Math.floor(seg / 60);
  const rem = seg % 60;
  return `${min} min ${rem} s`;
}

export type ModoFondoVisitantes3D =
  | "defecto"
  | "destino"
  | "personalizado"
  | "solido";

export const IMAGEN_FONDO_VISITANTES_DEFECTO =
  "/fondos/escenario-visitantes-3d.jpg";

export const OSCURIDAD_FONDO_DEFECTO = 24;

export const FONDOS_GALERIA_MUNAY: ReadonlyArray<{
  id: string;
  titulo: string;
  subtitulo: string;
  url: string;
}> = [
  {
    id: "escenario_munay",
    titulo: "Galería Museo Munay",
    subtitulo: "Escenario 3D por defecto",
    url: IMAGEN_FONDO_VISITANTES_DEFECTO,
  },
  {
    id: "tucume",
    titulo: "Pirámides de Túcume",
    subtitulo: "Museo de sitio",
    url: "/destinos/tucume-museo.webp",
  },
  {
    id: "sipan",
    titulo: "Tumbas Reales de Sipán",
    subtitulo: "Fachada Mochica",
    url: "/destinos/tumbas-reales-exterior.webp",
  },
  {
    id: "pomac",
    titulo: "Bosque de Pómac",
    subtitulo: "Paisaje Lambayeque",
    url: "/destinos/bosque-de-pomac-paisaje.webp",
  },
];

export function sanitizarUrlImagenFondo(raw?: string | null): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {
    // URL no válida
  }
  return null;
}

export function resolverFondoVisitantes3D(params: {
  modo?: unknown;
  urlPersonalizada?: unknown;
  oscuridad?: unknown;
  imagenDestinoUrl?: string | null;
  parametroQuery?: string | null;
}): {
  modo: ModoFondoVisitantes3D;
  usarImagen: boolean;
  imagenUrl: string | null;
  oscuridad: number;
} {
  const numOsc = Number(params.oscuridad);
  const oscuridad = Number.isFinite(numOsc)
    ? Math.max(0, Math.min(85, Math.round(numOsc)))
    : OSCURIDAD_FONDO_DEFECTO;

  const query =
    typeof params.parametroQuery === "string"
      ? params.parametroQuery.trim()
      : "";

  if (query) {
    const qLower = query.toLowerCase();
    if (qLower === "solido" || qLower === "ninguno" || qLower === "none") {
      return { modo: "solido", usarImagen: false, imagenUrl: null, oscuridad };
    }
    if (qLower === "destino") {
      const destUrl = sanitizarUrlImagenFondo(params.imagenDestinoUrl);
      return {
        modo: "destino",
        usarImagen: true,
        imagenUrl: destUrl || IMAGEN_FONDO_VISITANTES_DEFECTO,
        oscuridad,
      };
    }
    if (qLower === "defecto") {
      return {
        modo: "defecto",
        usarImagen: true,
        imagenUrl: IMAGEN_FONDO_VISITANTES_DEFECTO,
        oscuridad,
      };
    }
    const urlQuery = sanitizarUrlImagenFondo(query);
    if (urlQuery) {
      return {
        modo: "personalizado",
        usarImagen: true,
        imagenUrl: urlQuery,
        oscuridad,
      };
    }
  }

  const modoRaw = typeof params.modo === "string" ? params.modo : "defecto";
  const modo: ModoFondoVisitantes3D =
    modoRaw === "destino" ||
    modoRaw === "personalizado" ||
    modoRaw === "solido" ||
    modoRaw === "defecto"
      ? modoRaw
      : "defecto";

  if (modo === "solido") {
    return { modo: "solido", usarImagen: false, imagenUrl: null, oscuridad };
  }

  if (modo === "destino") {
    const urlDestino = sanitizarUrlImagenFondo(params.imagenDestinoUrl);
    return {
      modo: "destino",
      usarImagen: true,
      imagenUrl: urlDestino || IMAGEN_FONDO_VISITANTES_DEFECTO,
      oscuridad,
    };
  }

  if (modo === "personalizado") {
    const urlCustom = sanitizarUrlImagenFondo(
      typeof params.urlPersonalizada === "string"
        ? params.urlPersonalizada
        : null,
    );
    return {
      modo: "personalizado",
      usarImagen: true,
      imagenUrl: urlCustom || IMAGEN_FONDO_VISITANTES_DEFECTO,
      oscuridad,
    };
  }

  return {
    modo: "defecto",
    usarImagen: true,
    imagenUrl: IMAGEN_FONDO_VISITANTES_DEFECTO,
    oscuridad,
  };
}
