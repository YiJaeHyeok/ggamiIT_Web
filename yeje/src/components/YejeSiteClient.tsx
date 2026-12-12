"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import core from "@/lib/yeje-core.js";
import { renderThemeHtml } from "@/lib/yeje-renderer.js";
import type { ChurchSiteData } from "@/lib/site-data";
import type { UserProfile } from "@/lib/auth";
import { canAccessWorshipStudio, canManageSite, defaultLandingPath } from "@/lib/roles";
import { formatUserLabel } from "@/components/InternalNav";
import { mountPixelLogo } from "@/lib/pixel-logo";
import { InquirySection } from "@/components/InquirySection";

const YejeSiteHtml = memo(function YejeSiteHtml({
  html,
  mainRef,
}: {
  html: string;
  mainRef: React.RefObject<HTMLElement | null>;
}) {
  const { beforeFooter, footerHtml } = useMemo(() => {
    const idx = html.lastIndexOf('<footer id="contact"');
    if (idx === -1) return { beforeFooter: html, footerHtml: "" };
    return {
      beforeFooter: html.slice(0, idx),
      footerHtml: html.slice(idx),
    };
  }, [html]);

  const beforeMarkup = useMemo(() => ({ __html: beforeFooter }), [beforeFooter]);
  const footerMarkup = useMemo(() => ({ __html: footerHtml }), [footerHtml]);

  return (
    <main id="yeje-main" ref={mainRef} className="yeje-main" tabIndex={-1}>
      <div dangerouslySetInnerHTML={beforeMarkup} />
      <InquirySection />
      {footerHtml && <div dangerouslySetInnerHTML={footerMarkup} />}
    </main>
  );
});

export function YejeSiteClient({
  initialData,
  profile,
}: {
  initialData: ChurchSiteData;
  profile: UserProfile | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mainRef = useRef<HTMLElement | null>(null);
  const [toast, setToast] = useState<string>("");
  const [activeNewsId, setActiveNewsId] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  const previewTheme = searchParams.get("theme");
  const activeTheme = core.normalizeThemeId(
    previewTheme || initialData.activeTheme || "c"
  );

  const html = useMemo(
    () => renderThemeHtml(activeTheme, initialData, { isLoggedIn: Boolean(profile) }),
    [activeTheme, initialData, profile]
  );

  const activeNews = useMemo(
    () => initialData.news.find((n) => n.id === activeNewsId) ?? null,
    [initialData.news, activeNewsId]
  );

  useEffect(() => {
    document.body.dataset.theme = activeTheme;
  }, [activeTheme]);

  // Dynamic scroll reveal ('is-revealed') + hero fade-away + hash jump instant reveal
  useEffect(() => {
    const root = mainRef.current;
    if (!root) return;

    const prefersReducedMotion = () =>
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const revealEls = Array.from(root.querySelectorAll("[data-reveal]"));
    const scrollZoomEls = Array.from(
      root.querySelectorAll("[data-scroll-zoom]")
    ) as HTMLElement[];

    if (!prefersReducedMotion()) {
      document.body.classList.add("yeje-motion-ready");
    }

    const settleScrollZoom = (el: HTMLElement) => {
      el.style.transform = "translate3d(0, 0, 0) scale(1)";
      el.style.opacity = "1";
      el.style.borderRadius = "14px";
      const innerImg = el.querySelector("[data-scroll-zoom-img]") as HTMLElement | null;
      if (innerImg) innerImg.style.transform = "scale(1)";
    };

    const revealAll = () => {
      revealEls.forEach((el) => el.classList.add("is-revealed"));
      scrollZoomEls.forEach(settleScrollZoom);
    };

    // Mount pure-white HTML5 Canvas pixel-particle logo into [data-pixel-logo-slot]
    const pixelCleanups: Array<() => void> = [];
    root.querySelectorAll("[data-pixel-logo-slot]").forEach((slot) => {
      pixelCleanups.push(mountPixelLogo(slot as HTMLElement));
    });

    let observer: IntersectionObserver | null = null;

    if (
      prefersReducedMotion() ||
      typeof IntersectionObserver === "undefined" ||
      Boolean(window.location.hash)
    ) {
      revealAll();
    } else if (revealEls.length > 0) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add("is-revealed");
            observer?.unobserve(entry.target);
          });
        },
        { rootMargin: "0px 0px -4% 0px", threshold: 0.04 }
      );
      revealEls.forEach((el) => observer?.observe(el));
    }

    const onHashChange = () => revealAll();
    const onBeforePrint = () => revealAll();
    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("beforeprint", onBeforePrint);

    let rafId = 0;
    const updateHeroScrollFade = () => {
      rafId = 0;
      setShowBackToTop(window.scrollY > 420);

      // Ensure elements already above or within viewport are always revealed
      const vh = window.innerHeight || 800;
      const isMobileView = window.innerWidth <= 768;
      for (const el of revealEls) {
        if (!el.classList.contains("is-revealed")) {
          const r = el.getBoundingClientRect();
          if (r.top < vh * 0.96) el.classList.add("is-revealed");
        }
      }

      // oxnod-style scroll-linked zoom-in expansion for Section 2 & Section 3 cards
      for (const el of scrollZoomEls) {
        const innerImg = el.querySelector("[data-scroll-zoom-img]") as HTMLElement | null;
        if (prefersReducedMotion()) {
          settleScrollZoom(el);
          continue;
        }
        const rect = el.getBoundingClientRect();
        const kind = el.dataset.scrollZoom || "way";
        const phase = Number(el.dataset.scrollPhase || 0);
        let rawP = 1;
        if (rect.top >= vh * 0.34) {
          rawP = Math.min(1, Math.max(0, (vh * 0.92 - rect.top) / (vh * 0.58) - phase));
        }
        const p = 1 - Math.pow(1 - rawP, 3);
        const minScale = isMobileView ? 0.92 : kind === "chapel" ? 0.84 : 0.88;
        const maxShift = isMobileView ? 20 : kind === "chapel" ? 36 : 32;
        const scale = minScale + p * (1 - minScale);
        const shiftY = (1 - p) * maxShift;
        const radius = 26 - p * 12;
        const opacity = 0.72 + p * 0.28;
        el.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
        el.style.borderRadius = `${radius.toFixed(1)}px`;
        el.style.opacity = opacity.toFixed(3);
        if (innerImg) {
          const imgScale = 1 + (1 - p) * (isMobileView ? 0.06 : 0.14);
          innerImg.style.transform = `scale(${imgScale.toFixed(4)})`;
        }
      }

      const weissMedia = root.querySelector("[data-weiss-media]") as HTMLElement | null;
      if (weissMedia) {
        if (prefersReducedMotion()) {
          weissMedia.style.transform = "";
        } else {
          const rect = weissMedia.getBoundingClientRect();
          const progress = Math.min(1, Math.max(0, (vh * 0.72 - rect.top) / (vh * 0.55)));
          const minScale = window.innerWidth <= 920 ? 0.94 : 0.86;
          const scale = minScale + progress * (1 - minScale);
          weissMedia.style.transform = `scale(${scale.toFixed(4)})`;
        }
      }

      const stage = root.querySelector("[data-hero-stage]") as HTMLElement | null;
      if (!stage) return;
      const bg = stage.querySelector("[data-hero-bg]") as HTMLElement | null;
      const fade = stage.querySelector("[data-hero-fade]") as HTMLElement | null;
      const content = stage.querySelector("[data-hero-content]") as HTMLElement | null;
      const cue = stage.querySelector("[data-hero-cue]") as HTMLElement | null;

      if (prefersReducedMotion()) {
        if (bg) bg.style.transform = "";
        if (fade) fade.style.opacity = "0";
        if (content) {
          content.style.opacity = "1";
          content.style.transform = "";
          content.style.filter = "";
        }
        if (cue) cue.style.opacity = "0.8";
        return;
      }

      const rect = stage.getBoundingClientRect();
      const travel = Math.max(240, stage.offsetHeight - window.innerHeight * 0.45);
      const raw = Math.min(1, Math.max(0, -rect.top / travel));

      if (bg) {
        const scale = 1 + raw * 0.08;
        const shiftY = raw * -20;
        bg.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
      }
      if (fade) {
        fade.style.opacity = (raw * 0.75).toFixed(3);
      }
      if (content) {
        const contentOpacity = Math.max(0, 1 - raw * 1.45);
        const liftY = raw * -56;
        const blurPx = raw * 2.4;
        content.style.opacity = contentOpacity.toFixed(3);
        content.style.transform = `translate3d(0, ${liftY.toFixed(1)}px, 0)`;
        content.style.filter = blurPx > 0.15 ? `blur(${blurPx.toFixed(2)}px)` : "none";
      }
      if (cue) {
        const cueOpacity = Math.max(0, 1 - raw * 4.5);
        cue.style.opacity = cueOpacity.toFixed(3);
        cue.style.transform = `translate3d(0, ${(raw * 18).toFixed(1)}px, 0)`;
      }
    };

    const onScroll = () => {
      if (!rafId) rafId = window.requestAnimationFrame(updateHeroScrollFade);
    };

    updateHeroScrollFade();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      pixelCleanups.forEach((fn) => fn());
      document.body.classList.remove("yeje-motion-ready");
      observer?.disconnect();
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [html]);

  // Event delegation for rendered HTML (copy address, lightbox, anchor jump, news modal, admin)
  useEffect(() => {
    const root = mainRef.current;
    if (!root) return;

    const handleClick = async (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const anchor = target.closest('a[href^="#"]') as HTMLAnchorElement | null;
      if (anchor) {
        root.querySelectorAll("[data-reveal]").forEach((el) => el.classList.add("is-revealed"));
        root.querySelectorAll("[data-scroll-zoom]").forEach((el) => {
          const h = el as HTMLElement;
          h.style.transform = "translate3d(0, 0, 0) scale(1)";
          h.style.opacity = "1";
          h.style.borderRadius = "14px";
          const img = h.querySelector("[data-scroll-zoom-img]") as HTMLElement | null;
          if (img) img.style.transform = "scale(1)";
        });
      }

      const zoomTarget = target.closest("[data-lightbox-src]") as HTMLElement | null;
      if (zoomTarget) {
        const src = zoomTarget.getAttribute("data-lightbox-src");
        const alt = zoomTarget.getAttribute("data-lightbox-alt") || "확대 보기";
        if (src) {
          setLightbox({ src, alt });
          return;
        }
      }

      const copyBtn = target.closest("[data-copy-address]") as HTMLElement | null;
      if (copyBtn) {
        const address = copyBtn.getAttribute("data-copy-address") || "";
        try {
          await navigator.clipboard.writeText(address);
          setToast(`주소가 복사되었습니다: ${address}`);
          const labelSpan = copyBtn.querySelector("span");
          if (labelSpan) {
            const orig = labelSpan.textContent;
            labelSpan.textContent = "복사됨 ✓";
            setTimeout(() => {
              if (labelSpan.textContent === "복사됨 ✓") {
                labelSpan.textContent = orig || "주소 복사";
              }
            }, 2000);
          }
        } catch {
          setToast("주소를 직접 길게 눌러 복사해 주세요.");
        }
        return;
      }

      const newsBtn = target.closest("[data-open-news]") as HTMLElement | null;
      if (newsBtn) {
        const id = newsBtn.getAttribute("data-open-news");
        if (id) setActiveNewsId(id);
        return;
      }

      const adminBtn = target.closest("[data-open-admin]");
      if (adminBtn) {
        if (!profile) router.push("/login");
        else if (canManageSite(profile.role)) router.push("/admin");
        else router.push(defaultLandingPath(profile.role));
      }
    };

    root.addEventListener("click", handleClick);
    return () => root.removeEventListener("click", handleClick);
  }, [profile, router]);

  // ESC closes lightbox or news modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setLightbox(null);
        setActiveNewsId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.refresh();
  }

  return (
    <>
      <a className="yeje-skip" href="#yeje-main">
        본문으로 바로가기
      </a>

      <YejeSiteHtml html={html} mainRef={mainRef} />

      {showBackToTop && (
        <button
          type="button"
          className="yeje-back-to-top"
          aria-label="맨 위로 이동"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          ↑ 위로
        </button>
      )}

      {profile && (
        <aside className="yeje-staff-dock" aria-label="사역자 빠른 이동">
          <span className="dock-badge">{formatUserLabel(profile)}</span>
          <Link href="/prayer">대표기도/헌금위원</Link>
          {canAccessWorshipStudio(profile.role) && <Link href="/bulletin">PPT/주보</Link>}
          <Link href="/downloads">유틸리티</Link>
          {canManageSite(profile.role) && <Link href="/admin">사이트 관리</Link>}
          <button type="button" onClick={handleLogout}>
            로그아웃
          </button>
        </aside>
      )}

      {lightbox && (
        <div
          className="yeje-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.alt}
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            className="yeje-lightbox-close"
            aria-label="확대 보기 닫기"
            onClick={() => setLightbox(null)}
          >
            ×
          </button>
          <div
            className="yeje-lightbox-inner"
            onClick={(e) => e.stopPropagation()}
          >
            <img src={lightbox.src} alt={lightbox.alt} />
            <div className="yeje-lightbox-caption">{lightbox.alt}</div>
          </div>
        </div>
      )}

      {activeNews && (
        <div
          id="yeje-news-modal"
          className="yeje-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="yeje-modal-title"
        >
          <div
            className="yeje-modal-backdrop"
            onClick={() => setActiveNewsId(null)}
          />
          <article className="yeje-modal-card">
            <header className="yeje-modal-head">
              <div className="yeje-modal-meta">
                <span className="yeje-modal-pill">{activeNews.category}</span>
                <time>{activeNews.date}</time>
              </div>
              <button
                type="button"
                className="yeje-modal-close"
                aria-label="닫기"
                onClick={() => setActiveNewsId(null)}
              >
                ×
              </button>
            </header>
            <h2 id="yeje-modal-title" className="yeje-modal-title">
              {activeNews.title}
            </h2>
            <p className="yeje-modal-summary">{activeNews.summary}</p>
            <div className="yeje-modal-body" style={{ whiteSpace: "pre-line" }}>
              {activeNews.body}
            </div>
            <footer className="yeje-modal-foot">
              <button
                type="button"
                className="yeje-modal-ok"
                onClick={() => setActiveNewsId(null)}
              >
                닫기
              </button>
            </footer>
          </article>
        </div>
      )}

      {toast && (
        <div id="yeje-toast" className="yeje-toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </>
  );
}
