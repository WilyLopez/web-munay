"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import QRCode from "qrcode";
import type { ConfiguracionLuz3D } from "./panel-config-qr3d";

export type EstiloComposicion =
  | "bloques"
  | "modelo_personalizado";

type PropsVisorQr3D = {
  urlVisita: string;
  nombreDestino: string;
  slugDestino?: string;
  onAlternarModoPlano?: () => void;
  modeloGlbUrl?: string | null;
  imagenAsignadaUrl?: string | null;
  colorPrimario?: string;
  configLuz?: ConfiguracionLuz3D;
  estiloInicial?: EstiloComposicion;
  permitirSelectorEstilo?: boolean;
};

type EstadoCamara = "perspectiva" | "transicion" | "aerea";

export function VisorQr3D({
  urlVisita,
  nombreDestino,
  onAlternarModoPlano,
  modeloGlbUrl,
  imagenAsignadaUrl,
  colorPrimario = "#14312b",
  configLuz,
}: PropsVisorQr3D) {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const animacionRef = useRef<number | null>(null);

  // Estados visuales e interactivos
  const [vistaActual, setVistaActual] = useState<EstadoCamara>("perspectiva");
  const [destinoVista, setDestinoVista] = useState<"aerea" | "perspectiva">("perspectiva");
  const [segundosRetorno, setSegundosRetorno] = useState(12);
  const [autoRetornoActivo, setAutoRetornoActivo] = useState(true);
  const [cargando, setCargando] = useState(true);
  const [notifRenovado, setNotifRenovado] = useState(false);
  const urlPreviaRef = useRef(urlVisita);

  useEffect(() => {
    if (urlPreviaRef.current && urlPreviaRef.current !== urlVisita) {
      setNotifRenovado(true);
      const timer = setTimeout(() => setNotifRenovado(false), 2500);
      urlPreviaRef.current = urlVisita;
      return () => clearTimeout(timer);
    }
    urlPreviaRef.current = urlVisita;
  }, [urlVisita]);

  // Referencias Three.js
  const escenaRef = useRef<THREE.Scene | null>(null);
  const camaraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const renderizadorRef = useRef<THREE.WebGLRenderer | null>(null);
  const solRef = useRef<THREE.DirectionalLight | null>(null);
  const luzAmbienteRef = useRef<THREE.AmbientLight | null>(null);
  const grupoActivoRef = useRef<THREE.Group | null>(null);
  const mallaQrRef = useRef<THREE.Mesh | null>(null);
  const materialesDinamicosRef = useRef<THREE.Material[]>([]);

  // Variables de interpolación y animación
  const progresoTransicion = useRef(0);
  const destinoCamara = useRef<"aerea" | "perspectiva">("perspectiva");
  const anguloRotacionAuto = useRef(0.4);
  const arrastrandoRef = useRef(false);
  const mousePrevRef = useRef({ x: 0, y: 0 });
  const rotacionUsuarioRef = useRef({ x: 0.55, y: 0.4 });
  const reduceMovimientoRef = useRef(false);

  // Parámetros de cámara
  const POSICION_AEREA = useRef(new THREE.Vector3(0, 36, 0.001));
  const TARGET_CENTRO = useRef(new THREE.Vector3(0, 0, 0));

  // Detectar preferencia de movimiento reducido del usuario
  useEffect(() => {
    if (typeof window !== "undefined") {
      reduceMovimientoRef.current = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
    }
  }, []);

  // Actualización en caliente de la iluminación de la API 3D
  useEffect(() => {
    const sol = solRef.current;
    const amb = luzAmbienteRef.current;
    const rend = renderizadorRef.current;
    if (!sol || !amb || !rend) return;

    const azRad = THREE.MathUtils.degToRad(configLuz?.sunAzimuth ?? -108);
    const elRad = THREE.MathUtils.degToRad(configLuz?.sunElevation ?? 40);
    const cosEl = Math.cos(elRad);
    const sunDist = 45;

    sol.position.set(
      sunDist * Math.sin(azRad) * cosEl,
      sunDist * Math.sin(elRad),
      -sunDist * Math.cos(azRad) * cosEl,
    );
    sol.intensity = configLuz?.sunIntensity ?? 1.55;
    amb.intensity = (configLuz?.ambientIntensity ?? 0.18) * 1.5;
    rend.toneMappingExposure = configLuz?.exposure ?? 0.96;
  }, [
    configLuz?.sunAzimuth,
    configLuz?.sunElevation,
    configLuz?.sunIntensity,
    configLuz?.ambientIntensity,
    configLuz?.exposure,
  ]);

  // Transición a Vista Aérea (QR plano escaneable)
  const irAAerea = useCallback(() => {
    destinoCamara.current = "aerea";
    setDestinoVista("aerea");
    setVistaActual("transicion");
    setSegundosRetorno(12);
  }, []);

  // Transición a Perspectiva 3D
  const irAPerspectiva = useCallback(() => {
    destinoCamara.current = "perspectiva";
    setDestinoVista("perspectiva");
    setVistaActual("transicion");
  }, []);

  // Inicialización de la Escena WebGL y Luces
  useEffect(() => {
    const contenedor = contenedorRef.current;
    if (!contenedor) return;

    let cancelado = false;
    setCargando(true);

    const escena = new THREE.Scene();
    escenaRef.current = escena;
    escena.fog = new THREE.FogExp2(0xf5eee3, 0.008);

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
    renderizador.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderizador.shadowMap.enabled = true;
    renderizador.shadowMap.type = THREE.PCFSoftShadowMap;
    renderizador.outputColorSpace = THREE.SRGBColorSpace;
    renderizador.toneMapping = THREE.ACESFilmicToneMapping;
    renderizador.toneMappingExposure = configLuz?.exposure ?? 0.96;

    contenedor.appendChild(renderizador.domElement);
    renderizadorRef.current = renderizador;

    // Sistema de Iluminación basado en la API 3D
    const luzAmbiente = new THREE.AmbientLight(
      0xfff6ea,
      (configLuz?.ambientIntensity ?? 0.18) * 1.5,
    );
    escena.add(luzAmbiente);
    luzAmbienteRef.current = luzAmbiente;

    const sol = new THREE.DirectionalLight(
      0xffeedd,
      configLuz?.sunIntensity ?? 1.55,
    );
    const azRad = THREE.MathUtils.degToRad(configLuz?.sunAzimuth ?? -108);
    const elRad = THREE.MathUtils.degToRad(configLuz?.sunElevation ?? 40);
    const cosEl = Math.cos(elRad);
    const sunDist = 45;

    sol.position.set(
      sunDist * Math.sin(azRad) * cosEl,
      sunDist * Math.sin(elRad),
      -sunDist * Math.cos(azRad) * cosEl,
    );
    sol.castShadow = true;
    sol.shadow.mapSize.width = 2048;
    sol.shadow.mapSize.height = 2048;
    sol.shadow.bias = -0.0005;
    escena.add(sol);
    solRef.current = sol;

    const luzRebote = new THREE.DirectionalLight(0xa5c4d4, 0.35);
    luzRebote.position.set(-16, 20, -16);
    escena.add(luzRebote);

    // Suelo y plataforma base
    const sueloGeom = new THREE.PlaneGeometry(80, 80);
    const sueloMat = new THREE.MeshStandardMaterial({
      color: 0xede0cb,
      roughness: 0.9,
    });
    const suelo = new THREE.Mesh(sueloGeom, sueloMat);
    suelo.rotation.x = -Math.PI / 2;
    suelo.position.y = -0.02;
    suelo.receiveShadow = true;
    escena.add(suelo);

    // Grupo de la escena
    const grupoRaiz = new THREE.Group();
    escena.add(grupoRaiz);
    grupoActivoRef.current = grupoRaiz;

    // Generar la matriz del código QR
    const qr = QRCode.create(urlVisita || "https://munay.pe", {
      errorCorrectionLevel: "H",
    });
    const size = qr.modules.size;
    const margenQuietZone = 4;

    if (modeloGlbUrl) {
      // =========================================================================
      // CARGA DEL MODELO 3D (.GLB)
      // =========================================================================
      materialesDinamicosRef.current = [];
      const loader = new GLTFLoader();
      loader.load(
        modeloGlbUrl,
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
            }
          });
          grupoRaiz.add(gltf.scene);
          queueMicrotask(() => {
        if (!cancelado) setCargando(false);
      });
        },
        undefined,
        () => {
          if (!cancelado) {
            queueMicrotask(() => {
        if (!cancelado) setCargando(false);
      });
          }
        },
      );

      // Crear plano del QR cenital escaneable
      const resolucion = 600;
      const canvasTextura = document.createElement("canvas");
      canvasTextura.width = resolucion;
      canvasTextura.height = resolucion;
      const ctx = canvasTextura.getContext("2d");
      if (ctx) {
        const margen = 34;
        const tamanoUtil = resolucion - margen * 2;
        const tamanoModulo = tamanoUtil / size;
        ctx.fillStyle = "#f6efe4";
        ctx.fillRect(0, 0, resolucion, resolucion);
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (!qr.modules.get(r, c)) continue;
            ctx.fillStyle = colorPrimario || "#14312b";
            ctx.beginPath();
            ctx.roundRect(
              margen + c * tamanoModulo,
              margen + r * tamanoModulo,
              tamanoModulo + 0.3,
              tamanoModulo + 0.3,
              tamanoModulo * 0.15,
            );
            ctx.fill();
          }
        }
      }

      const texturaQr = new THREE.CanvasTexture(canvasTextura);
      texturaQr.minFilter = THREE.LinearFilter;
      texturaQr.magFilter = THREE.LinearFilter;
      const planoGeom = new THREE.PlaneGeometry(28, 28);
      const planoMat = new THREE.MeshBasicMaterial({
        map: texturaQr,
        transparent: true,
        opacity: 0,
      });
      const mallaQr = new THREE.Mesh(planoGeom, planoMat);
      mallaQr.rotation.x = -Math.PI / 2;
      mallaQr.position.y = 0.05;
      mallaQr.visible = false;
      escena.add(mallaQr);
      mallaQrRef.current = mallaQr;

      const tamanoPlataforma = size + margenQuietZone;
      const baseEscalonadaGeom = new THREE.BoxGeometry(
        tamanoPlataforma,
        0.4,
        tamanoPlataforma,
      );
      const matPlataforma = new THREE.MeshStandardMaterial({
        color: 0xf6efe4,
        roughness: 0.9,
      });
      const baseEscalonada = new THREE.Mesh(baseEscalonadaGeom, matPlataforma);
      baseEscalonada.position.y = -0.2;
      baseEscalonada.receiveShadow = true;
      grupoRaiz.add(baseEscalonada);
    } else {
      // =========================================================================
      // ATRIL / TÓTEM MONOLÍTICO MUNAY (Si aún no se sube un GLB)
      // =========================================================================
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
      const matPlataforma = new THREE.MeshStandardMaterial({
        color: 0xf6efe4,
        roughness: 0.9,
      });
      materialesDinamicosRef.current = [matVerdeMunay, matPiedraBase, matPlataforma];

      // Pedestal monolítico
      const pedestalGeom = new THREE.BoxGeometry(14, 2.4, 14);
      const pedestal = new THREE.Mesh(pedestalGeom, matVerdeMunay);
      pedestal.position.y = 1.2;
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;
      grupoRaiz.add(pedestal);

      const zocaloGeom = new THREE.BoxGeometry(18, 0.8, 18);
      const zocalo = new THREE.Mesh(zocaloGeom, matPiedraBase);
      zocalo.position.y = 0.4;
      zocalo.castShadow = true;
      zocalo.receiveShadow = true;
      grupoRaiz.add(zocalo);

      // Si hay imagen asignada, colocarla en el atril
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

      // Plano QR cenital en la parte superior
      const resolucion = 600;
      const canvasTextura = document.createElement("canvas");
      canvasTextura.width = resolucion;
      canvasTextura.height = resolucion;
      const ctx = canvasTextura.getContext("2d");
      if (ctx) {
        const margen = 34;
        const tamanoUtil = resolucion - margen * 2;
        const tamanoModulo = tamanoUtil / size;
        ctx.fillStyle = "#f6efe4";
        ctx.fillRect(0, 0, resolucion, resolucion);
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (!qr.modules.get(r, c)) continue;
            ctx.fillStyle = colorPrimario || "#14312b";
            ctx.beginPath();
            ctx.roundRect(
              margen + c * tamanoModulo,
              margen + r * tamanoModulo,
              tamanoModulo + 0.3,
              tamanoModulo + 0.3,
              tamanoModulo * 0.15,
            );
            ctx.fill();
          }
        }
      }

      const texturaQr = new THREE.CanvasTexture(canvasTextura);
      texturaQr.minFilter = THREE.LinearFilter;
      texturaQr.magFilter = THREE.LinearFilter;
      const planoGeom = new THREE.PlaneGeometry(28, 28);
      const planoMat = new THREE.MeshBasicMaterial({
        map: texturaQr,
        transparent: true,
        opacity: 0,
      });
      const mallaQr = new THREE.Mesh(planoGeom, planoMat);
      mallaQr.rotation.x = -Math.PI / 2;
      mallaQr.position.y = 0.05;
      mallaQr.visible = false;
      escena.add(mallaQr);
      mallaQrRef.current = mallaQr;

      queueMicrotask(() => {
        if (!cancelado) setCargando(false);
      });
    }

    // Loop de renderizado y animación
    let frameId: number;
    const animate = () => {
      frameId = requestAnimationFrame(animate);

      // Manejo de la transición suave de cámara hacia la vista aérea
      if (destinoCamara.current === "aerea") {
        progresoTransicion.current = Math.min(
          1,
          progresoTransicion.current + 0.045,
        );
      } else {
        progresoTransicion.current = Math.max(
          0,
          progresoTransicion.current - 0.045,
        );
      }

      const t = progresoTransicion.current;
      const tSuave = t * t * (3 - 2 * t);

      if (t >= 0.999 && vistaActual !== "aerea") {
        setVistaActual("aerea");
      } else if (t <= 0.001 && vistaActual !== "perspectiva") {
        setVistaActual("perspectiva");
      }

      // Rotación suave del modelo
      if (t < 0.95 && !arrastrandoRef.current && !reduceMovimientoRef.current) {
        anguloRotacionAuto.current += 0.003;
      }

      // Interpolación de cámara entre perspectiva y cenital
      const anguloH = anguloRotacionAuto.current + rotacionUsuarioRef.current.y;
      const elevacion = rotacionUsuarioRef.current.x;
      const distPersp = 32;

      const posXPersp = distPersp * Math.sin(anguloH) * Math.cos(elevacion);
      const posYPersp = Math.max(10, distPersp * Math.sin(elevacion));
      const posZPersp = distPersp * Math.cos(anguloH) * Math.cos(elevacion);

      camara.position.x = THREE.MathUtils.lerp(posXPersp, POSICION_AEREA.current.x, tSuave);
      camara.position.y = THREE.MathUtils.lerp(posYPersp, POSICION_AEREA.current.y, tSuave);
      camara.position.z = THREE.MathUtils.lerp(posZPersp, POSICION_AEREA.current.z, tSuave);
      camara.lookAt(TARGET_CENTRO.current);

      // Transparencia del plano QR en vista aérea
      if (mallaQrRef.current) {
        const mat = mallaQrRef.current.material as THREE.MeshBasicMaterial;
        if (t > 0.05) {
          mallaQrRef.current.visible = true;
          mat.opacity = THREE.MathUtils.lerp(0, 1, Math.min(1, (t - 0.05) * 1.25));
        } else {
          mallaQrRef.current.visible = false;
          mat.opacity = 0;
        }
      }

      // Ocultar modelo en vista cenital exacta para evitar solapamientos
      if (grupoActivoRef.current) {
        const opacidad = Math.max(0, 1 - tSuave * 1.2);
        materialesDinamicosRef.current.forEach((m) => {
          m.opacity = opacidad;
        });
      }

      renderizador.render(escena, camara);
    };

    frameId = requestAnimationFrame(animate);
    animacionRef.current = frameId;

    // Manejo del redimensionamiento de pantalla
    const onResize = () => {
      if (!contenedor) return;
      const w = contenedor.clientWidth || 360;
      const h = contenedor.clientHeight || 360;
      camara.aspect = w / h;
      camara.updateProjectionMatrix();
      renderizador.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelado = true;
      cancelAnimationFrame(frameId);
      window.removeEventListener("resize", onResize);
      if (renderizador.domElement && contenedor.contains(renderizador.domElement)) {
        contenedor.removeChild(renderizador.domElement);
      }
      renderizador.dispose();
    };
  }, [urlVisita, modeloGlbUrl, imagenAsignadaUrl, colorPrimario]);

  // Manejo de interacción táctil y ratón para orbitar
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

  // Temporizador de retorno automático en vista aérea
  useEffect(() => {
    if (vistaActual !== "aerea" || !autoRetornoActivo) return;

    const intervalo = setInterval(() => {
      setSegundosRetorno((prev) => {
        if (prev <= 1) {
          destinoCamara.current = "perspectiva";
          setVistaActual("transicion");
          return 12;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(intervalo);
  }, [vistaActual, autoRetornoActivo]);

  return (
    <div className="relative flex flex-col items-center justify-center w-full max-w-[420px] mx-auto select-none px-2 sm:px-0">
      {/* Contenedor del Lienzo WebGL 3D (Completamente responsive y táctil) */}
      <div
        ref={contenedorRef}
        onPointerDown={manejarPointerDown}
        onPointerMove={manejarPointerMove}
        onPointerUp={manejarPointerUp}
        onPointerLeave={manejarPointerUp}
        className="relative w-full max-w-[380px] aspect-square rounded-3xl overflow-hidden cursor-grab active:cursor-grabbing border border-stone-200/80 bg-gradient-to-b from-[#f8f5ee] to-[#ede4d3] shadow-inner touch-pan-y"
        title="Arrastra para rotar el modelo 3D. Haz clic en vista aérea para escanear el QR."
      >
        {cargando && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#f8f5ee] z-20 space-y-2">
            <div className="size-8 rounded-full border-3 border-[#174238] border-t-transparent animate-spin" />
            <p className="text-xs font-semibold text-stone-600">
              Generando escena 3D…
            </p>
          </div>
        )}

        {/* Notificación flotante de nuevo código 3D */}
        {notifRenovado && (
          <div
            aria-live="polite"
            className="absolute top-3 inset-x-3 flex items-center justify-center z-20 pointer-events-none"
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#174238] text-white px-3.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur-xs animate-pulse">
              <span>✨</span>
              <span>Nuevo QR descartable generado</span>
            </span>
          </div>
        )}

        {/* Botón flotante inferior para activar la transición */}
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
              <span>🔄 Volver a maqueta 3D</span>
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
              <span>✨ Vista Aérea (Escanear QR)</span>
            </button>
          )}
        </div>
      </div>

      {/* Barra de progreso de auto-retorno (solo en vista aérea) */}
      {vistaActual === "aerea" && autoRetornoActivo && (
        <div className="w-full mt-2 space-y-1">
          <div className="h-1.5 w-full bg-stone-200 rounded-full overflow-hidden">
            <div
              className="h-full bg-emerald-600 transition-all duration-1000 ease-linear rounded-full"
              style={{ width: `${(segundosRetorno / 12) * 100}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-[11px] text-stone-500">
            <span>Retorno en {segundosRetorno}s · Apunta con tu celular</span>
            <button
              type="button"
              onClick={() => setAutoRetornoActivo((v) => !v)}
              className="underline text-stone-600 hover:text-stone-900 cursor-pointer"
            >
              {autoRetornoActivo ? "Pausar" : "Reanudar"}
            </button>
          </div>
        </div>
      )}

      {/* Pie de estado sin selectores innecesarios */}
      <div className="mt-2.5 flex items-center justify-between w-full text-xs text-stone-600 border-t border-stone-200/70 pt-2">
        <span className="font-medium text-stone-700">
          {modeloGlbUrl
            ? "🏺 Modelo 3D Oficial (.GLB)"
            : "🏛️ Soporte 3D Oficial Munay"}
        </span>
        {onAlternarModoPlano && (
          <button
            type="button"
            onClick={onAlternarModoPlano}
            className="text-teal-900 font-semibold hover:underline cursor-pointer"
          >
            Modo 2D Clásico →
          </button>
        )}
      </div>
    </div>
  );
}
