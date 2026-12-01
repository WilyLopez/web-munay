"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import QRCode from "qrcode";
import { Icono } from "@/features/ui/iconos";
import {
  FONDOS_ESCENARIO_CSS,
  normalizarViewerConfig,
  OSCURIDAD_FONDO_DEFECTO,
  sanitizarUrlImagenFondo,
  type PoseCamara3D,
  type ViewerConfig3D,
} from "./config-visor-3d";
import { URL_BASE_API_QR3D } from "./servicio-api-qr3d";

export type EstiloComposicion = "bloques" | "modelo_personalizado";

export interface ConfiguracionLuz3D {
  luzPreset?: string;
  sunAzimuth?: number;
  sunElevation?: number;
  sunIntensity?: number;
  ambientIntensity?: number;
  exposure?: number;
}

export interface Qr3dViewerElement extends HTMLElement {
  setViewerConfig?: (
    cfg: Partial<ViewerConfig3D>,
    opts?: { applyCamera?: boolean; fromStudio?: boolean },
  ) => void;
  getViewerConfig?: () => ViewerConfig3D;
  getCameraPose?: () => PoseCamara3D | null;
  resetCameraPose?: () => void;
  enterAerialScanMode?: (opts?: { style?: "blocks" | "fade" }) => Promise<void>;
  exitAerialScanMode?: (opts?: { style?: "blocks" | "fade" }) => void;
  setPaused?: (paused: boolean) => void;
  setExternalQr?: (payload: {
    size: number;
    modules: number[];
    dataUrl: string;
  }) => void;
  clearExternalQr?: () => void;
  isAerialMode?: boolean;
}

const cargadoresScript = new Map<string, Promise<boolean>>();

function cargarWidgetQr3D(apiBaseUrl: string): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (customElements.get("qr-3d-viewer")) return Promise.resolve(true);

  const src = `${apiBaseUrl.replace(/\/+$/, "")}/widget/3dqr-viewer.js`;
  const existente = cargadoresScript.get(src);
  if (existente) return existente;

  const promesa = new Promise<boolean>((resolve) => {
    const scriptExistente = document.querySelector<HTMLScriptElement>(
      `script[data-qr3d-widget="${src}"]`,
    );
    if (scriptExistente) {
      if (customElements.get("qr-3d-viewer")) {
        resolve(true);
        return;
      }
      scriptExistente.addEventListener("load", () =>
        resolve(Boolean(customElements.get("qr-3d-viewer"))),
      );
      scriptExistente.addEventListener("error", () => resolve(false));
      return;
    }

    const script = document.createElement("script");
    script.type = "module";
    script.src = src;
    script.dataset.qr3dWidget = src;
    script.onload = () => {
      void customElements
        .whenDefined("qr-3d-viewer")
        .then(() => resolve(true))
        .catch(() => resolve(Boolean(customElements.get("qr-3d-viewer"))));
    };
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  cargadoresScript.set(src, promesa);
  return promesa;
}

type PropsVisorQr3D = {
  urlVisita: string;
  nombreDestino: string;
  slugDestino?: string;
  qrId3d?: string | null;
  api3dUrl?: string;
  onAlternarModoPlano?: () => void;
  onAbrirEstudio?: () => void;
  modeloGlbUrl?: string | null;
  imagenAsignadaUrl?: string | null;
  colorPrimario?: string;
  configLuz?: ConfiguracionLuz3D;
  viewerConfig?: Partial<ViewerConfig3D>;
  estiloInicial?: EstiloComposicion;
  permitirSelectorEstilo?: boolean;
  permitirAgrandar?: boolean;
  ocultarPie?: boolean;
  ocultarControlesBarra?: boolean;
  ocultarPista?: boolean;
  pantallaCompletaEscenario?: boolean;
  transparente?: boolean;
  pausado?: boolean;
  fondoImagenUrl?: string | null;
  fondoOscuridad?: number;
  claveRecarga?: string | number;
  alturaClase?: string;
  claseContenedor?: string;
  onViewerInstancia?: (el: Qr3dViewerElement | null) => void;
  onConfigToolbarChange?: (parcial: Partial<ViewerConfig3D>) => void;
};

type EstadoCamara = "perspectiva" | "transicion" | "aerea";

interface BloqueAnimFallback {
  x: number;
  z: number;
  baseY: number;
  baseSY: number;
  finalY: number;
  finalSY: number;
  burstY: number;
  dx: number;
  dz: number;
  rx: number;
  ry: number;
  delay: number;
  modCol: THREE.Color;
  qrCol: THREE.Color;
}

export function VisorQr3D({
  urlVisita,
  nombreDestino,
  slugDestino,
  qrId3d,
  api3dUrl = URL_BASE_API_QR3D,
  onAlternarModoPlano,
  onAbrirEstudio,
  modeloGlbUrl,
  imagenAsignadaUrl,
  colorPrimario = "#14312b",
  configLuz,
  viewerConfig,
  permitirAgrandar = true,
  ocultarPie = false,
  ocultarControlesBarra = false,
  ocultarPista = false,
  pantallaCompletaEscenario = false,
  transparente = false,
  pausado = false,
  fondoImagenUrl = null,
  fondoOscuridad = OSCURIDAD_FONDO_DEFECTO,
  claveRecarga = "",
  alturaClase = "h-[360px] sm:h-[420px]",
  claseContenedor = "",
  onViewerInstancia,
  onConfigToolbarChange,
}: PropsVisorQr3D) {
  const [ampliado, setAmpliado] = useState(false);
  const estaPausado = Boolean(pausado || ampliado);
  const fondoImgSegura = useMemo(
    () => sanitizarUrlImagenFondo(fondoImagenUrl),
    [fondoImagenUrl],
  );
  const transparenteEfectivo = Boolean(transparente || fondoImgSegura);

  const cfgEfectiva = useMemo(() => {
    const base = normalizarViewerConfig(viewerConfig, configLuz);
    return {
      ...base,
      ...(ocultarControlesBarra ? { showToolbar: false } : {}),
      ...(ocultarPista ? { showHint: false } : {}),
      ...(transparenteEfectivo
        ? {
            backgroundPreset: "transparent" as const,
            uiTheme: base.uiTheme === "auto" ? ("dark" as const) : base.uiTheme,
          }
        : {}),
    };
  }, [
    viewerConfig,
    configLuz,
    ocultarControlesBarra,
    ocultarPista,
    transparenteEfectivo,
  ]);

  const [widgetListo, setWidgetListo] = useState(false);
  const [widgetFallo, setWidgetFallo] = useState(false);
  const [notifRenovado, setNotifRenovado] = useState(false);
  const urlPreviaRef = useRef(urlVisita);

  const usarWidgetApi3D = Boolean(qrId3d) && widgetListo && !widgetFallo;
  const esperandoWidget = Boolean(qrId3d) && !widgetListo && !widgetFallo;

  // Cargar Web Component <qr-3d-viewer> desde api-3Dqr cuando haya qrId3d
  useEffect(() => {
    if (!qrId3d) return;
    let cancelado = false;
    void cargarWidgetQr3D(api3dUrl).then((ok) => {
      if (cancelado) return;
      if (ok) {
        setWidgetListo(true);
        setWidgetFallo(false);
      } else {
        setWidgetFallo(true);
      }
    });
    return () => {
      cancelado = true;
    };
  }, [qrId3d, api3dUrl]);

  // Mostrar aviso sutil cuando el QR dinámico se renueva
  useEffect(() => {
    if (urlPreviaRef.current && urlPreviaRef.current !== urlVisita) {
      urlPreviaRef.current = urlVisita;
      const tShow = window.setTimeout(() => setNotifRenovado(true), 0);
      const tHide = window.setTimeout(() => setNotifRenovado(false), 2600);
      return () => {
        window.clearTimeout(tShow);
        window.clearTimeout(tHide);
      };
    }
    urlPreviaRef.current = urlVisita;
  }, [urlVisita]);

  // Cerrar vista ampliada con Escape
  useEffect(() => {
    if (!ampliado) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAmpliado(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ampliado]);

  // ===========================================================================
  // MODO PRIMARIO: Web Component <qr-3d-viewer> oficial de api-3Dqr
  // ===========================================================================
  const hostWidgetRef = useRef<HTMLDivElement>(null);
  const widgetElRef = useRef<Qr3dViewerElement | null>(null);
  const cfgRef = useRef(cfgEfectiva);
  const onConfigToolbarChangeRef = useRef(onConfigToolbarChange);
  const onViewerInstanciaRef = useRef(onViewerInstancia);
  const flagsWidgetRef = useRef({
    ocultarControlesBarra,
    ocultarPista,
    pantallaCompletaEscenario,
    transparenteEfectivo,
    estaPausado,
  });

  useEffect(() => {
    cfgRef.current = cfgEfectiva;
    onConfigToolbarChangeRef.current = onConfigToolbarChange;
    onViewerInstanciaRef.current = onViewerInstancia;
    flagsWidgetRef.current = {
      ocultarControlesBarra,
      ocultarPista,
      pantallaCompletaEscenario,
      transparenteEfectivo,
      estaPausado,
    };
  }, [
    cfgEfectiva,
    onConfigToolbarChange,
    onViewerInstancia,
    ocultarControlesBarra,
    ocultarPista,
    pantallaCompletaEscenario,
    transparenteEfectivo,
    estaPausado,
  ]);

  const sincronizarQrEnWidget = useCallback(
    async (el: Qr3dViewerElement | null) => {
      if (!el || typeof el.setExternalQr !== "function") return;
      const texto = urlVisita || "https://munay.pe";
      try {
        const qr = QRCode.create(texto, { errorCorrectionLevel: "H" });
        const dataUrl = await QRCode.toDataURL(texto, {
          errorCorrectionLevel: "H",
          margin: 2,
          width: 512,
          color: {
            dark: colorPrimario || "#14312b",
            light: "#ffffff",
          },
        });
        el.setExternalQr({
          size: qr.modules.size,
          modules: Array.from(qr.modules.data),
          dataUrl,
        });
      } catch {
        // Ignorar si la generación falla temporalmente
      }
    },
    [urlVisita, colorPrimario],
  );

  useEffect(() => {
    if (!usarWidgetApi3D || !qrId3d) return;
    const contenedor = hostWidgetRef.current;
    if (!contenedor) return;

    contenedor.innerHTML = "";
    const el = document.createElement("qr-3d-viewer") as Qr3dViewerElement;
    el.setAttribute("qr-id", qrId3d);
    el.setAttribute("api-url", api3dUrl.replace(/\/+$/, ""));
    el.setAttribute("width", "100%");
    el.setAttribute("height", "100%");
    const flags = flagsWidgetRef.current;
    if (flags.ocultarControlesBarra) el.setAttribute("hide-toolbar", "true");
    if (flags.ocultarPista) el.setAttribute("hide-hint", "true");
    if (flags.pantallaCompletaEscenario) el.setAttribute("flat", "true");
    if (flags.transparenteEfectivo) el.setAttribute("transparent", "true");
    if (flags.estaPausado) el.setAttribute("paused", "true");
    el.setAttribute("viewer-config", JSON.stringify(cfgRef.current));
    el.style.width = "100%";
    el.style.height = "100%";
    el.style.display = "block";

    const onReady = () => {
      void sincronizarQrEnWidget(el);
      if (typeof el.setViewerConfig === "function") {
        el.setViewerConfig(cfgRef.current, {
          fromStudio: true,
          applyCamera: Boolean(cfgRef.current.cameraPose),
        });
      }
    };
    const onCfgChange = (ev: Event) => {
      const detail = (ev as CustomEvent<Partial<ViewerConfig3D>>).detail;
      if (detail && onConfigToolbarChangeRef.current) {
        onConfigToolbarChangeRef.current(detail);
      }
    };

    el.addEventListener("viewer-ready", onReady);
    el.addEventListener("viewer-config-change", onCfgChange);
    contenedor.appendChild(el);
    widgetElRef.current = el;
    onViewerInstanciaRef.current?.(el);
    void sincronizarQrEnWidget(el);

    return () => {
      el.removeEventListener("viewer-ready", onReady);
      el.removeEventListener("viewer-config-change", onCfgChange);
      contenedor.innerHTML = "";
      widgetElRef.current = null;
      onViewerInstanciaRef.current?.(null);
    };
  }, [
    usarWidgetApi3D,
    qrId3d,
    api3dUrl,
    nombreDestino,
    sincronizarQrEnWidget,
    claveRecarga,
  ]);

  useEffect(() => {
    if (!usarWidgetApi3D) return;
    void sincronizarQrEnWidget(widgetElRef.current);
  }, [usarWidgetApi3D, sincronizarQrEnWidget]);

  useEffect(() => {
    if (!usarWidgetApi3D) return;
    const el = widgetElRef.current;
    if (!el) return;
    if (ocultarControlesBarra) el.setAttribute("hide-toolbar", "true");
    else el.removeAttribute("hide-toolbar");
    if (ocultarPista) el.setAttribute("hide-hint", "true");
    else el.removeAttribute("hide-hint");
    if (pantallaCompletaEscenario) el.setAttribute("flat", "true");
    else el.removeAttribute("flat");
    if (transparenteEfectivo) el.setAttribute("transparent", "true");
    else el.removeAttribute("transparent");
    if (estaPausado) el.setAttribute("paused", "true");
    else el.removeAttribute("paused");
    if (typeof el.setPaused === "function") {
      el.setPaused(estaPausado);
    }
    if (typeof el.setViewerConfig === "function") {
      el.setViewerConfig(cfgEfectiva, {
        fromStudio: true,
        applyCamera: false,
      });
    }
  }, [
    usarWidgetApi3D,
    cfgEfectiva,
    ocultarControlesBarra,
    ocultarPista,
    pantallaCompletaEscenario,
    transparenteEfectivo,
    estaPausado,
  ]);

  // ===========================================================================
  // MODO RESPALDO LOCAL THREE.JS (con animación 3D de bloques y ajustes estéticos)
  // ===========================================================================
  const contenedorRef = useRef<HTMLDivElement>(null);
  const [vistaActual, setVistaActual] = useState<EstadoCamara>("perspectiva");
  const [destinoVista, setDestinoVista] = useState<"aerea" | "perspectiva">(
    "perspectiva",
  );
  const [cargandoFallback, setCargandoFallback] = useState(true);
  const vistaActualRef = useRef<EstadoCamara>("perspectiva");
  const cfgFallbackRef = useRef(cfgEfectiva);
  const pausadoFallbackRef = useRef(estaPausado);
  const reanudarFallbackRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    cfgFallbackRef.current = cfgEfectiva;
  }, [cfgEfectiva]);
  useEffect(() => {
    pausadoFallbackRef.current = estaPausado;
    if (!estaPausado) {
      reanudarFallbackRef.current?.();
    }
  }, [estaPausado]);

  const escenaRef = useRef<THREE.Scene | null>(null);
  const camaraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const renderizadorRef = useRef<THREE.WebGLRenderer | null>(null);
  const solRef = useRef<THREE.DirectionalLight | null>(null);
  const luzAmbienteRef = useRef<THREE.AmbientLight | null>(null);
  const grupoActivoRef = useRef<THREE.Group | null>(null);
  const mallaQrRef = useRef<THREE.Mesh | null>(null);
  const bloquesQrRef = useRef<THREE.InstancedMesh | null>(null);
  const datosBloquesRef = useRef<BloqueAnimFallback[] | null>(null);
  const baseQrPlacaRef = useRef<THREE.Mesh | null>(null);
  const aristasSmartRef = useRef<THREE.LineSegments[]>([]);
  const materialesDinamicosRef = useRef<THREE.Material[]>([]);

  const progresoTransicion = useRef(0);
  const destinoCamara = useRef<"aerea" | "perspectiva">("perspectiva");
  const anguloRotacionAuto = useRef(0.4);
  const arrastrandoRef = useRef(false);
  const mousePrevRef = useRef({ x: 0, y: 0 });
  const rotacionUsuarioRef = useRef({ x: 0.55, y: 0.4 });
  const reduceMovimientoRef = useRef(false);

  const POSICION_AEREA = useRef(new THREE.Vector3(0, 36, 1.8));
  const TARGET_CENTRO = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    if (typeof window !== "undefined") {
      reduceMovimientoRef.current = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
    }
  }, []);

  // Actualizar luces y aristas en caliente en el fallback
  useEffect(() => {
    if (usarWidgetApi3D) return;
    const sol = solRef.current;
    const amb = luzAmbienteRef.current;
    const rend = renderizadorRef.current;
    if (!sol || !amb || !rend) return;

    const azRad = THREE.MathUtils.degToRad(cfgEfectiva.sunAzimuth);
    const elRad = THREE.MathUtils.degToRad(cfgEfectiva.sunElevation);
    const cosEl = Math.cos(elRad);
    const sunDist = 45;
    const rotY =
      cfgEfectiva.sunMode === "model" && grupoActivoRef.current
        ? grupoActivoRef.current.rotation.y
        : 0;

    const vec = new THREE.Vector3(
      sunDist * Math.sin(azRad) * cosEl,
      sunDist * Math.sin(elRad),
      -sunDist * Math.cos(azRad) * cosEl,
    );
    if (rotY !== 0) vec.applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
    sol.position.copy(vec);
    sol.intensity = cfgEfectiva.sunIntensity;
    amb.intensity = cfgEfectiva.ambientIntensity * 1.5;
    rend.toneMappingExposure = cfgEfectiva.exposure;

    for (const edge of aristasSmartRef.current) {
      edge.visible = cfgEfectiva.edgeMode !== "off";
    }
  }, [usarWidgetApi3D, cfgEfectiva]);

  const irAAerea = useCallback(() => {
    destinoCamara.current = "aerea";
    setDestinoVista("aerea");
    vistaActualRef.current = "transicion";
    setVistaActual("transicion");
  }, []);

  const irAPerspectiva = useCallback(() => {
    destinoCamara.current = "perspectiva";
    setDestinoVista("perspectiva");
    vistaActualRef.current = "transicion";
    setVistaActual("transicion");
  }, []);

  useEffect(() => {
    if (usarWidgetApi3D || esperandoWidget) return;
    const contenedor = contenedorRef.current;
    if (!contenedor) return;

    let cancelado = false;
    const timerCargando = window.setTimeout(() => {
      if (!cancelado) setCargandoFallback(true);
    }, 0);

    const escena = new THREE.Scene();
    escenaRef.current = escena;

    const ancho = contenedor.clientWidth || 360;
    const alto = contenedor.clientHeight || 360;
    const camara = new THREE.PerspectiveCamera(45, ancho / alto, 0.1, 150);
    camaraRef.current = camara;

    const renderizador = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    renderizador.setSize(ancho, alto);
    renderizador.setPixelRatio(Math.min(window.devicePixelRatio, 1.25));
    renderizador.shadowMap.enabled = true;
    renderizador.shadowMap.type = THREE.PCFSoftShadowMap;
    renderizador.outputColorSpace = THREE.SRGBColorSpace;
    renderizador.toneMapping = THREE.ACESFilmicToneMapping;
    renderizador.toneMappingExposure = cfgFallbackRef.current.exposure;

    contenedor.appendChild(renderizador.domElement);
    renderizadorRef.current = renderizador;

    const luzAmbiente = new THREE.AmbientLight(
      0xfff6ea,
      cfgFallbackRef.current.ambientIntensity * 1.5,
    );
    escena.add(luzAmbiente);
    luzAmbienteRef.current = luzAmbiente;

    const sol = new THREE.DirectionalLight(
      0xffeedd,
      cfgFallbackRef.current.sunIntensity,
    );
    const azRad = THREE.MathUtils.degToRad(cfgFallbackRef.current.sunAzimuth);
    const elRad = THREE.MathUtils.degToRad(cfgFallbackRef.current.sunElevation);
    const cosEl = Math.cos(elRad);
    const sunDist = 45;
    sol.position.set(
      sunDist * Math.sin(azRad) * cosEl,
      sunDist * Math.sin(elRad),
      -sunDist * Math.cos(azRad) * cosEl,
    );
    sol.castShadow = true;
    sol.shadow.mapSize.width = 1024;
    sol.shadow.mapSize.height = 1024;
    sol.shadow.bias = -0.0005;
    escena.add(sol);
    solRef.current = sol;

    const luzRebote = new THREE.DirectionalLight(0xa5c4d4, 0.35);
    luzRebote.position.set(-16, 20, -16);
    escena.add(luzRebote);

    const grupoRaiz = new THREE.Group();
    escena.add(grupoRaiz);
    grupoActivoRef.current = grupoRaiz;
    aristasSmartRef.current = [];
    materialesDinamicosRef.current = [];

    const qr = QRCode.create(urlVisita || "https://munay.pe", {
      errorCorrectionLevel: "H",
    });
    const N = qr.modules.size;
    const margen = 2;
    const total = N + margen * 2;
    const ladoQr = 24;
    const cell = ladoQr / total;

    // Construir plano QR (para modo fade) y bloques 3D (para animación blocks)
    const construirBloquesQr = (coloresModelo?: THREE.Color[]) => {
      if (bloquesQrRef.current) {
        escena.remove(bloquesQrRef.current);
        bloquesQrRef.current.geometry.dispose();
        (bloquesQrRef.current.material as THREE.Material).dispose();
        bloquesQrRef.current = null;
      }
      if (baseQrPlacaRef.current) {
        escena.remove(baseQrPlacaRef.current);
        baseQrPlacaRef.current.geometry.dispose();
        (baseQrPlacaRef.current.material as THREE.Material).dispose();
        baseQrPlacaRef.current = null;
      }

      const geoBloque = new THREE.BoxGeometry(cell, cell, cell);
      const matBloque = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        toneMapped: false,
      });
      const count = N * N;
      const inst = new THREE.InstancedMesh(geoBloque, matBloque, count);
      inst.visible = false;
      inst.frustumCulled = false;
      escena.add(inst);
      bloquesQrRef.current = inst;

      const placaGeo = new THREE.BoxGeometry(ladoQr, 0.35, ladoQr);
      const placaMat = new THREE.MeshStandardMaterial({
        color: 0xf6efe4,
        roughness: 0.85,
      });
      const placa = new THREE.Mesh(placaGeo, placaMat);
      placa.position.set(0, 6.2, 0);
      placa.visible = false;
      escena.add(placa);
      baseQrPlacaRef.current = placa;

      const hash = (a: number, b: number) => {
        const val = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
        return val - Math.floor(val);
      };

      const colOscuro = new THREE.Color(colorPrimario || "#14312b");
      const colClaro = new THREE.Color("#f6efe4");
      const colTierra = new THREE.Color("#b88d5d");
      const lista: BloqueAnimFallback[] = [];
      const tmpObj = new THREE.Object3D();

      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          const i = r * N + c;
          const bit = qr.modules.get(r, c);
          const x = -ladoQr * 0.5 + (c + margen + 0.5) * cell;
          const z = -ladoQr * 0.5 + (r + margen + 0.5) * cell;
          const h1 = hash(r, c);
          const h2 = hash(r + 17, c + 31);
          const h3 = hash(r + 53, c + 11);
          const radial = Math.min(
            1,
            Math.hypot(c / N - 0.5, r / N - 0.5) * 1.45,
          );
          const modCol = (coloresModelo && coloresModelo[i]) || colTierra;
          const qrCol = bit ? colOscuro : colClaro;
          const finalSY = bit ? 0.72 : 0.22;
          const baseSY = 1.1 + h1 * 2.4;

          lista.push({
            x,
            z,
            baseY: 0.8 + baseSY * cell * 0.5,
            baseSY,
            finalY: 6.38 + (cell * finalSY) * 0.5,
            finalSY,
            burstY: 8.5 + h1 * 6.5,
            dx: x * (0.16 + h2 * 0.25),
            dz: z * (0.16 + h3 * 0.25),
            rx: (h1 - 0.5) * Math.PI * 1.6,
            ry: (h2 - 0.5) * Math.PI * 1.6,
            delay: 0.22 * radial,
            modCol: modCol.clone(),
            qrCol: qrCol.clone(),
          });

          tmpObj.position.set(x, 0.8, z);
          tmpObj.scale.set(0.92, baseSY, 0.92);
          tmpObj.updateMatrix();
          inst.setMatrixAt(i, tmpObj.matrix);
          inst.setColorAt(i, modCol);
        }
      }

      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      datosBloquesRef.current = lista;
    };

    const modeloGlbResuelto = (() => {
      if (!modeloGlbUrl) return null;
      const valor = modeloGlbUrl.trim();
      if (!valor) return null;
      if (/^(https?:|\/|blob:|data:)/i.test(valor)) return valor;
      if (qrId3d) {
        return `${api3dUrl.replace(/\/+$/, "")}/api/qr/${encodeURIComponent(qrId3d)}/model`;
      }
      return null;
    })();

    if (modeloGlbResuelto) {
      const loader = new GLTFLoader();
      loader.load(
        modeloGlbResuelto,
        (gltf) => {
          if (cancelado) return;
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const sizeObj = new THREE.Vector3();
          box.getSize(sizeObj);
          const maxDim = Math.max(sizeObj.x, sizeObj.y, sizeObj.z) || 1;
          const scale = 22 / maxDim;
          gltf.scene.scale.set(scale, scale, scale);
          const center = new THREE.Vector3();
          box.getCenter(center);
          gltf.scene.position.set(
            -center.x * scale,
            (box.min.y < 0 ? -box.min.y * scale : 0) + 0.2,
            -center.z * scale,
          );

          const edgeMat = new THREE.LineBasicMaterial({
            color: 0x0f1218,
            transparent: true,
            opacity: 0.38,
          });

          gltf.scene.traverse((child) => {
            if ((child as THREE.Mesh).isMesh) {
              const mesh = child as THREE.Mesh;
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              if (mesh.material) {
                const mats = Array.isArray(mesh.material)
                  ? mesh.material
                  : [mesh.material];
                mats.forEach((m) => {
                  m.transparent = true;
                  materialesDinamicosRef.current.push(m);
                });
              }
              if (mesh.geometry) {
                const edgesGeo = new THREE.EdgesGeometry(mesh.geometry, 40);
                const lines = new THREE.LineSegments(edgesGeo, edgeMat);
                lines.visible = cfgFallbackRef.current.edgeMode !== "off";
                mesh.add(lines);
                aristasSmartRef.current.push(lines);
              }
            }
          });
          grupoRaiz.add(gltf.scene);
          construirBloquesQr();
          setCargandoFallback(false);
        },
        undefined,
        () => {
          if (!cancelado) {
            construirBloquesQr();
            setCargandoFallback(false);
          }
        },
      );
    } else {
      const matVerdeMunay = new THREE.MeshStandardMaterial({
        color: 0x14312b,
        roughness: 0.6,
        transparent: true,
      });
      const matPiedraBase = new THREE.MeshStandardMaterial({
        color: 0x3e4c5b,
        roughness: 0.8,
        transparent: true,
      });
      materialesDinamicosRef.current = [matVerdeMunay, matPiedraBase];

      const pedestal = new THREE.Mesh(
        new THREE.BoxGeometry(14, 2.4, 14),
        matVerdeMunay,
      );
      pedestal.position.y = 1.2;
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      grupoRaiz.add(pedestal);

      const zocalo = new THREE.Mesh(
        new THREE.BoxGeometry(18, 0.8, 18),
        matPiedraBase,
      );
      zocalo.position.y = 0.4;
      zocalo.castShadow = true;
      zocalo.receiveShadow = true;
      grupoRaiz.add(zocalo);

      if (imagenAsignadaUrl) {
        const loaderTex = new THREE.TextureLoader();
        loaderTex.setCrossOrigin("anonymous");
        loaderTex.load(
          imagenAsignadaUrl,
          (textura) => {
            if (cancelado) return;
            textura.colorSpace = THREE.SRGBColorSpace;
            const matImagen = new THREE.MeshBasicMaterial({
              map: textura,
              transparent: true,
            });
            materialesDinamicosRef.current.push(matImagen);
            const marco = new THREE.Mesh(
              new THREE.BoxGeometry(8.4, 6.2, 0.4),
              matPiedraBase,
            );
            marco.position.set(0, 5.8, -1.0);
            marco.castShadow = true;
            grupoRaiz.add(marco);
            const lienzo = new THREE.Mesh(
              new THREE.PlaneGeometry(7.8, 5.6),
              matImagen,
            );
            lienzo.position.set(0, 5.8, -0.78);
            grupoRaiz.add(lienzo);
          },
          undefined,
          () => {},
        );
      }

      construirBloquesQr();
      window.setTimeout(() => {
        if (!cancelado) setCargandoFallback(false);
      }, 0);
    }

    // Plano QR para modo fade
    const resolucion = 512;
    const canvasTextura = document.createElement("canvas");
    canvasTextura.width = resolucion;
    canvasTextura.height = resolucion;
    const ctx = canvasTextura.getContext("2d");
    if (ctx) {
      const mPx = 28;
      const tamUtil = resolucion - mPx * 2;
      const modPx = tamUtil / N;
      ctx.fillStyle = "#f6efe4";
      ctx.fillRect(0, 0, resolucion, resolucion);
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (!qr.modules.get(r, c)) continue;
          ctx.fillStyle = colorPrimario || "#14312b";
          ctx.fillRect(
            mPx + c * modPx,
            mPx + r * modPx,
            modPx + 0.3,
            modPx + 0.3,
          );
        }
      }
    }
    const texturaQr = new THREE.CanvasTexture(canvasTextura);
    const mallaQr = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshBasicMaterial({
        map: texturaQr,
        transparent: true,
        opacity: 0,
      }),
    );
    mallaQr.rotation.x = -Math.PI / 2;
    mallaQr.position.y = 0.2;
    mallaQr.visible = false;
    escena.add(mallaQr);
    mallaQrRef.current = mallaQr;

    const tmpObj = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
    const easeInOut = (x: number) =>
      x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

    let frameId = 0;
    const animate = () => {
      if (cancelado || pausadoFallbackRef.current) {
        frameId = 0;
        return;
      }
      frameId = requestAnimationFrame(animate);
      const cfg = cfgFallbackRef.current;
      const paso = cfg.cameraMode === "direct" ? 0.14 : 0.025;

      if (destinoCamara.current === "aerea") {
        progresoTransicion.current = Math.min(1, progresoTransicion.current + paso);
      } else {
        progresoTransicion.current = Math.max(0, progresoTransicion.current - paso);
      }

      const t = progresoTransicion.current;
      const tSuave = t * t * (3 - 2 * t);

      if (t >= 0.999 && vistaActualRef.current !== "aerea") {
        vistaActualRef.current = "aerea";
        setVistaActual("aerea");
      } else if (t <= 0.001 && vistaActualRef.current !== "perspectiva") {
        vistaActualRef.current = "perspectiva";
        setVistaActual("perspectiva");
      }

      if (
        cfg.autoRotate &&
        t < 0.05 &&
        !arrastrandoRef.current &&
        !reduceMovimientoRef.current
      ) {
        anguloRotacionAuto.current += 0.0035;
      }

      const anguloH = anguloRotacionAuto.current + rotacionUsuarioRef.current.y;
      const elevacion = rotacionUsuarioRef.current.x;
      const distPersp = 32;
      const posXPersp = distPersp * Math.sin(anguloH) * Math.cos(elevacion);
      const posYPersp = Math.max(10, distPersp * Math.sin(elevacion));
      const posZPersp = distPersp * Math.cos(anguloH) * Math.cos(elevacion);

      camara.position.x = THREE.MathUtils.lerp(
        posXPersp,
        POSICION_AEREA.current.x,
        tSuave,
      );
      camara.position.y = THREE.MathUtils.lerp(
        posYPersp,
        POSICION_AEREA.current.y,
        tSuave,
      );
      camara.position.z = THREE.MathUtils.lerp(
        posZPersp,
        POSICION_AEREA.current.z,
        tSuave,
      );
      camara.lookAt(TARGET_CENTRO.current);

      const usarBloques =
        cfg.qrRevealStyle !== "fade" &&
        Boolean(bloquesQrRef.current && datosBloquesRef.current);

      if (usarBloques && bloquesQrRef.current && datosBloquesRef.current) {
        if (mallaQrRef.current) mallaQrRef.current.visible = false;
        const mostrarBloques = t > 0.02;
        bloquesQrRef.current.visible = mostrarBloques;
        grupoRaiz.visible = t < 0.05;

        if (baseQrPlacaRef.current) {
          if (t > 0.68) {
            const bs = Math.max(0.01, easeOut((t - 0.68) / 0.32));
            baseQrPlacaRef.current.visible = true;
            baseQrPlacaRef.current.scale.set(bs, 1, bs);
          } else {
            baseQrPlacaRef.current.visible = false;
          }
        }

        if (mostrarBloques) {
          const lista = datosBloquesRef.current;
          for (let i = 0; i < lista.length; i++) {
            const b = lista[i];
            const p = Math.max(
              0,
              Math.min(1, (t - b.delay) / Math.max(0.01, 1 - b.delay)),
            );
            if (p < 0.22) {
              tmpObj.position.set(b.x, b.baseY, b.z);
              tmpObj.rotation.set(0, 0, 0);
              tmpObj.scale.set(0.94, b.baseSY, 0.94);
              tmpCol.copy(b.modCol);
            } else if (p < 0.56) {
              const u = easeOut((p - 0.22) / 0.34);
              tmpObj.position.set(
                b.x + b.dx * u,
                b.baseY + (b.burstY - b.baseY) * u,
                b.z + b.dz * u,
              );
              tmpObj.rotation.set(b.rx * u, b.ry * u, 0);
              tmpObj.scale.set(0.9, b.baseSY * (1 - u) + 0.88 * u, 0.9);
              tmpCol.copy(b.modCol).lerp(b.qrCol, u * 0.4);
            } else {
              const u = easeInOut((p - 0.56) / 0.44);
              tmpObj.position.set(
                b.x + b.dx * (1 - u),
                b.burstY + (b.finalY - b.burstY) * u,
                b.z + b.dz * (1 - u),
              );
              tmpObj.rotation.set(b.rx * (1 - u), b.ry * (1 - u), 0);
              tmpObj.scale.set(
                0.9 + 0.07 * u,
                0.88 + (b.finalSY - 0.88) * u,
                0.9 + 0.07 * u,
              );
              tmpCol.copy(b.modCol).lerp(b.qrCol, 0.4 + 0.6 * u);
            }
            tmpObj.updateMatrix();
            bloquesQrRef.current.setMatrixAt(i, tmpObj.matrix);
            bloquesQrRef.current.setColorAt(i, tmpCol);
          }
          bloquesQrRef.current.instanceMatrix.needsUpdate = true;
          if (bloquesQrRef.current.instanceColor) {
            bloquesQrRef.current.instanceColor.needsUpdate = true;
          }
        }
      } else {
        if (bloquesQrRef.current) bloquesQrRef.current.visible = false;
        if (baseQrPlacaRef.current) baseQrPlacaRef.current.visible = false;
        grupoRaiz.visible = true;
        if (mallaQrRef.current) {
          const mat = mallaQrRef.current.material as THREE.MeshBasicMaterial;
          if (t > 0.05) {
            mallaQrRef.current.visible = true;
            mat.opacity = THREE.MathUtils.lerp(
              0,
              1,
              Math.min(1, (t - 0.05) * 1.25),
            );
          } else {
            mallaQrRef.current.visible = false;
            mat.opacity = 0;
          }
        }
        const opacidad = Math.max(0, 1 - tSuave * 1.2);
        materialesDinamicosRef.current.forEach((m) => {
          m.opacity = opacidad;
        });
      }

      renderizador.render(escena, camara);
    };

    reanudarFallbackRef.current = () => {
      if (!cancelado && !frameId && !pausadoFallbackRef.current) {
        frameId = requestAnimationFrame(animate);
      }
    };
    if (!pausadoFallbackRef.current) {
      frameId = requestAnimationFrame(animate);
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!contenedor) return;
      const w = contenedor.clientWidth || 360;
      const h = contenedor.clientHeight || 360;
      camara.aspect = w / h;
      camara.updateProjectionMatrix();
      renderizador.setSize(w, h);
    });
    resizeObserver.observe(contenedor);

    return () => {
      cancelado = true;
      reanudarFallbackRef.current = null;
      window.clearTimeout(timerCargando);
      cancelAnimationFrame(frameId);
      resizeObserver.disconnect();
      if (
        renderizador.domElement &&
        contenedor.contains(renderizador.domElement)
      ) {
        contenedor.removeChild(renderizador.domElement);
      }
      renderizador.dispose();
    };
  }, [
    usarWidgetApi3D,
    esperandoWidget,
    qrId3d,
    api3dUrl,
    urlVisita,
    modeloGlbUrl,
    imagenAsignadaUrl,
    colorPrimario,
    claveRecarga,
  ]);

  function manejarPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (vistaActual === "aerea") return;
    arrastrandoRef.current = true;
    mousePrevRef.current = { x: e.clientX, y: e.clientY };
  }

  function manejarPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!arrastrandoRef.current || vistaActual === "aerea") return;
    const deltaX = e.clientX - mousePrevRef.current.x;
    const deltaY = e.clientY - mousePrevRef.current.y;
    mousePrevRef.current = { x: e.clientX, y: e.clientY };

    rotacionUsuarioRef.current.y += deltaX * 0.007;
    rotacionUsuarioRef.current.x = Math.max(
      0.15,
      Math.min(1.2, rotacionUsuarioRef.current.x + deltaY * 0.007),
    );
  }

  function manejarPointerUp() {
    arrastrandoRef.current = false;
  }

  const fondoFallbackCss = useMemo(() => {
    if (cfgEfectiva.backgroundPreset === "transparent") return "transparent";
    if (
      cfgEfectiva.backgroundPreset === "custom" &&
      cfgEfectiva.backgroundColor
    ) {
      return `radial-gradient(circle at 50% 35%, ${cfgEfectiva.backgroundColor}cc 0%, ${cfgEfectiva.backgroundColor} 100%)`;
    }
    const presetKey =
      cfgEfectiva.backgroundPreset === "auto"
        ? "warm_dark"
        : cfgEfectiva.backgroundPreset;
    return (
      FONDOS_ESCENARIO_CSS[presetKey as keyof typeof FONDOS_ESCENARIO_CSS]
        ?.css || FONDOS_ESCENARIO_CSS.warm_dark.css
    );
  }, [cfgEfectiva.backgroundPreset, cfgEfectiva.backgroundColor]);

  return (
    <div
      className={`relative flex flex-col w-full select-none ${claseContenedor}`}
    >
      {/* Lienzo 3D principal */}
      <div
        className={`relative w-full ${alturaClase} overflow-hidden ${
          pantallaCompletaEscenario
            ? "rounded-none border-0 shadow-none"
            : "rounded-2xl border border-stone-200/80 shadow-inner"
        }`}
        style={
          usarWidgetApi3D
            ? undefined
            : { background: fondoImgSegura ? "transparent" : fondoFallbackCss }
        }
      >
        {fondoImgSegura && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#091210]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={fondoImgSegura}
              alt=""
              className="size-full object-cover"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `radial-gradient(ellipse at 50% 48%, rgba(6, 12, 10, ${(
                  Math.max(0, Math.min(85, fondoOscuridad)) / 220
                ).toFixed(2)}) 0%, rgba(6, 12, 10, ${Math.min(
                  0.88,
                  Math.max(0.18, fondoOscuridad / 100 + 0.16),
                ).toFixed(2)}) 100%)`,
              }}
            />
          </div>
        )}
        {usarWidgetApi3D ? (
          <div ref={hostWidgetRef} className="relative z-[1] size-full" />
        ) : (
          <div
            ref={contenedorRef}
            onPointerDown={manejarPointerDown}
            onPointerMove={manejarPointerMove}
            onPointerUp={manejarPointerUp}
            onPointerLeave={manejarPointerUp}
            className="relative z-[1] size-full cursor-grab active:cursor-grabbing touch-pan-y"
            title="Arrastra para rotar el modelo 3D. Activa Vista Aérea para ver el QR en bloques."
          >
            {cargandoFallback && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1c1814]/90 z-20 space-y-2 text-stone-200">
                <div className="size-8 rounded-full border-3 border-emerald-400 border-t-transparent animate-spin" />
                <p className="text-xs font-semibold">Generando escena 3D…</p>
              </div>
            )}

            {!ocultarControlesBarra && (
              <div className="absolute bottom-3 inset-x-3 flex items-center justify-center pointer-events-none z-10">
                {vistaActual === "aerea" || destinoVista === "aerea" ? (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      irAPerspectiva();
                    }}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#174238] px-4 py-2 text-xs font-bold text-white shadow-lg hover:bg-[#23574a] active:scale-95 transition-all cursor-pointer"
                  >
                    <Icono nombre="rotate-ccw" tamano={14} />
                    <span>Volver a maqueta 3D</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      irAAerea();
                    }}
                    className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-[#174238] px-4 py-2 text-xs font-bold text-white shadow-lg hover:bg-[#23574a] active:scale-95 transition-all cursor-pointer"
                  >
                    <Icono nombre="scan" tamano={14} />
                    <span>Vista Aérea 90° (Escanear QR)</span>
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Notificación flotante de nuevo código */}
        {notifRenovado && (
          <div
            aria-live="polite"
            className="absolute top-3 inset-x-3 flex items-center justify-center z-20 pointer-events-none"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#174238] text-white px-3.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur-xs animate-pulse">
              <Icono nombre="sparkles" tamano={13} />
              <span>Nuevo QR descartable generado</span>
            </span>
          </div>
        )}
      </div>

      {/* Pie de herramientas debajo del lienzo */}
      {!ocultarPie && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 w-full text-xs text-stone-600 border-t border-stone-200/70 pt-2.5">
          <span className="inline-flex items-center gap-1.5 font-medium text-stone-700">
            <Icono
              nombre={modeloGlbUrl || qrId3d ? "cube" : "landmark"}
              tamano={14}
              className="text-teal-900"
            />
            <span>
              {usarWidgetApi3D
                ? "Visor 3D-QR interactivo"
                : modeloGlbUrl
                  ? "Modelo 3D Oficial (.GLB)"
                  : "Soporte 3D Oficial Munay"}
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {onAbrirEstudio && (
              <button
                type="button"
                onClick={onAbrirEstudio}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-teal-900/20 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-950 hover:bg-teal-100 cursor-pointer transition-colors"
              >
                <Icono nombre="sliders" tamano={14} />
                <span>Estudio Visual</span>
              </button>
            )}
            {permitirAgrandar && (
              <button
                type="button"
                onClick={() => setAmpliado(true)}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer transition-colors"
              >
                <Icono nombre="maximize" tamano={14} />
                <span>Agrandar 3D</span>
              </button>
            )}
            {onAlternarModoPlano && (
              <button
                type="button"
                onClick={onAlternarModoPlano}
                className="inline-flex min-h-9 items-center gap-1 text-teal-900 font-semibold hover:underline cursor-pointer px-1"
              >
                <span>Modo 2D</span>
                <Icono nombre="arrow-right" tamano={13} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modal de Vista Ampliada del Modelo 3D */}
      {ampliado && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Vista ampliada 3D de ${nombreDestino}`}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-[#070b0a]/90 p-2 sm:p-6"
          onClick={() => setAmpliado(false)}
        >
          <div
            className="flex w-full max-w-6xl flex-col gap-3 rounded-3xl border border-white/15 bg-[#121a18] p-3 sm:p-5 text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-400/25">
                  <Icono nombre="cube" tamano={17} />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm sm:text-base font-bold text-white">
                    {nombreDestino}
                  </h3>
                  <p className="text-[11px] text-stone-300">
                    Vista 3D ampliada · Haz clic en Escanear 90° para activar la transición en bloques
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {onAbrirEstudio && (
                  <button
                    type="button"
                    onClick={() => {
                      setAmpliado(false);
                      onAbrirEstudio();
                    }}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-950/60 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/70 cursor-pointer"
                  >
                    <Icono nombre="sliders" tamano={14} />
                    <span>Estudio Visual</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAmpliado(false)}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer"
                >
                  <Icono nombre="minimize" tamano={14} />
                  <span>Cerrar</span>
                </button>
              </div>
            </div>

            <VisorQr3D
              urlVisita={urlVisita}
              nombreDestino={nombreDestino}
              slugDestino={slugDestino}
              qrId3d={qrId3d}
              api3dUrl={api3dUrl}
              modeloGlbUrl={modeloGlbUrl}
              imagenAsignadaUrl={imagenAsignadaUrl}
              colorPrimario={colorPrimario}
              viewerConfig={cfgEfectiva}
              fondoImagenUrl={fondoImgSegura}
              fondoOscuridad={fondoOscuridad}
              permitirAgrandar={false}
              ocultarPie={true}
              alturaClase="h-[72dvh] sm:h-[78dvh]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
