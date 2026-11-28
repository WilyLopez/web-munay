"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import QRCode from "qrcode";

export type EstiloComposicion =
  | "bloques"
  | "tucume"
  | "sipan"
  | "pomac"
  | "modelo_personalizado";

export function inferirModeloDestino(
  referencia?: string,
): "tucume" | "sipan" | "pomac" {
  const texto = (referencia || "").toLowerCase();
  if (texto.includes("sipan") || texto.includes("sipán") || texto.includes("tumbas")) {
    return "sipan";
  }
  if (texto.includes("pomac") || texto.includes("pómac") || texto.includes("bosque") || texto.includes("sican")) {
    return "pomac";
  }
  return "tucume";
}

type PropsVisorQr3D = {
  urlVisita: string;
  nombreDestino: string;
  slugDestino?: string;
  onAlternarModoPlano?: () => void;
  modeloGlbUrl?: string | null;
  imagenAsignadaUrl?: string | null;
  colorPrimario?: string;
  estiloInicial?: EstiloComposicion;
  permitirSelectorEstilo?: boolean;
};

type EstadoCamara = "perspectiva" | "transicion" | "aerea";

type DatosModuloBloque = {
  // Coordenadas exactas en la vista aérea (QR plano escaneable)
  aerea: {
    x: number;
    y: number;
    z: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
    rotX: number;
    rotY: number;
    rotZ: number;
  };
  // Coordenadas en perspectiva 3D (dispersión, relieve escalonado e inclinación)
  persp: {
    x: number;
    y: number;
    z: number;
    scaleX: number;
    scaleY: number;
    scaleZ: number;
    rotX: number;
    rotY: number;
    rotZ: number;
  };
  // Factor de retraso individual para el efecto escalonado (stagger)
  staggerDelay: number;
  esPatronEsquina: boolean;
};

export function VisorQr3D({
  urlVisita,
  nombreDestino,
  slugDestino,
  onAlternarModoPlano,
  modeloGlbUrl,
  imagenAsignadaUrl,
  colorPrimario,
  estiloInicial,
  permitirSelectorEstilo = true,
}: PropsVisorQr3D) {
  const contenedorRef = useRef<HTMLDivElement>(null);
  const animacionRef = useRef<number | null>(null);

  // Estados visuales e interactivos
  const [vistaActual, setVistaActual] = useState<EstadoCamara>("perspectiva");
  const [estiloComposicion, setEstiloComposicion] =
    useState<EstiloComposicion>(
      estiloInicial ??
        (modeloGlbUrl
          ? "modelo_personalizado"
          : inferirModeloDestino(slugDestino || nombreDestino))
    );

  useEffect(() => {
    if (estiloInicial) {
      setEstiloComposicion(estiloInicial);
    }
  }, [estiloInicial]);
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
      const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      reduceMovimientoRef.current = mediaQuery.matches;

      const manejador = (e: MediaQueryListEvent) => {
        reduceMovimientoRef.current = e.matches;
      };
      mediaQuery.addEventListener("change", manejador);
      return () => mediaQuery.removeEventListener("change", manejador);
    }
  }, []);

  // Funciones deterministas para alternar vistas sin riesgo de doble toggle
  const irAPerspectiva = useCallback(() => {
    destinoCamara.current = "perspectiva";
    setVistaActual("transicion");
  }, []);

  const irAAerea = useCallback(() => {
    destinoCamara.current = "aerea";
    setVistaActual("transicion");
    setSegundosRetorno(12);
  }, []);

  // Inicialización y ciclo de vida de la escena Three.js
  useEffect(() => {
    const contenedor = contenedorRef.current;
    if (!contenedor) return;

    let cancelado = false;
    setCargando(true);

    // 1. Escena con niebla sutil de tono arena
    const escena = new THREE.Scene();
    escenaRef.current = escena;
    escena.fog = new THREE.FogExp2(0xf5eee3, 0.008);

    // 2. Cámara de perspectiva
    const ancho = contenedor.clientWidth || 360;
    const alto = contenedor.clientHeight || 360;
    const camara = new THREE.PerspectiveCamera(45, ancho / alto, 0.1, 150);
    camaraRef.current = camara;

    // 3. Renderizador WebGL de alto rendimiento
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
    contenedor.appendChild(renderizador.domElement);
    renderizadorRef.current = renderizador;

    // 4. Sistema de Iluminación
    const luzAmbiente = new THREE.AmbientLight(0xfff6ea, 0.9);
    escena.add(luzAmbiente);

    const sol = new THREE.DirectionalLight(0xffeedd, 1.35);
    sol.position.set(22, 38, 18);
    sol.castShadow = true;
    sol.shadow.mapSize.width = 1024;
    sol.shadow.mapSize.height = 1024;
    sol.shadow.bias = -0.0005;
    escena.add(sol);

    const luzRebote = new THREE.DirectionalLight(0xa5c4d4, 0.35);
    luzRebote.position.set(-16, 20, -16);
    escena.add(luzRebote);

    // 5. Suelo y plataforma base con zona silenciosa limpia (Quiet Zone)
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

    // Paleta de materiales de alta fidelidad basada en el destino
    const matAdobe = new THREE.MeshStandardMaterial({
      color: 0x7c341d, // Terracota cálido de adobe mochica
      roughness: 0.8,
      transparent: true,
    });
    const matPiedraGris = new THREE.MeshStandardMaterial({
      color: 0x3e4c5b, // Piedra gris pizarra de los muros y huacas
      roughness: 0.7,
      transparent: true,
    });
    const matDorado = new THREE.MeshStandardMaterial({
      color: 0xb88328, // Oro ceremonial mochica
      roughness: 0.35,
      metalness: 0.4,
      transparent: true,
    });
    const matVegetacion = new THREE.MeshStandardMaterial({
      color: 0x24583c, // Verde bosque de los algarrobos
      roughness: 0.7,
      transparent: true,
    });
    const matPlataformaArena = new THREE.MeshStandardMaterial({
      color: 0xf6efe4, // Arena limpia para el margen/zona silenciosa del QR
      roughness: 0.9,
    });
    const matMadera = new THREE.MeshStandardMaterial({
      color: 0x543625,
      roughness: 0.9,
      transparent: true,
    });
    const matModerno = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.4,
      metalness: 0.3,
      transparent: true,
    });

    const grupoRaiz = new THREE.Group();
    escena.add(grupoRaiz);
    grupoActivoRef.current = grupoRaiz;

    // Obtener la matriz binaria exacta del código QR
    const qr = QRCode.create(urlVisita, { errorCorrectionLevel: "H" });
    const size = qr.modules.size;
    const radio = size / 2;

    // Calcular altura óptima de cámara garantizando el encuadre con margen silencioso
    const margenQuietZone = 8;
    const dimensionTotal = size + margenQuietZone;
    const fovRadianes = (camara.fov * Math.PI) / 360;
    const alturaCamaraOptima = dimensionTotal / (2 * Math.tan(fovRadianes));
    POSICION_AEREA.current.set(0, Math.max(34, alturaCamaraOptima), 0.001);

    // =========================================================================
    // 1. ESTRUCTURA MODULAR EN BLOQUES/PÍXELES CON COORDENADAS INDEPENDIENTES
    // =========================================================================
    if (estiloComposicion === "bloques") {
      const boxGeom = new THREE.BoxGeometry(1, 1, 1);

      // Recorremos la matriz del QR: cada módulo es un bloque 3D independiente
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (!qr.modules.get(r, c)) continue;

          // Coordenada exacta en vista aérea (donde forma el QR escaneable)
          const xAerea = c - radio + 0.5;
          const zAerea = r - radio + 0.5;
          const yAerea = 0.08;

          const enEsquinaSupIzq = r < 7 && c < 7;
          const enEsquinaSupDer = r < 7 && c >= size - 7;
          const enEsquinaInfIzq = r >= size - 7 && c < 7;
          const esPatronEsquina =
            enEsquinaSupIzq || enEsquinaSupDer || enEsquinaInfIzq;

          // Métricas de distancia al centro
          const dx = c - radio;
          const dz = r - radio;
          const distCentro = Math.max(Math.abs(dx), Math.abs(dz));
          const distEuclidea = Math.sqrt(dx * dx + dz * dz);
          const maxDist = radio * 1.414;
          const distNorm = Math.min(1, distEuclidea / maxDist);

          // Generación determinista de variabilidad
          const semilla = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453;
          const rand = semilla - Math.floor(semilla);

          // Configuración en perspectiva 3D (relieve, dispersión e inclinación)
          let altura3D = 1.0;
          let materialBloque = matAdobe;
          let dispX = 0;
          let dispZ = 0;
          let rotX3D = 0;
          let rotY3D = 0;
          let rotZ3D = 0;

          if (esPatronEsquina) {
            // Huacas monumentales de esquina (Piedra gris con núcleo firme)
            altura3D = 3.4;
            materialBloque = matPiedraGris;
            dispX = 0;
            dispZ = 0;
          } else if (distCentro < 2.5) {
            // Cima ceremonial en el centro (Oro mochica)
            altura3D = 5.2;
            materialBloque = matDorado;
            rotY3D = (rand - 0.5) * 0.15;
          } else if (distCentro < 5.5) {
            // Terraza superior
            altura3D = 3.8 + rand * 0.5;
            materialBloque = rand > 0.85 ? matDorado : matAdobe;
            dispX = Math.sign(dx) * (0.15 + rand * 0.2);
            dispZ = Math.sign(dz) * (0.15 + rand * 0.2);
            rotX3D = (rand - 0.5) * 0.1;
            rotZ3D = (rand - 0.5) * 0.1;
          } else if (distCentro < 8.5) {
            // Terraza media
            altura3D = 2.6 + rand * 0.5;
            materialBloque = rand > 0.35 ? matAdobe : matPiedraGris;
            dispX = Math.sign(dx) * (0.2 + rand * 0.25);
            dispZ = Math.sign(dz) * (0.2 + rand * 0.25);
            rotX3D = (rand - 0.5) * 0.12;
            rotZ3D = (rand - 0.5) * 0.12;
          } else if (distCentro < 11.5) {
            // Terraza inferior con toques de vegetación
            altura3D = 1.6 + rand * 0.4;
            materialBloque = rand > 0.85 ? matVegetacion : matAdobe;
            dispX = Math.sign(dx) * (0.25 + rand * 0.3);
            dispZ = Math.sign(dz) * (0.25 + rand * 0.3);
            rotX3D = (rand - 0.5) * 0.15;
            rotZ3D = (rand - 0.5) * 0.15;
          } else {
            // Base exterior
            altura3D = 0.8 + rand * 0.4;
            materialBloque = rand > 0.85 ? matVegetacion : matAdobe;
            dispX = Math.sign(dx) * (0.3 + rand * 0.35);
            dispZ = Math.sign(dz) * (0.3 + rand * 0.35);
          }

          // Factor de retardo escalonado (stagger) para el acomodo progresivo
          // Combina distancia radial con una suave onda diagonal
          const factorDiagonal = (r + c) / (2 * size);
          const staggerDelay = (distNorm * 0.55 + factorDiagonal * 0.45) * 0.32;

          const datosBloque: DatosModuloBloque = {
            aerea: {
              x: xAerea,
              y: yAerea,
              z: zAerea,
              scaleX: 1.015,
              scaleY: 0.16,
              scaleZ: 1.015,
              rotX: 0,
              rotY: 0,
              rotZ: 0,
            },
            persp: {
              x: xAerea + dispX,
              y: altura3D / 2,
              z: zAerea + dispZ,
              scaleX: 0.92,
              scaleY: altura3D,
              scaleZ: 0.92,
              rotX: rotX3D,
              rotY: rotY3D,
              rotZ: rotZ3D,
            },
            staggerDelay,
            esPatronEsquina,
          };

          const bloque = new THREE.Mesh(boxGeom, materialBloque);
          bloque.userData = datosBloque;
          // Iniciar en su postura de perspectiva 3D
          bloque.position.set(
            datosBloque.persp.x,
            datosBloque.persp.y,
            datosBloque.persp.z,
          );
          bloque.scale.set(
            datosBloque.persp.scaleX,
            datosBloque.persp.scaleY,
            datosBloque.persp.scaleZ,
          );
          bloque.rotation.set(
            datosBloque.persp.rotX,
            datosBloque.persp.rotY,
            datosBloque.persp.rotZ,
          );
          bloque.castShadow = true;
          bloque.receiveShadow = true;
          grupoRaiz.add(bloque);
        }
      }

      // Plataforma base escalonada con zona silenciosa amplia y limpia
      const tamanoPlataforma = size + margenQuietZone;
      const baseEscalonadaGeom = new THREE.BoxGeometry(
        tamanoPlataforma,
        0.4,
        tamanoPlataforma,
      );
      const baseEscalonada = new THREE.Mesh(
        baseEscalonadaGeom,
        matPlataformaArena,
      );
      baseEscalonada.position.y = -0.2;
      baseEscalonada.receiveShadow = true;
      grupoRaiz.add(baseEscalonada);

      setCargando(false);
    } else if (estiloComposicion === "modelo_personalizado" && modeloGlbUrl) {
      // =========================================================================
      // 2. MODELO 3D OFICIAL (.GLB) CON PRESERVACIÓN DEL QR PARA ESCANEO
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
          setCargando(false);
        },
        undefined,
        () => {
          if (!cancelado) {
            setEstiloComposicion("bloques");
            setCargando(false);
          }
        },
      );

      // Crear plano del QR escaneable cenital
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
            ctx.fillStyle = "#14312b";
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
      const baseEscalonada = new THREE.Mesh(
        baseEscalonadaGeom,
        matPlataformaArena,
      );
      baseEscalonada.position.y = -0.2;
      baseEscalonada.receiveShadow = true;
      grupoRaiz.add(baseEscalonada);
    } else {
      // =========================================================================
      // 3. LOS 3 MODELOS 3D OFICIALES DE MUNAY (TÚCUME, SIPÁN, PÓMAC)
      // =========================================================================
      const matRojoSipan = new THREE.MeshStandardMaterial({
        color: 0x982b1d, // Rojo ocre moche característico de Sipán
        roughness: 0.72,
        transparent: true,
      });
      const matOcreSican = new THREE.MeshStandardMaterial({
        color: 0xa6703d, // Adobe dorado arena de Pómac
        roughness: 0.85,
        transparent: true,
      });
      const matFollajeClaro = new THREE.MeshStandardMaterial({
        color: 0x336d4a,
        roughness: 0.75,
        transparent: true,
      });

      materialesDinamicosRef.current = [
        matAdobe,
        matPiedraGris,
        matModerno,
        matVegetacion,
        matMadera,
        matDorado,
        matRojoSipan,
        matOcreSican,
        matFollajeClaro,
      ];

      if (estiloComposicion === "sipan") {
        // --- MODELO 3D: MUSEO TUMBAS REALES DE SIPÁN ---
        const baseMuseo = new THREE.Mesh(
          new THREE.BoxGeometry(23, 2.2, 23),
          matRojoSipan,
        );
        baseMuseo.position.y = 1.1;
        baseMuseo.castShadow = true;
        baseMuseo.receiveShadow = true;
        grupoRaiz.add(baseMuseo);

        const nivel2 = new THREE.Mesh(
          new THREE.BoxGeometry(17.5, 2.4, 17.5),
          matRojoSipan,
        );
        nivel2.position.y = 3.4;
        nivel2.castShadow = true;
        nivel2.receiveShadow = true;
        grupoRaiz.add(nivel2);

        const nivel3 = new THREE.Mesh(
          new THREE.BoxGeometry(12, 2.2, 12),
          matPiedraGris,
        );
        nivel3.position.y = 5.7;
        nivel3.castShadow = true;
        nivel3.receiveShadow = true;
        grupoRaiz.add(nivel3);

        // Santuario Superior Dorado del Señor de Sipán
        const camaraReal = new THREE.Mesh(
          new THREE.BoxGeometry(6.5, 1.5, 6.5),
          matDorado,
        );
        camaraReal.position.y = 7.5;
        camaraReal.castShadow = true;
        camaraReal.receiveShadow = true;
        grupoRaiz.add(camaraReal);

        // Monumental rampa roja de acceso
        const rampaSipan = new THREE.Mesh(
          new THREE.BoxGeometry(4.2, 0.7, 14),
          matRojoSipan,
        );
        rampaSipan.position.set(0, 2.8, 12);
        rampaSipan.rotation.x = Math.PI / 7.5;
        rampaSipan.castShadow = true;
        rampaSipan.receiveShadow = true;
        grupoRaiz.add(rampaSipan);

        // Estandartes dorados ceremoniales flanqueando la rampa
        [-3.2, 3.2].forEach((px) => {
          const pilar = new THREE.Mesh(
            new THREE.CylinderGeometry(0.28, 0.32, 4.6),
            matDorado,
          );
          pilar.position.set(px, 2.3, 14.5);
          pilar.castShadow = true;
          grupoRaiz.add(pilar);
        });
      } else if (estiloComposicion === "pomac") {
        // --- MODELO 3D: SANTUARIO HISTÓRICO BOSQUE DE PÓMAC ---
        const huacaBase = new THREE.Mesh(
          new THREE.BoxGeometry(16, 2.0, 16),
          matOcreSican,
        );
        huacaBase.position.set(0, 1.0, -1.5);
        huacaBase.castShadow = true;
        huacaBase.receiveShadow = true;
        grupoRaiz.add(huacaBase);

        const huacaMedia = new THREE.Mesh(
          new THREE.BoxGeometry(11, 2.1, 11),
          matAdobe,
        );
        huacaMedia.position.set(0, 3.05, -1.5);
        huacaMedia.castShadow = true;
        huacaMedia.receiveShadow = true;
        grupoRaiz.add(huacaMedia);

        const altarSican = new THREE.Mesh(
          new THREE.BoxGeometry(5.5, 1.4, 5.5),
          matOcreSican,
        );
        altarSican.position.set(0, 4.8, -1.5);
        altarSican.castShadow = true;
        grupoRaiz.add(altarSican);

        const solSican = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 1.5, 0.5, 16),
          matDorado,
        );
        solSican.rotation.x = Math.PI / 2;
        solSican.position.set(0, 5.9, -1.5);
        solSican.castShadow = true;
        grupoRaiz.add(solSican);

        // Sendero ecológico de madera entre los algarrobos
        const sendero = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.25, 16),
          matMadera,
        );
        sendero.position.set(0, 0.15, 7.5);
        sendero.receiveShadow = true;
        grupoRaiz.add(sendero);

        // Bosque seco denso de algarrobos (14 árboles)
        const bosqueCoords = [
          [-11, -10], [-11, -3], [-10, 4], [-11, 10], [-6, 12], [-5, 6],
          [11, -10], [11, -2], [10, 5], [11, 11], [6, 12], [5, 7],
          [-7, -11], [7, -11],
        ];
        const copaGeom = new THREE.DodecahedronGeometry(1.3);
        const troncoGeom = new THREE.CylinderGeometry(0.22, 0.35, 1.5);
        bosqueCoords.forEach(([vx, vz], idx) => {
          const esc = 0.85 + (idx % 4) * 0.28;
          const tronco = new THREE.Mesh(troncoGeom, matMadera);
          tronco.position.set(vx, 0.75, vz);
          tronco.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
          tronco.castShadow = true;
          grupoRaiz.add(tronco);

          const copa = new THREE.Mesh(
            copaGeom,
            idx % 2 === 0 ? matVegetacion : matFollajeClaro,
          );
          copa.position.set(vx, 1.9 * esc + 0.4, vz);
          copa.scale.set(esc * 1.15, esc * 0.85, esc * 1.15);
          copa.castShadow = true;
          grupoRaiz.add(copa);
        });
      } else {
        // --- MODELO 3D: COMPLEJO ARQUEOLÓGICO DE TÚCUME (VALLE DE PIRÁMIDES) ---
        const n1Geom = new THREE.BoxGeometry(22, 2.2, 22);
        const nivel1 = new THREE.Mesh(n1Geom, matAdobe);
        nivel1.position.y = 1.1;
        nivel1.castShadow = true;
        nivel1.receiveShadow = true;
        grupoRaiz.add(nivel1);

        const n2Geom = new THREE.BoxGeometry(16.5, 2.0, 16.5);
        const nivel2 = new THREE.Mesh(n2Geom, matPiedraGris);
        nivel2.position.y = 3.2;
        nivel2.castShadow = true;
        nivel2.receiveShadow = true;
        grupoRaiz.add(nivel2);

        const n3Geom = new THREE.BoxGeometry(11, 1.8, 11);
        const nivel3 = new THREE.Mesh(n3Geom, matAdobe);
        nivel3.position.y = 5.1;
        nivel3.castShadow = true;
        nivel3.receiveShadow = true;
        grupoRaiz.add(nivel3);

        const santuarioGeom = new THREE.BoxGeometry(6, 1.2, 6);
        const santuario = new THREE.Mesh(santuarioGeom, matDorado);
        santuario.position.y = 6.6;
        santuario.castShadow = true;
        santuario.receiveShadow = true;
        grupoRaiz.add(santuario);

        // Rampa ceremonial frontal
        const rampaGeom = new THREE.BoxGeometry(3.2, 0.6, 12);
        const rampa = new THREE.Mesh(rampaGeom, matPiedraGris);
        rampa.position.set(0, 2.4, 11.2);
        rampa.rotation.x = Math.PI / 8.2;
        rampa.castShadow = true;
        rampa.receiveShadow = true;
        grupoRaiz.add(rampa);

        // Pasarela moderna y canopy de museo
        const pasarelaGeom = new THREE.BoxGeometry(2.4, 0.35, 17);
        const pasarela = new THREE.Mesh(pasarelaGeom, matModerno);
        pasarela.position.set(-9.5, 0.25, 4);
        pasarela.castShadow = true;
        pasarela.receiveShadow = true;
        grupoRaiz.add(pasarela);

        const canopyGeom = new THREE.BoxGeometry(8, 0.2, 8);
        const canopy = new THREE.Mesh(canopyGeom, matModerno);
        canopy.position.set(0, 8.2, 0);
        canopy.castShadow = true;
        grupoRaiz.add(canopy);

        const colGeom = new THREE.CylinderGeometry(0.12, 0.12, 1.6);
        [[-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5], [3.5, 3.5]].forEach(
          ([cx, cz]) => {
            const col = new THREE.Mesh(colGeom, matModerno);
            col.position.set(cx, 7.3, cz);
            col.castShadow = true;
            grupoRaiz.add(col);
          },
        );

        // Vegetación desértica (Algarrobos)
        const posicionesArboles = [
          [-11, -8], [-10, 11], [11, -7], [10, 9], [7, 12], [-6, 13], [12, 2], [-12, -2],
        ];
        const copaGeom = new THREE.DodecahedronGeometry(1.0);
        const troncoGeom = new THREE.CylinderGeometry(0.2, 0.25, 1.2);

        posicionesArboles.forEach(([vx, vz], idx) => {
          const escala = 0.8 + (idx % 3) * 0.35;
          const tronco = new THREE.Mesh(troncoGeom, matMadera);
          tronco.position.set(vx, 0.6, vz);
          tronco.castShadow = true;
          grupoRaiz.add(tronco);

          const copa = new THREE.Mesh(copaGeom, matVegetacion);
          copa.position.set(vx, 1.5 * escala + 0.4, vz);
          copa.scale.set(escala, escala, escala);
          copa.castShadow = true;
          grupoRaiz.add(copa);
        });
      }

      // Estela o Placa 3D con la imagen asignada del administrador (si fue cargada)
      if (imagenAsignadaUrl) {
        const loaderTex = new THREE.TextureLoader();
        loaderTex.setCrossOrigin("anonymous");
        loaderTex.load(
          imagenAsignadaUrl,
          (textura) => {
            if (cancelado) return;
            textura.colorSpace = THREE.SRGBColorSpace;
            const matMarco = new THREE.MeshStandardMaterial({
              color: 0x174238,
              roughness: 0.4,
              transparent: true,
            });
            const matImagen = new THREE.MeshBasicMaterial({
              map: textura,
              transparent: true,
            });
            materialesDinamicosRef.current.push(matMarco, matImagen);

            const grupoPlaca = new THREE.Group();
            const poste = new THREE.Mesh(
              new THREE.CylinderGeometry(0.18, 0.24, 2.2),
              matMarco,
            );
            poste.position.y = 1.1;
            poste.castShadow = true;
            grupoPlaca.add(poste);

            const marco = new THREE.Mesh(
              new THREE.BoxGeometry(5.6, 4.0, 0.25),
              matMarco,
            );
            marco.position.y = 3.8;
            marco.castShadow = true;
            grupoPlaca.add(marco);

            const lienzoImg = new THREE.Mesh(
              new THREE.PlaneGeometry(5.1, 3.5),
              matImagen,
            );
            lienzoImg.position.set(0, 3.8, 0.14);
            grupoPlaca.add(lienzoImg);

            grupoPlaca.position.set(9.2, 0, 9.2);
            grupoPlaca.rotation.y = Math.PI / 5;
            grupoRaiz.add(grupoPlaca);
          },
          undefined,
          () => {
            // Si falla la carga de textura externa, no bloqueamos el render 3D
          },
        );
      }

      // Plano del QR con textura de alta definición y zona silenciosa
      const resolucion = 600;
      const canvasTextura = document.createElement("canvas");
      canvasTextura.width = resolucion;
      canvasTextura.height = resolucion;
      const ctx = canvasTextura.getContext("2d");

      if (ctx) {
        const margen = 34; // Margen generoso que garantiza la zona silenciosa
        const tamanoUtil = resolucion - margen * 2;
        const tamanoModulo = tamanoUtil / size;

        ctx.fillStyle = "#f6efe4";
        ctx.fillRect(0, 0, resolucion, resolucion);

        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (!qr.modules.get(r, c)) continue;
            const x = margen + c * tamanoModulo;
            const y = margen + r * tamanoModulo;

            const enEsquinaSupIzq = r < 7 && c < 7;
            const enEsquinaSupDer = r < 7 && c >= size - 7;
            const enEsquinaInfIzq = r >= size - 7 && c < 7;
            const esPatronEsquina =
              enEsquinaSupIzq || enEsquinaSupDer || enEsquinaInfIzq;

            if (esPatronEsquina) {
              ctx.fillStyle = "#3e4c5b";
            } else {
              const semilla = Math.sin(r * 12.9898 + c * 78.233) * 43758.5453;
              const rand = semilla - Math.floor(semilla);
              ctx.fillStyle =
                colorPrimario ||
                (rand > 0.94 ? "#b88328" : rand > 0.88 ? "#24583c" : "#7c341d");
            }

            ctx.beginPath();
            ctx.roundRect(
              x,
              y,
              tamanoModulo + 0.35,
              tamanoModulo + 0.35,
              tamanoModulo * 0.15,
            );
            ctx.fill();
          }
        }
      }

      const texturaQr = new THREE.CanvasTexture(canvasTextura);
      texturaQr.minFilter = THREE.LinearFilter;
      texturaQr.magFilter = THREE.LinearFilter;
      texturaQr.generateMipmaps = false;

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

      setCargando(false);
    }

    // =========================================================================
    // 3. BUCLE DE ANIMACIÓN Y ACOMODO AUTOMÁTICO CON EFECTO STAGGER
    // =========================================================================
    let ultimoTiempo = performance.now();

    function animar(tiempoActual: number) {
      animacionRef.current = requestAnimationFrame(animar);

      const delta = Math.min(0.1, (tiempoActual - ultimoTiempo) / 1000);
      ultimoTiempo = tiempoActual;

      const cam = camaraRef.current;
      const grp = grupoActivoRef.current;
      const qrMesh = mallaQrRef.current;
      if (!cam || !grp) return;

      const objetivo = destinoCamara.current === "aerea" ? 1 : 0;
      const velocidadTransicion = reduceMovimientoRef.current ? 8.0 : 3.0;

      progresoTransicion.current = THREE.MathUtils.lerp(
        progresoTransicion.current,
        objetivo,
        delta * velocidadTransicion,
      );

      const tGlobal = progresoTransicion.current;
      // Curva cúbica suave ease-in-out global
      const suaveGlobal = tGlobal * tGlobal * (3 - 2 * tGlobal);

      if (tGlobal > 0.985) {
        setVistaActual("aerea");
      } else if (tGlobal < 0.015) {
        setVistaActual("perspectiva");
      } else {
        setVistaActual("transicion");
      }

      // Comportamiento de animación según el estilo seleccionado
      if (estiloComposicion === "bloques") {
        const ventanaStagger = 0.68;

        for (let i = 0; i < grp.children.length; i++) {
          const mesh = grp.children[i] as THREE.Mesh;
          const datos = mesh.userData as DatosModuloBloque;
          if (!datos?.aerea || !datos?.persp) continue;

          // Cálculo del progreso individual con efecto stagger escalonado
          let tBloque = suaveGlobal;

          if (!reduceMovimientoRef.current) {
            const delay = datos.staggerDelay || 0;
            const tCrudo = Math.min(
              Math.max((tGlobal - delay) / ventanaStagger, 0),
              1,
            );
            // Curva ease-in-out individual para el bloque
            tBloque =
              tCrudo < 0.5
                ? 4 * tCrudo * tCrudo * tCrudo
                : 1 - Math.pow(-2 * tCrudo + 2, 3) / 2;
          }

          // Acomodo de posición (se desplaza automáticamente a su coordenada cenital)
          mesh.position.x = THREE.MathUtils.lerp(
            datos.persp.x,
            datos.aerea.x,
            tBloque,
          );
          mesh.position.y = THREE.MathUtils.lerp(
            datos.persp.y,
            datos.aerea.y,
            tBloque,
          );
          mesh.position.z = THREE.MathUtils.lerp(
            datos.persp.z,
            datos.aerea.z,
            tBloque,
          );

          // Acomodo de inclinación (des-inclina y alinea perpendicularmente)
          mesh.rotation.x = THREE.MathUtils.lerp(
            datos.persp.rotX,
            datos.aerea.rotX,
            tBloque,
          );
          mesh.rotation.y = THREE.MathUtils.lerp(
            datos.persp.rotY,
            datos.aerea.rotY,
            tBloque,
          );
          mesh.rotation.z = THREE.MathUtils.lerp(
            datos.persp.rotZ,
            datos.aerea.rotZ,
            tBloque,
          );

          // Nivelación de escala (de altura 3D a píxel fino plano de QR)
          mesh.scale.x = THREE.MathUtils.lerp(
            datos.persp.scaleX,
            datos.aerea.scaleX,
            tBloque,
          );
          mesh.scale.y = THREE.MathUtils.lerp(
            datos.persp.scaleY,
            datos.aerea.scaleY,
            tBloque,
          );
          mesh.scale.z = THREE.MathUtils.lerp(
            datos.persp.scaleZ,
            datos.aerea.scaleZ,
            tBloque,
          );
        }

        // Niebla reducida a cero en vista aérea para nitidez cristalina
        if (escena.fog) {
          (escena.fog as THREE.FogExp2).density = THREE.MathUtils.lerp(
            0.008,
            0,
            suaveGlobal,
          );
        }

        // Iluminación cenital directa sin sombras que distorsionen el QR
        sol.position.x = THREE.MathUtils.lerp(22, 0, suaveGlobal);
        sol.position.y = THREE.MathUtils.lerp(38, 55, suaveGlobal);
        sol.position.z = THREE.MathUtils.lerp(18, 0.01, suaveGlobal);
        sol.intensity = THREE.MathUtils.lerp(1.35, 1.25, suaveGlobal);
        luzAmbiente.intensity = THREE.MathUtils.lerp(0.85, 1.05, suaveGlobal);
      } else {
        // En modo esculpido: desvanecimiento suave de la pirámide hacia el QR plano
        for (const mat of materialesDinamicosRef.current) {
          (mat as THREE.MeshStandardMaterial).opacity = Math.max(
            0,
            1 - suaveGlobal * 1.05,
          );
        }
        grp.visible = suaveGlobal < 0.99;
        if (qrMesh) {
          (qrMesh.material as THREE.MeshBasicMaterial).opacity = suaveGlobal;
          qrMesh.visible = suaveGlobal > 0.01;
        }
      }

      // El terreno de arena se armoniza con el color base del QR
      sueloMat.color.lerpColors(
        new THREE.Color(0xede0cb),
        new THREE.Color(0xf6efe4),
        suaveGlobal,
      );

      // Rotación en perspectiva si no hay arrastre activo
      if (
        tGlobal < 0.95 &&
        !arrastrandoRef.current &&
        !reduceMovimientoRef.current
      ) {
        anguloRotacionAuto.current += delta * 0.2;
      }

      // Interpolación de cámara entre perspectiva 3D y vista cenital aérea
      const anguloEfectivo =
        anguloRotacionAuto.current + rotacionUsuarioRef.current.y;
      const radioOrbita = 38;
      const posXPersp = Math.cos(anguloEfectivo) * radioOrbita;
      const posZPersp = Math.sin(anguloEfectivo) * radioOrbita;
      const posYPersp = 19 + rotacionUsuarioRef.current.x * 12;

      const posXAerea = POSICION_AEREA.current.x;
      const posYAerea = POSICION_AEREA.current.y;
      const posZAerea = POSICION_AEREA.current.z;

      cam.position.x = THREE.MathUtils.lerp(posXPersp, posXAerea, suaveGlobal);
      cam.position.y = THREE.MathUtils.lerp(posYPersp, posYAerea, suaveGlobal);
      cam.position.z = THREE.MathUtils.lerp(posZPersp, posZAerea, suaveGlobal);

      cam.lookAt(TARGET_CENTRO.current);
      cam.up.set(0, 1 - suaveGlobal, -suaveGlobal).normalize();

      renderizador.render(escena, cam);
    }

    animacionRef.current = requestAnimationFrame(animar);

    function manejarResize() {
      if (!contenedor || !camaraRef.current || !renderizadorRef.current) return;
      const w = contenedor.clientWidth;
      const h = contenedor.clientHeight;
      camaraRef.current.aspect = w / h;
      camaraRef.current.updateProjectionMatrix();
      renderizadorRef.current.setSize(w, h);
    }

    window.addEventListener("resize", manejarResize);

    return () => {
      cancelado = true;
      window.removeEventListener("resize", manejarResize);
      if (animacionRef.current !== null) {
        cancelAnimationFrame(animacionRef.current);
      }
      renderizador.dispose();
      if (contenedor.contains(renderizador.domElement)) {
        contenedor.removeChild(renderizador.domElement);
      }
    };
  }, [urlVisita, estiloComposicion, modeloGlbUrl, imagenAsignadaUrl, colorPrimario]);

  // Manejo de interacción táctil / arrastre del ratón
  function manejarPointerDown(e: React.PointerEvent) {
    if (destinoCamara.current === "aerea") {
      irAPerspectiva();
      return;
    }
    arrastrandoRef.current = true;
    mousePrevRef.current = { x: e.clientX, y: e.clientY };
  }

  function manejarPointerMove(e: React.PointerEvent) {
    if (!arrastrandoRef.current || destinoCamara.current === "aerea") return;
    const deltaX = e.clientX - mousePrevRef.current.x;
    const deltaY = e.clientY - mousePrevRef.current.y;
    mousePrevRef.current = { x: e.clientX, y: e.clientY };

    rotacionUsuarioRef.current.y += deltaX * 0.008;
    rotacionUsuarioRef.current.x = Math.max(
      0.1,
      Math.min(1.4, rotacionUsuarioRef.current.x - deltaY * 0.008),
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
      {/* Selector interactivo de los modelos 3D cargados */}
      {permitirSelectorEstilo && (
        <div className="flex flex-wrap items-center justify-center gap-1 mb-2.5 rounded-2xl bg-stone-100/90 p-1 border border-stone-200/80 shadow-2xs w-full max-w-md">
          {[
            { id: "tucume", label: "🏯 Túcume" },
            { id: "sipan", label: "🏛️ Sipán" },
            { id: "pomac", label: "🌳 Pómac" },
            { id: "bloques", label: "🧱 Vóxeles" },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setEstiloComposicion(item.id as EstiloComposicion);
                irAPerspectiva();
              }}
              className={`flex-1 min-w-[70px] flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-all cursor-pointer ${
                estiloComposicion === item.id
                  ? "bg-[#174238] text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <span>{item.label}</span>
            </button>
          ))}
          {modeloGlbUrl && (
            <button
              type="button"
              onClick={() => {
                setEstiloComposicion("modelo_personalizado");
                irAPerspectiva();
              }}
              className={`flex-1 min-w-[75px] flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 text-[11px] font-semibold transition-all cursor-pointer ${
                estiloComposicion === "modelo_personalizado"
                  ? "bg-[#174238] text-white shadow-xs"
                  : "text-stone-600 hover:text-stone-900"
              }`}
            >
              <span>🏺 .GLB</span>
            </button>
          )}
        </div>
      )}

      {/* Contenedor del Lienzo WebGL 3D (Completamente responsive y táctil) */}
      <div
        ref={contenedorRef}
        onPointerDown={manejarPointerDown}
        onPointerMove={manejarPointerMove}
        onPointerUp={manejarPointerUp}
        onPointerLeave={manejarPointerUp}
        className="relative w-full max-w-[380px] aspect-square rounded-3xl overflow-hidden cursor-grab active:cursor-grabbing border border-stone-200/80 bg-gradient-to-b from-[#f8f5ee] to-[#ede4d3] shadow-inner touch-pan-y"
        title="Arrastra para rotar la pirámide 3D. Haz clic para elevarte a vista aérea QR."
      >
        {cargando && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#f8f5ee] z-20 space-y-2">
            <div className="size-8 rounded-full border-3 border-[#174238] border-t-transparent animate-spin" />
            <p className="text-xs font-semibold text-stone-600">
              Generando composición 3D…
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
          {vistaActual === "aerea" || destinoCamara.current === "aerea" ? (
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

      {/* Selector discreto a 2D */}
      <div className="mt-2.5 flex items-center justify-between w-full text-xs text-stone-600 border-t border-stone-200/70 pt-2">
        <span className="font-medium text-stone-700">
          {estiloComposicion === "bloques"
            ? "🧱 Composición Vóxel / Píxeles"
            : estiloComposicion === "sipan"
            ? "🏛️ Modelo 3D: Museo Tumbas Reales de Sipán"
            : estiloComposicion === "pomac"
            ? "🌳 Modelo 3D: Santuario Bosque de Pómac"
            : estiloComposicion === "tucume"
            ? "🏯 Modelo 3D: Pirámides de Túcume"
            : "🏺 Modelo 3D Personalizado"}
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
