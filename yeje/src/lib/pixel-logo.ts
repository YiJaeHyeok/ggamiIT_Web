/**
 * Pure-white (#FFFFFF) HTML5 Canvas pixel-particle renderer for the YEJE hero logo.
 * Physics parameters ported from ggami.vercel.app/pixels.html (photo-particles.js):
 * - Desktop: mouse hover disperses pixels with spring ease (0.16)
 * - Mobile (Android/iOS): touch-down + drag disperses pixels via pointer capture
 *   while touch-action: none is scoped strictly to the canvas so page scroll outside is unaffected.
 */

interface Particle {
  baseX: number;
  baseY: number;
  dx: number;
  dy: number;
  size: number;
  alpha: number;
  phase: number;
}

export function mountPixelLogo(slot: HTMLElement): () => void {
  const prefersReduced =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReduced) {
    return () => {};
  }

  let destroyed = false;
  let rafId = 0;
  let isVisible = true;
  let particles: Particle[] = [];
  let logoW = 0;
  let logoH = 0;
  let pad = 40;
  let dpr = 1;

  const pointer = {
    active: false,
    x: -9999,
    y: -9999,
    pointerType: "mouse",
  };

  const canvas = document.createElement("canvas");
  canvas.className = "th5-pixel-canvas";
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "YEJE 교회 로고");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return () => {};
  }

  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = "/assets/yeje-logo.png";

  function buildParticles() {
    if (destroyed || !img.complete || img.naturalWidth === 0) return;

    const rect = slot.getBoundingClientRect();
    const isMobile = window.innerWidth <= 640;
    pad = isMobile ? 24 : 44;
    logoW = Math.max(48, Math.round(rect.width || (isMobile ? 64 : 220)));
    logoH = Math.max(44, Math.round(rect.height || (isMobile ? 60 : 208)));
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    const totalW = logoW + pad * 2;
    const totalH = logoH + pad * 2;
    canvas.width = Math.round(totalW * dpr);
    canvas.height = Math.round(totalH * dpr);

    // Sample logo pixels on offscreen canvas
    const off = document.createElement("canvas");
    off.width = logoW;
    off.height = logoH;
    const offCtx = off.getContext("2d", { willReadFrequently: true });
    if (!offCtx) return;

    // Fit yeje-logo.png preserving aspect ratio inside logoW x logoH
    const scale = Math.min(logoW / img.naturalWidth, logoH / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const offsetX = (logoW - drawW) / 2;
    const offsetY = (logoH - drawH) / 2;

    offCtx.clearRect(0, 0, logoW, logoH);
    offCtx.drawImage(img, offsetX, offsetY, drawW, drawH);

    const imgData = offCtx.getImageData(0, 0, logoW, logoH).data;
    // Choose dense particle step so enlarged desktop logo stays crisp and detailed
    const step = logoW <= 84 ? 2 : logoW <= 180 ? 2.5 : 3;
    const pixelSize = logoW <= 84 ? 1.85 : step * 0.86;

    const nextParticles: Particle[] = [];
    for (let y = 0; y < logoH; y += step) {
      const py = Math.min(logoH - 1, Math.floor(y));
      for (let x = 0; x < logoW; x += step) {
        const px = Math.min(logoW - 1, Math.floor(x));
        const a = imgData[(py * logoW + px) * 4 + 3];
        if (a > 40) {
          const normA = a / 255;
          nextParticles.push({
            baseX: x,
            baseY: y,
            dx: 0,
            dy: 0,
            size: pixelSize,
            alpha: 0.85 + normA * 0.15,
            phase: (x * 0.07 + y * 0.09) % (Math.PI * 2),
          });
        }
      }
    }
    particles = nextParticles;
  }

  function updatePointerCoords(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left - pad;
    pointer.y = e.clientY - rect.top - pad;
    pointer.pointerType = e.pointerType || "mouse";
  }

  const onPointerDown = (e: PointerEvent) => {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture errors on unsupported devices
    }
    isVisible = true;
    pointer.active = true;
    updatePointerCoords(e);
    startLoop();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === "mouse") {
      isVisible = true;
      pointer.active = true;
      updatePointerCoords(e);
      startLoop();
    } else if (pointer.active || e.buttons > 0) {
      isVisible = true;
      pointer.active = true;
      updatePointerCoords(e);
      startLoop();
    }
  };

  const onPointerRelease = () => {
    pointer.active = false;
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerRelease);
  canvas.addEventListener("pointercancel", onPointerRelease);
  canvas.addEventListener("pointerleave", onPointerRelease);

  function renderFrame(forcePaint = false) {
    rafId = 0;
    if (destroyed || !ctx || (!isVisible && !forcePaint)) return;

    const totalW = logoW + pad * 2;
    const totalH = logoH + pad * 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, totalW, totalH);

    const radius =
      pointer.pointerType === "touch"
        ? Math.max(22, Math.min(logoW, logoH) * 0.13)
        : Math.max(16, Math.min(logoW, logoH) * 0.1);
    const strength = pointer.pointerType === "touch" ? 42 : 34;

    let stillMoving = pointer.active;

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      let forceX = 0;
      let forceY = 0;

      if (pointer.active) {
        const dx = p.baseX - pointer.x;
        const dy = p.baseY - pointer.y;
        const dist = Math.hypot(dx, dy);
        if (dist < radius) {
          const force = Math.pow(1 - dist / radius, 2) * strength;
          const inv = 1 / Math.max(1, dist);
          forceX = dx * inv * force;
          forceY = dy * inv * force;
        }
      }

      p.dx += (forceX - p.dx) * 0.16;
      p.dy += (forceY - p.dy) * 0.16;

      if (!stillMoving && (Math.abs(p.dx) > 0.08 || Math.abs(p.dy) > 0.08)) {
        stillMoving = true;
      }

      ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha.toFixed(2)})`;
      ctx.fillRect(pad + p.baseX + p.dx, pad + p.baseY + p.dy, p.size, p.size);
    }

    if (stillMoving && isVisible && !destroyed) {
      rafId = window.requestAnimationFrame(() => renderFrame(false));
    }
  }

  function startLoop() {
    if (!rafId && isVisible && !destroyed && particles.length > 0) {
      rafId = window.requestAnimationFrame(() => renderFrame(false));
    }
  }

  let io: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible) {
          renderFrame(true);
        } else if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.01 }
    );
    io.observe(slot);
  }

  let resizeTimer = 0;
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      buildParticles();
      renderFrame(true);
    }, 120);
  };
  window.addEventListener("resize", onResize, { passive: true });

  const init = () => {
    if (destroyed) return;
    if (!slot.contains(canvas)) {
      slot.appendChild(canvas);
    }
    buildParticles();
    slot.classList.add("is-canvas-ready");
    renderFrame();
  };

  if (img.complete && img.naturalWidth > 0) {
    init();
  } else {
    img.addEventListener("load", init, { once: true });
  }

  return () => {
    destroyed = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    window.clearTimeout(resizeTimer);
    io?.disconnect();
    window.removeEventListener("resize", onResize);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerRelease);
    canvas.removeEventListener("pointercancel", onPointerRelease);
    canvas.removeEventListener("pointerleave", onPointerRelease);
    if (canvas.parentElement === slot) {
      slot.removeChild(canvas);
    }
    slot.classList.remove("is-canvas-ready");
  };
}
