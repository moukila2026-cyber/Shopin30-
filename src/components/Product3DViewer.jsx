import React from 'react';
import { Loader2, Pause, Play, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';

/**
 * Visionneuse 3D RÉELLE d'une fiche produit (WebGL / Three.js différé).
 *
 * Technique : la photographie du produit est plaquée sur un maillage
 * subdivisé (140×140) dont chaque sommet est déplacé en profondeur selon
 * une carte de profondeur estimée par IA (Depth Anything V2, voir
 * public/images/depth/). Le résultat est une vraie géométrie 3D orbitable :
 * le relief réagit à la lumière (normales recalculées), l'ombre portée
 * suit la rotation. L'orbite est volontairement limitée (±42° latéral,
 * ±30° vertical) : une photo ne contient pas l'arrière du produit.
 *
 * Three.js n'est importé qu'ici, en différé : le chunk `three3d` ne se
 * charge que lorsque cette vue est réellement affichée.
 */

let webglSupportCache = null;
export function supportsWebGL3d() {
  if (webglSupportCache !== null) return webglSupportCache;
  try {
    const canvas = document.createElement('canvas');
    webglSupportCache = Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
    );
  } catch {
    webglSupportCache = false;
  }
  return webglSupportCache;
}

const MAX_AZIMUTH = (42 * Math.PI) / 180;
const MIN_ELEVATION = (-30 * Math.PI) / 180;
const MAX_ELEVATION = (32 * Math.PI) / 180;
const SEGMENTS = 140;

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export function Product3DViewer({ photoUrl, depthUrl, productName, onAngle, onError, showHint = true }) {
  const hostRef = React.useRef(null);
  const wrapRef = React.useRef(null);
  const apiRef = React.useRef(null);
  const [loading, setLoading] = React.useState(true);
  const [autoRotate, setAutoRotate] = React.useState(
    () =>
      !(
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      )
  );
  const [angleDeg, setAngleDeg] = React.useState(0);
  const autoRef = React.useRef(autoRotate);
  const angleCbRef = React.useRef(onAngle);
  autoRef.current = autoRotate;
  angleCbRef.current = onAngle;

  const resetView = React.useCallback(() => {
    apiRef.current?.reset();
  }, []);
  const zoomBy = React.useCallback((factor) => {
    apiRef.current?.zoomBy(factor);
  }, []);

  React.useEffect(() => {
    const host = hostRef.current;
    if (!host || !photoUrl || !depthUrl) return undefined;
    let cancelled = false;
    let cleanup = null;
    setLoading(true);

    (async () => {
      try {
        const THREE = await import('three');
        const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
        if (cancelled) return;

        const depthImg = await new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('depth'));
          img.src = depthUrl;
        });
        const texLoader = new THREE.TextureLoader();
        texLoader.setCrossOrigin('anonymous');
        const photoTex = await texLoader.loadAsync(photoUrl);
        if (cancelled) return;
        photoTex.colorSpace = THREE.SRGBColorSpace;

        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.domElement.style.touchAction = 'none';
        renderer.domElement.style.cursor = 'grab';
        host.appendChild(renderer.domElement);
        // setSize(..., false) ne pose AUCUN style : sans ces 100 %, le
        // canvas s'affiche à sa taille en pixels multipliée par le
        // pixelRatio de l'écran et déborde du cadre (vu sur téléphone :
        // produit énorme et coupé). Le CSS .p3d-wrap canvas fait de même.
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';

        const scene = new THREE.Scene();
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

        // --- Géométrie : plan subdivisé déplacé par la carte de profondeur ---
        const iw = depthImg.naturalWidth || 512;
        const ih = depthImg.naturalHeight || 512;
        const aspect = iw / ih;
        const planeW = aspect >= 1 ? 2 : 2 * aspect;
        const planeH = aspect >= 1 ? 2 / aspect : 2;
        const segX = SEGMENTS;
        const segY = clamp(Math.round(SEGMENTS * (planeH / planeW)), 48, SEGMENTS);
        const geometry = new THREE.PlaneGeometry(planeW, planeH, segX, segY);

        const sample = document.createElement('canvas');
        sample.width = segX + 1;
        sample.height = segY + 1;
        const sctx = sample.getContext('2d', { willReadFrequently: true });
        sctx.drawImage(depthImg, 0, 0, sample.width, sample.height);
        const pixels = sctx.getImageData(0, 0, sample.width, sample.height).data;

        const MAX_DISP = 0.38 * Math.max(planeW, planeH);
        const positions = geometry.attributes.position;
        const uvs = geometry.attributes.uv;
        for (let i = 0; i < positions.count; i += 1) {
          const u = uvs.getX(i);
          const v = uvs.getY(i);
          const px = clamp(Math.round(u * segX), 0, segX);
          const py = clamp(Math.round((1 - v) * segY), 0, segY);
          const h = pixels[(py * sample.width + px) * 4] / 255; // blanc = proche
          // Fondu aux bords : le fond reste au plan arrière (raccord studio).
          const falloff =
            smoothstep(0, 0.13, u) *
            smoothstep(1, 0.87, u) *
            smoothstep(0, 0.13, v) *
            smoothstep(1, 0.87, v);
          const z = Math.pow(h, 1.2) * MAX_DISP * falloff;
          positions.setZ(i, z);
        }
        positions.needsUpdate = true;
        geometry.computeVertexNormals();

        const material = new THREE.MeshStandardMaterial({
          map: photoTex,
          roughness: 0.82,
          metalness: 0,
          envMapIntensity: 0.5,
        });
        const mesh = new THREE.Mesh(geometry, material);
        scene.add(mesh);

        const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
        keyLight.position.set(2.5, 3.2, 4);
        scene.add(keyLight);
        const fillLight = new THREE.DirectionalLight(0xfff2df, 0.4);
        fillLight.position.set(-3, 1, 2.5);
        scene.add(fillLight);

        const target = new THREE.Vector3(0, 0, MAX_DISP * 0.32);
        // Cadrage EXACT : la géométrie déplacée occupe une boîte
        // x ∈ [-planeW/2, planeW/2], y ∈ [-planeH/2, planeH/2], z ∈ [0, MAX_DISP].
        // Pour un coin, vu d'une caméra à distance r de la cible, il reste
        // dans le cadre ssi r ≥ s + max(|u| / tanH, |v| / tanV), où s est son
        // rapprochement vers la caméra et u/v ses écarts latéral/vertical.
        // Le maximum sur les 8 coins et les angles extrêmes d'orbite donne
        // le rayon minimal qui garde le produit ENTIER dans le cadre à
        // toute rotation (+ 6 % de marge). Cache par ratio de forme :
        // fitRadius est appelé à chaque événement de drag.
        let fitCacheAspect = -1;
        let fitCacheR = 0;
        const fitRadius = () => {
          if (fitCacheR > 0 && Math.abs(camera.aspect - fitCacheAspect) < 1e-4) return fitCacheR;
          const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
          const tanH = tanV * camera.aspect;
          const hw = planeW / 2;
          const hh = planeH / 2;
          const corners = [];
          for (const cx of [-hw, hw]) {
            for (const cy of [-hh, hh]) {
              for (const cz of [0, MAX_DISP]) corners.push([cx, cy, cz - target.z]);
            }
          }
          let need = 0;
          const azSteps = [-MAX_AZIMUTH, -MAX_AZIMUTH / 2, 0, MAX_AZIMUTH / 2, MAX_AZIMUTH];
          const elSteps = [MIN_ELEVATION, MIN_ELEVATION / 2, 0, MAX_ELEVATION / 2, MAX_ELEVATION];
          for (const az of azSteps) {
            for (const el of elSteps) {
              const ce = Math.cos(el);
              const zAxis = [Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce];
              let xAxis = [zAxis[2], 0, -zAxis[0]];
              const xl = Math.hypot(xAxis[0], xAxis[1], xAxis[2]) || 1;
              xAxis = [xAxis[0] / xl, xAxis[1] / xl, xAxis[2] / xl];
              const yAxis = [
                zAxis[1] * xAxis[2] - zAxis[2] * xAxis[1],
                zAxis[2] * xAxis[0] - zAxis[0] * xAxis[2],
                zAxis[0] * xAxis[1] - zAxis[1] * xAxis[0],
              ];
              for (const c of corners) {
                const s = c[0] * zAxis[0] + c[1] * zAxis[1] + c[2] * zAxis[2];
                const u = Math.abs(c[0] * xAxis[0] + c[1] * xAxis[1] + c[2] * xAxis[2]);
                const v = Math.abs(c[0] * yAxis[0] + c[1] * yAxis[1] + c[2] * yAxis[2]);
                need = Math.max(need, s + Math.max(u / tanH, v / tanV));
              }
            }
          }
          fitCacheAspect = camera.aspect;
          fitCacheR = need * 1.06;
          return fitCacheR;
        };

        const orbit = { az: 0, el: 0.1, r: 3.4 };
        const goal = { az: 0, el: 0.1, r: 3.4 };
        const velocity = { az: 0, el: 0 };
        let lastInteract = performance.now() / 1000;
        let dragging = false;

        const applyGoalFromFit = () => {
          goal.r = clamp(goal.r, fitRadius() * 0.62, fitRadius() * 1.7);
        };
        const reset = () => {
          goal.az = 0;
          goal.el = 0.1;
          goal.r = fitRadius();
          velocity.az = 0;
          velocity.el = 0;
          lastInteract = performance.now() / 1000;
        };
        apiRef.current = {
          reset,
          zoomBy: (factor) => {
            goal.r = clamp(goal.r * factor, fitRadius() * 0.62, fitRadius() * 1.7);
            lastInteract = performance.now() / 1000;
          },
        };

        const resize = () => {
          const w = host.clientWidth || 1;
          const h = host.clientHeight || 1;
          renderer.setSize(w, h, false);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          if (!dragging) applyGoalFromFit();
        };
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(host);
        resize();
        goal.r = fitRadius();
        orbit.r = goal.r;

        // --- Interactions : orbite au glisser, molette/pincess pour zoomer ---
        const pointers = new Map();
        let lastPinch = 0;
        const el = renderer.domElement;
        const onPointerDown = (event) => {
          event.stopPropagation();
          pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
          el.setPointerCapture?.(event.pointerId);
          dragging = true;
          velocity.az = 0;
          velocity.el = 0;
          el.style.cursor = 'grabbing';
          lastInteract = performance.now() / 1000;
        };
        const onPointerMove = (event) => {
          if (!pointers.has(event.pointerId)) return;
          event.stopPropagation();
          const prev = pointers.get(event.pointerId);
          const dx = event.clientX - prev.x;
          const dy = event.clientY - prev.y;
          pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
          lastInteract = performance.now() / 1000;
          if (pointers.size === 2) {
            const [a, b] = [...pointers.values()];
            const dist = Math.hypot(a.x - b.x, a.y - b.y);
            if (lastPinch > 0 && dist > 0) {
              goal.r = clamp(goal.r * (lastPinch / dist), fitRadius() * 0.62, fitRadius() * 1.7);
            }
            lastPinch = dist;
            return;
          }
          lastPinch = 0;
          const dAz = -dx * 0.0052;
          const dEl = dy * 0.0038;
          goal.az = clamp(goal.az + dAz, -MAX_AZIMUTH, MAX_AZIMUTH);
          goal.el = clamp(goal.el + dEl, MIN_ELEVATION, MAX_ELEVATION);
          velocity.az = dAz;
          velocity.el = dEl;
        };
        const endPointer = (event) => {
          pointers.delete(event.pointerId);
          lastPinch = 0;
          if (pointers.size === 0) {
            dragging = false;
            el.style.cursor = 'grab';
            lastInteract = performance.now() / 1000;
          }
        };
        const onWheel = (event) => {
          event.preventDefault();
          event.stopPropagation();
          goal.r = clamp(goal.r * Math.exp(event.deltaY * 0.0011), fitRadius() * 0.62, fitRadius() * 1.7);
          lastInteract = performance.now() / 1000;
        };
        const onKey = (event) => {
          const step = 0.14;
          if (event.key === 'ArrowLeft') goal.az = clamp(goal.az - step, -MAX_AZIMUTH, MAX_AZIMUTH);
          else if (event.key === 'ArrowRight') goal.az = clamp(goal.az + step, -MAX_AZIMUTH, MAX_AZIMUTH);
          else if (event.key === 'ArrowUp') goal.el = clamp(goal.el + step * 0.7, MIN_ELEVATION, MAX_ELEVATION);
          else if (event.key === 'ArrowDown') goal.el = clamp(goal.el - step * 0.7, MIN_ELEVATION, MAX_ELEVATION);
          else if (event.key === '+' || event.key === '=') goal.r = clamp(goal.r * 0.85, fitRadius() * 0.62, fitRadius() * 1.7);
          else if (event.key === '-') goal.r = clamp(goal.r * 1.18, fitRadius() * 0.62, fitRadius() * 1.7);
          else if (event.key === 'Home') { reset(); return; }
          else return;
          event.preventDefault();
          lastInteract = performance.now() / 1000;
        };
        el.addEventListener('pointerdown', onPointerDown);
        el.addEventListener('pointermove', onPointerMove);
        el.addEventListener('pointerup', endPointer);
        el.addEventListener('pointercancel', endPointer);
        el.addEventListener('wheel', onWheel, { passive: false });
        wrapRef.current?.addEventListener('keydown', onKey);

        let raf = 0;
        let lastReported = 999;
        const clockStart = performance.now() / 1000;
        const tick = () => {
          raf = requestAnimationFrame(tick);
          const now = performance.now() / 1000;

          if (!dragging) {
            // Inertie douce après relâchement.
            goal.az = clamp(goal.az + velocity.az, -MAX_AZIMUTH, MAX_AZIMUTH);
            goal.el = clamp(goal.el + velocity.el, MIN_ELEVATION, MAX_ELEVATION);
            velocity.az *= 0.9;
            velocity.el *= 0.9;
            // Balancement automatique lent (ping-pong, jamais l'arrière).
            if (autoRef.current && now - lastInteract > 2.5) {
              goal.az = Math.sin((now - clockStart) * 0.32) * MAX_AZIMUTH * 0.82;
              goal.el = 0.1 + Math.sin((now - clockStart) * 0.21) * 0.1;
            }
          }

          orbit.az += (goal.az - orbit.az) * 0.16;
          orbit.el += (goal.el - orbit.el) * 0.16;
          orbit.r += (goal.r - orbit.r) * 0.16;

          const ce = Math.cos(orbit.el);
          camera.position.set(
            target.x + orbit.r * Math.sin(orbit.az) * ce,
            target.y + orbit.r * Math.sin(orbit.el),
            target.z + orbit.r * Math.cos(orbit.az) * ce
          );
          camera.lookAt(target);

          const deg = Math.round((orbit.az * 180) / Math.PI);
          if (deg !== lastReported) {
            lastReported = deg;
            setAngleDeg(deg);
            angleCbRef.current?.(deg);
          }
          renderer.render(scene, camera);
        };
        tick();
        if (!cancelled) setLoading(false);

        cleanup = () => {
          cancelAnimationFrame(raf);
          resizeObserver.disconnect();
          el.removeEventListener('pointerdown', onPointerDown);
          el.removeEventListener('pointermove', onPointerMove);
          el.removeEventListener('pointerup', endPointer);
          el.removeEventListener('pointercancel', endPointer);
          el.removeEventListener('wheel', onWheel);
          wrapRef.current?.removeEventListener('keydown', onKey);
          geometry.dispose();
          material.dispose();
          photoTex.dispose();
          pmrem.dispose();
          scene.environment?.dispose?.();
          renderer.dispose();
          el.remove();
          apiRef.current = null;
        };
      } catch (err) {
        if (!cancelled) onError?.(err);
      }
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoUrl, depthUrl]);

  return (
    <div
      ref={wrapRef}
      className="p3d-wrap absolute inset-0 outline-none"
      role="img"
      tabIndex={0}
      aria-label={`Vue 3D réelle de ${productName || 'l’article'} : glissez pour orbiter autour du produit, molette ou pincement pour zoomer, flèches du clavier pour pivoter.`}
    >
      <div className="p3d-shadow" style={{ transform: `translateX(${-angleDeg * 1.6}px) scaleX(${1 - Math.abs(angleDeg) / 320})` }} aria-hidden="true" />
      <div ref={hostRef} className="absolute inset-0" />
      {loading && (
        <div className="p3d-loading" role="status" aria-label="Construction de la vue 3D">
          <Loader2 className="w-6 h-6 animate-spin" />
          <span>Construction de la 3D…</span>
        </div>
      )}
      <span className="p360-badge">
        3D réelle · {angleDeg > 0 ? '+' : ''}
        {angleDeg}°
      </span>
      <div className="p360-controls">
        <button
          type="button"
          aria-label={autoRotate ? 'Arrêter le balancement automatique' : 'Relancer le balancement automatique'}
          aria-pressed={autoRotate}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setAutoRotate((v) => !v)}
        >
          {autoRotate ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
        </button>
        <button
          type="button"
          aria-label="Recentrer la vue 3D"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={resetView}
        >
          <RotateCcw className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Rapprocher la vue 3D"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => zoomBy(0.8)}
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          type="button"
          aria-label="Éloigner la vue 3D"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => zoomBy(1.25)}
        >
          <ZoomOut className="w-4 h-4" />
        </button>
      </div>
      {showHint && (
        <span className="p360-hint">Glissez pour orbiter en 3D · pincez pour zoomer</span>
      )}
    </div>
  );
}
