import React from 'react';
import {
  ArrowRight,
  Flame,
  MousePointerClick,
  MoveHorizontal,
  QrCode,
  Rotate3d,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { formatFcfa } from '../../shared/catalog.js';
import { webpSrcSet } from './ProductCard.jsx';

// Produits mis en scène dans le carrousel 3D : un par univers de la boutique,
// choisis pour être immédiatement reconnaissables en vitrine.
const FEATURED_IDS = [
  'tee-shirt-uni-col-rond',
  'moto-apsonic-x1',
  'smart-frigo-4-portes-inverter-inox',
  'montre-casio-edifice-saphir-acier',
  'smart-lave-linge-10kg-stml-108m',
  'sneakers-puma-noir',
  'tunique-a01-blanche',
  'smart-bouilloire-rouge-stpe-249rb',
];

function pickFeatured(products = []) {
  const byId = new Map(products.map((p) => [p.id, p]));
  const picked = FEATURED_IDS.map((id) => byId.get(id)).filter(Boolean);
  if (picked.length >= 4) return picked.slice(0, 8);
  // Repli : les premiers articles de rayons différents.
  const seen = new Set(picked.map((p) => p.category));
  for (const p of products) {
    if (picked.length >= 8) break;
    if (!seen.has(p.category) && p.imageUrl) {
      picked.push(p);
      seen.add(p.category);
    }
  }
  return picked;
}

function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Vitrine 3D WebGL (Three.js, chargé en différé) : les vrais produits de la
 * boutique tournent sur un carrousel, se pivotent à la souris / au doigt et
 * s'ouvrent au clic. Repli automatique en cartes CSS 3D si WebGL est
 * indisponible ou si l'utilisateur a réduit les animations.
 */
export function Hero3D({ products = [], onSelectProduct, onOpenPromos, onOpenTrack, onOpenRayonTour }) {
  const mountRef = React.useRef(null);
  const [featured] = React.useState(() => pickFeatured(products));
  const [frontProduct, setFrontProduct] = React.useState(() => featured[0] || null);
  const [webglFailed, setWebglFailed] = React.useState(false);
  const [dragged, setDragged] = React.useState(false);
  const staticMode = webglFailed || prefersReducedMotion();

  React.useEffect(() => {
    if (staticMode || !featured.length) return undefined;
    let disposed = false;
    let cleanup = null;

    (async () => {
      let THREE;
      try {
        THREE = await import('three');
      } catch {
        if (!disposed) setWebglFailed(true);
        return;
      }
      if (disposed || !mountRef.current) return;

      const mount = mountRef.current;
      let renderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        setWebglFailed(true);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setClearColor(0x000000, 0);
      mount.appendChild(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0, 1.15, 8.4);

      scene.add(new THREE.AmbientLight(0xffffff, 0.85));
      const keyLight = new THREE.DirectionalLight(0xffe9c4, 1.6);
      keyLight.position.set(3, 5, 6);
      scene.add(keyLight);
      const rimLight = new THREE.PointLight(0xc6743b, 18, 30);
      rimLight.position.set(-5, 2, -3);
      scene.add(rimLight);

      // Halo au sol : dégradé radial dessiné en canvas, teinte or Pèrôkadô.
      const glowCanvas = document.createElement('canvas');
      glowCanvas.width = glowCanvas.height = 256;
      const gctx = glowCanvas.getContext('2d');
      const grad = gctx.createRadialGradient(128, 128, 8, 128, 128, 128);
      grad.addColorStop(0, 'rgba(232,189,105,0.55)');
      grad.addColorStop(0.55, 'rgba(198,116,59,0.22)');
      grad.addColorStop(1, 'rgba(198,116,59,0)');
      gctx.fillStyle = grad;
      gctx.fillRect(0, 0, 256, 256);
      const glowTexture = new THREE.CanvasTexture(glowCanvas);
      const glow = new THREE.Mesh(
        new THREE.CircleGeometry(4.6, 48),
        new THREE.MeshBasicMaterial({ map: glowTexture, transparent: true, depthWrite: false })
      );
      glow.rotation.x = -Math.PI / 2;
      glow.position.y = -1.45;
      scene.add(glow);

      // Poussière dorée en suspension.
      const particleCount = 320;
      const positions = new Float32Array(particleCount * 3);
      for (let i = 0; i < particleCount; i += 1) {
        positions[i * 3] = (Math.random() - 0.5) * 13;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 6.5;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 9 - 1;
      }
      const particleGeometry = new THREE.BufferGeometry();
      particleGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const particles = new THREE.Points(
        particleGeometry,
        new THREE.PointsMaterial({
          color: 0xe8bd69,
          size: 0.045,
          transparent: true,
          opacity: 0.75,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      scene.add(particles);

      // Carrousel : une carte par produit, bord clair façon présentation studio.
      const ring = new THREE.Group();
      scene.add(ring);
      const radius = 3.35;
      const step = (Math.PI * 2) / featured.length;
      const loader = new THREE.TextureLoader();
      const disposables = [glowTexture, particleGeometry, particles.material, glow.geometry, glow.material];
      const hitMeshes = featured.map((product, index) => {
        const holder = new THREE.Group();
        const angle = index * step;
        holder.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
        holder.lookAt(Math.sin(angle) * radius * 2, 0, Math.cos(angle) * radius * 2);
        const backing = new THREE.Mesh(
          new THREE.PlaneGeometry(1.68, 1.68),
          new THREE.MeshStandardMaterial({ color: 0xf8f2e4, roughness: 0.55, metalness: 0.05 })
        );
        backing.position.z = -0.015;
        holder.add(backing);
        const face = new THREE.Mesh(
          new THREE.PlaneGeometry(1.52, 1.52),
          new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32, metalness: 0.02 })
        );
        face.position.z = 0.012;
        face.userData.product = product;
        holder.add(face);
        loader.load(
          webpSrcSet(product.imageUrl, 400) || product.imageUrl,
          (texture) => {
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.anisotropy = 4;
            face.material.map = texture;
            face.material.needsUpdate = true;
            const img = texture.image;
            if (img && img.width && img.height) {
              const ratio = Math.max(0.68, Math.min(1.25, img.height / img.width));
              face.userData.ratioY = ratio;
              face.scale.y = ratio * (face.userData.zoom || 1);
              backing.scale.y = 1.105 * ratio;
            }
          },
          undefined,
          () => {
            loader.load(product.imageUrl, (texture) => {
              texture.colorSpace = THREE.SRGBColorSpace;
              face.material.map = texture;
              face.material.needsUpdate = true;
            });
          }
        );
        ring.add(holder);
        disposables.push(backing.geometry, backing.material, face.geometry, face.material);
        return face;
      });
      ring.position.y = 0.1;

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2(10, 10);
      let hovered = null;
      let dragging = false;
      let lastX = 0;
      let downX = 0;
      let downTime = 0;
      let velocity = 0;
      let targetTilt = 0;
      let tiltX = 0;
      let pointerOnStage = false;

      const setPointer = (event) => {
        const rect = mount.getBoundingClientRect();
        pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      };
      const onPointerDown = (event) => {
        dragging = true;
        lastX = downX = event.clientX;
        downTime = performance.now();
        velocity = 0;
        mount.style.cursor = 'grabbing';
        mount.setPointerCapture?.(event.pointerId);
      };
      const onPointerMove = (event) => {
        pointerOnStage = true;
        setPointer(event);
        if (!dragging) return;
        const dx = event.clientX - lastX;
        lastX = event.clientX;
        velocity = dx * 0.00055;
        ring.rotation.y += dx * 0.0055;
        if (Math.abs(event.clientX - downX) > 8) setDragged(true);
      };
      const onPointerUp = (event) => {
        const wasDragging = dragging;
        dragging = false;
        mount.style.cursor = hovered ? 'pointer' : 'grab';
        if (!wasDragging) return;
        const shortTap =
          Math.abs(event.clientX - downX) < 8 && performance.now() - downTime < 450;
        if (shortTap) {
          setPointer(event);
          raycaster.setFromCamera(pointer, camera);
          const hit = raycaster.intersectObjects(hitMeshes, false)[0];
          if (hit?.object.userData.product) onSelectProduct?.(hit.object.userData.product);
        }
      };
      const onPointerLeave = () => {
        pointerOnStage = false;
        pointer.set(10, 10);
      };
      mount.addEventListener('pointerdown', onPointerDown);
      mount.addEventListener('pointermove', onPointerMove);
      mount.addEventListener('pointerup', onPointerUp);
      mount.addEventListener('pointercancel', onPointerUp);
      mount.addEventListener('pointerleave', onPointerLeave);

      const resize = () => {
        const width = mount.clientWidth || 1;
        const height = mount.clientHeight || 1;
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.position.z = camera.aspect < 0.9 ? 11.5 : camera.aspect < 1.25 ? 9.6 : 8.4;
        camera.lookAt(0, 0.1, 0);
        camera.updateProjectionMatrix();
      };
      resize();
      const resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(mount);

      let frame = 0;
      let lastFrontIndex = -1;
      const clock = new THREE.Clock();
      const animate = () => {
        if (disposed) return;
        frame = requestAnimationFrame(animate);
        const t = clock.getElapsedTime();
        if (!dragging) {
          velocity *= 0.985;
          const speed = 0.0016 + velocity;
          ring.rotation.y += hovered && pointerOnStage && !dragging ? speed * 0.25 : speed;
        }
        ring.position.y = 0.1 + Math.sin(t * 0.9) * 0.07;
        particles.rotation.y = t * 0.015;
        particles.position.y = Math.sin(t * 0.4) * 0.08;

        // Survol : la carte visée se détache du carrousel.
        if (!dragging && pointerOnStage) {
          raycaster.setFromCamera(pointer, camera);
          const hit = raycaster.intersectObjects(hitMeshes, false)[0];
          hovered = hit?.object || null;
        } else if (dragging) {
          hovered = null;
        }
        for (const mesh of hitMeshes) {
          const targetZoom = mesh === hovered ? 1.08 : 1;
          mesh.userData.zoom = THREE.MathUtils.lerp(mesh.userData.zoom ?? 1, targetZoom, 0.14);
          const zoom = mesh.userData.zoom;
          const ratioY = mesh.userData.ratioY || 1;
          mesh.scale.set(zoom, ratioY * zoom, 1);
          mesh.position.z = THREE.MathUtils.lerp(mesh.position.z, mesh === hovered ? 0.1 : 0.012, 0.14);
        }
        mount.style.cursor = dragging ? 'grabbing' : hovered ? 'pointer' : 'grab';

        // Inclinaison douce de la caméra qui suit le pointeur (parallaxe).
        const goalTilt = pointerOnStage && !dragging ? pointer.x * 0.55 : 0;
        targetTilt = goalTilt;
        tiltX = THREE.MathUtils.lerp(tiltX, targetTilt, 0.045);
        camera.position.x = tiltX;
        camera.lookAt(0, 0.1, 0);

        // Produit au premier plan : étiquette synchronisée sous la scène.
        let bestIndex = 0;
        let bestDistance = Infinity;
        for (let i = 0; i < featured.length; i += 1) {
          let a = (ring.rotation.y + i * step) % (Math.PI * 2);
          if (a > Math.PI) a -= Math.PI * 2;
          if (a < -Math.PI) a += Math.PI * 2;
          const d = Math.abs(a);
          if (d < bestDistance) {
            bestDistance = d;
            bestIndex = i;
          }
        }
        if (bestIndex !== lastFrontIndex) {
          lastFrontIndex = bestIndex;
          setFrontProduct(featured[bestIndex]);
        }

        renderer.render(scene, camera);
      };
      animate();

      cleanup = () => {
        cancelAnimationFrame(frame);
        resizeObserver.disconnect();
        mount.removeEventListener('pointerdown', onPointerDown);
        mount.removeEventListener('pointermove', onPointerMove);
        mount.removeEventListener('pointerup', onPointerUp);
        mount.removeEventListener('pointercancel', onPointerUp);
        mount.removeEventListener('pointerleave', onPointerLeave);
        disposables.forEach((d) => d?.dispose?.());
        hitMeshes.forEach((m) => m.material.map?.dispose?.());
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staticMode, featured]);

  const scrollToCatalog = () => {
    document.getElementById('catalogue')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section className="hero3d relative mx-2 mt-3 overflow-hidden rounded-[26px] text-white shadow-[0_30px_70px_rgba(23,25,20,0.35)] sm:mx-4" aria-label="Boutique en ligne Pèrôkadô">
      <div className="hero3d-bg" aria-hidden="true" />
      <div className="relative z-10 mx-auto grid w-full max-w-[1500px] items-center gap-2 px-4 pb-14 pt-8 sm:px-10 sm:pt-10 lg:grid-cols-[minmax(330px,5fr)_7fr] lg:gap-4 lg:px-16">
        <div className="max-w-xl space-y-4 pt-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-extrabold tracking-[0.18em] text-[#E8BD69] backdrop-blur">
            <Sparkles className="h-3.5 w-3.5" />
            BOUTIQUE EN LIGNE — DALOA
          </span>
          <h1 className="text-3xl font-extrabold leading-[1.08] tracking-tight sm:text-4xl lg:text-[2.9rem]">
            Le marché de Daloa,
            <span className="hero3d-gradient-text"> livré chez vous.</span>
          </h1>
          <p className="max-w-md text-sm leading-relaxed text-white/80 sm:text-base">
            {products.length || featured.length} articles à découvrir : électroménager,
            motos, quincaillerie, mode et chaussures. Commandez en ligne, payez par
            Mobile Money en toute sécurité, et suivez votre colis par QR jusqu’à votre porte.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={scrollToCatalog}
              className="hero3d-cta-primary inline-flex items-center gap-1.5 rounded-full px-5 py-3 text-sm font-bold text-[#241A08] cursor-pointer"
            >
              Découvrir la boutique
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenPromos?.()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/30 bg-white/10 px-5 py-3 text-sm font-semibold backdrop-blur transition hover:bg-white/20 cursor-pointer"
            >
              <Flame className="h-4 w-4 text-[#E8BD69]" />
              Promos du moment
            </button>
            {onOpenRayonTour && (
              <button
                type="button"
                onClick={() => onOpenRayonTour()}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E8BD69]/60 bg-[#E8BD69]/15 px-5 py-3 text-sm font-semibold backdrop-blur transition hover:bg-[#E8BD69]/30 cursor-pointer"
              >
                <Rotate3d className="h-4 w-4 text-[#E8BD69]" />
                Visite guidée des rayons
              </button>
            )}
          </div>
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-[11px] font-medium text-white/75 sm:text-xs">
            <li className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#7FD1AE]" /> Paiement Mobile Money sécurisé
            </li>
            <li className="inline-flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-[#E8BD69]" /> Livraison dès 1 000 F à Daloa
            </li>
            <li>
              <button
                type="button"
                onClick={() => onOpenTrack?.()}
                className="inline-flex items-center gap-1.5 font-semibold text-white/85 underline-offset-2 hover:underline cursor-pointer"
              >
                <QrCode className="h-4 w-4 text-[#E8BD69]" /> Suivi colis QR
              </button>
            </li>
          </ul>
        </div>

        <div className="relative">
          {staticMode ? (
            <div className="hero3d-fallback" aria-label="Produits en vedette">
              {featured.map((product, index) => (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => onSelectProduct?.(product)}
                  className="hero3d-fallback-card group cursor-pointer"
                  style={{ '--tilt': `${index % 2 === 0 ? -4 : 4}deg` }}
                >
                  <img
                    src={webpSrcSet(product.imageUrl, 400)}
                    srcSet={`${webpSrcSet(product.imageUrl, 400)} 400w, ${webpSrcSet(product.imageUrl, 800)} 800w`}
                    sizes="180px"
                    alt={product.name}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = product.imageUrl;
                    }}
                    className="h-full w-full object-contain"
                  />
                  <span className="hero3d-fallback-label">
                    {product.name} · {formatFcfa(product.price)}
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <div
                ref={mountRef}
                className="hero3d-stage h-[330px] select-none sm:h-[430px] lg:h-[520px]"
                style={{ touchAction: 'pan-y' }}
                aria-hidden="true"
              />
              <p className="hero3d-hint">
                {dragged ? (
                  <MousePointerClick className="h-3.5 w-3.5" />
                ) : (
                  <MoveHorizontal className="h-3.5 w-3.5" />
                )}
                {dragged ? 'Cliquez un produit pour l\u2019ouvrir' : 'Glissez pour découvrir nos produits'}
              </p>
              {frontProduct && (
                <button
                  type="button"
                  onClick={() => onSelectProduct?.(frontProduct)}
                  className="hero3d-front-chip group cursor-pointer"
                  aria-label={`Voir ${frontProduct.name}, ${formatFcfa(frontProduct.price)}`}
                >
                  <span className="min-w-0">
                    <span className="block truncate text-xs font-bold text-white sm:text-sm">
                      {frontProduct.name}
                    </span>
                    <span className="block text-[11px] font-semibold text-[#E8BD69]">
                      {formatFcfa(frontProduct.price)}
                      {frontProduct.compareAtPrice > frontProduct.price &&
                        ` · barré ${formatFcfa(frontProduct.compareAtPrice)}`}
                    </span>
                  </span>
                  <span className="hero3d-front-chip-arrow" aria-hidden="true">
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
