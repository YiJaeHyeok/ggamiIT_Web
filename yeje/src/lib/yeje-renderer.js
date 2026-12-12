/* Extracted from legacy YEJE 3-theme renderer (C / W / R) for 100% visual parity */
import core from './yeje-core.js';

  const ICONS = {
    mapPin:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    nav:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>',
    copy:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>'
  };

  function resolveInitialTheme(data) {
    const savedActive = core.normalizeThemeId(data && data.activeTheme);
    if (authAdapter.isAuthenticated()) {
      const params = new URLSearchParams(window.location.search);
      const qTheme = params.get('theme');
      if (qTheme) return core.normalizeThemeId(qTheme);
    }
    return savedActive;
  }

  function resolveInitialView() {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') === 'admin' ? 'admin' : 'site';
  }

  function syncUrl() {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('theme');
      if (state.view === 'admin') url.searchParams.set('tab', 'admin');
      else url.searchParams.delete('tab');
      window.history.replaceState(null, '', url.toString());
    } catch {
      // ignore history errors
    }
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 2800);
  }

  async function copyAddress(address) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(address);
      } else {
        const ta = document.createElement('textarea');
        ta.value = address;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      showToast('주소가 복사되었습니다: ' + address);
    } catch {
      showToast('주소를 직접 길게 눌러 복사해 주세요.');
    }
  }

  function renderMapActions(data, classes) {
    const links = core.buildMapLinks(data.wayfinding);
    return `
      <div class="map-actions">
        <a class="map-btn ${classes.google}" href="${core.escapeHtml(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">
          ${ICONS.mapPin}<span>Google Maps 길안내</span>
        </a>
        <a class="map-btn ${classes.waze}" href="${core.escapeHtml(links.wazeUrl)}" target="_blank" rel="noopener noreferrer">
          ${ICONS.nav}<span>Waze 길안내</span>
        </a>
        <button type="button" class="map-btn ${classes.copy}" data-copy-address="${core.escapeHtml(links.address)}">
          ${ICONS.copy}<span>주소 복사</span>
        </button>
      </div>
    `;
  }

  function primaryServiceSummary(data) {
    const first = data.services[0];
    return first ? `${first.name} · ${first.time}` : '주일 예배 오전 11:00';
  }

  function renderHeroMedia(photos, className, extraAttrs = '') {
    const e = core.escapeHtml;
    const desktopSrc = photos.heroDesktop && photos.heroDesktop.src ? photos.heroDesktop.src : '';
    const imgTag = `<img class="${className}" ${extraAttrs} src="${e(photos.hero.src)}" alt="${e(photos.hero.alt)}">`;
    if (!desktopSrc) return imgTag;
    return `<picture><source media="(min-width: 769px)" srcset="${e(desktopSrc)}">${imgTag}</picture>`;
  }

  function renderContactLinks(contact) {
    const e = core.escapeHtml;
    const parts = [];
    if (contact.phone) {
      const telHref = 'tel:' + contact.phone.replace(/[^+\d]/g, '');
      parts.push(`<a class="yeje-contact-link" href="${e(telHref)}">${e(contact.phone)}</a>`);
    }
    if (contact.email) {
      parts.push(`<a class="yeje-contact-link" href="mailto:${e(contact.email)}">${e(contact.email)}</a>`);
    }
    return parts.join(' · ');
  }

  function renderSnsButtons(contact) {
    const e = core.escapeHtml;
    const btns = [];
    if (contact.whatsappUrl) {
      btns.push(`<a class="yeje-sns-btn" href="${e(contact.whatsappUrl)}" target="_blank" rel="noopener noreferrer">WhatsApp 문의 ↗</a>`);
    }
    if (contact.kakaoUrl) {
      btns.push(`<a class="yeje-sns-btn" href="${e(contact.kakaoUrl)}" target="_blank" rel="noopener noreferrer">카카오톡 오픈채팅 ↗</a>`);
    }
    return btns.length ? `<div class="yeje-sns-actions">${btns.join('')}</div>` : '';
  }

  function renderFooterInfoRows(data, labelStyle = '') {
    const e = core.escapeHtml;
    const styleAttr = labelStyle ? ` style="${labelStyle}"` : '';
    const telHref = data.contact.phone ? 'tel:' + data.contact.phone.replace(/[^+\d]/g, '') : '';
    return `
      <p class="yeje-footer-row"><strong${styleAttr}>주소</strong><span>${e(data.wayfinding.address)}</span></p>
      <p class="yeje-footer-row"><strong${styleAttr}>위치</strong><span>구 KIMBERLEY CURTAIN 자리 (7-Eleven 왼쪽 1층 · C-1-1)</span></p>
      ${data.contact.phone ? `<p class="yeje-footer-row"><strong${styleAttr}>전화</strong><span><a class="yeje-contact-link" href="${e(telHref)}">${e(data.contact.phone)}</a></span></p>` : ''}
      ${data.contact.email ? `<p class="yeje-footer-row"><strong${styleAttr}>이메일</strong><span><a class="yeje-contact-link" href="mailto:${e(data.contact.email)}">${e(data.contact.email)}</a></span></p>` : ''}
      ${renderSnsButtons(data.contact)}
      ${data.contact.messengerNote ? `<p>${e(data.contact.messengerNote)}</p>` : ''}
      <button type="button" class="yeje-footer-admin-link" data-open-admin>Login</button>
    `;
  }

  function renderExteriorMedia(photo) {
    const e = core.escapeHtml;
    const isDefaultExterior =
      photo.src === '/assets/m-avenue-exterior.jpg' || photo.src === 'assets/m-avenue-exterior.jpg';
    if (!isDefaultExterior) {
      return `<div class="yeje-zoomable" data-lightbox-src="${e(photo.src)}" data-lightbox-alt="${e(photo.alt)}" title="클릭하여 크게 보기"><img src="${e(photo.src)}" alt="${e(photo.alt)}"></div>`;
    }
    return `
      <div class="ext-annotated-wrap yeje-zoomable" data-lightbox-src="${e(photo.src)}" data-lightbox-alt="${e(photo.alt)}" title="클릭하여 크게 보기">
        <img src="${e(photo.src)}" alt="${e(photo.alt)}">
        <div class="ext-highlight-box" aria-hidden="true">
          <span class="ext-highlight-tag">★ 여기가 YEJE 교회 (1F · C-1-1)</span>
        </div>
        <div class="ext-entrance-pin" aria-hidden="true">↑ 7-Eleven 왼쪽 1층 입구</div>
      </div>
    `;
  }


  /* ==================== 시안 C : 큰 사진 중심 다이나믹 현대형 (VOUS / Mosaic 결) ==================== */
  function renderThemeC(data) {
    const e = core.escapeHtml;
    const photos = data.photos;
    const links = core.buildMapLinks(data.wayfinding);
    const sec = data.sections || { showWorshipSpace: false, showNews: false };
    return `
      <section id="top" class="tc-hero-stage" data-hero-stage>
        <div class="tc-hero-sticky">
          ${renderHeroMedia(photos, 'tc-hero-bg', 'data-hero-bg')}
          <div class="tc-hero-scrim" aria-hidden="true"></div>
          <div class="tc-hero-fade" data-hero-fade aria-hidden="true"></div>

          <header class="tc-header">
            <div class="tc-wrap tc-header-inner">
              <a class="tc-brand" href="#top">
                <img class="tc-brand-logo" src="/assets/yeje-logo.png" alt="">
                <span>${e(data.churchName)}</span>
              </a>
              <nav class="tc-nav" aria-label="주요 메뉴">
                <a href="#wayfinding">찾아오시는 길</a>
                <a href="#map-guide">오시는 길 약도</a>
                ${sec.showWorshipSpace ? '<a href="#worship">예배 · 공동체</a>' : ''}
                ${sec.showNews ? '<a href="#news">교회 소식</a>' : ''}
                <a href="#contact">연락처</a>
                <button type="button" class="yeje-nav-admin" data-open-admin>LOGIN</button>
              </nav>
              <div class="tc-mobile-actions">
                <a class="tc-mobile-quick" href="#wayfinding">오시는 길 ↓</a>
                <button type="button" class="tc-mobile-quick tc-mobile-login" data-open-admin>LOGIN</button>
              </div>
            </div>
          </header>

          <div class="tc-hero-content" data-hero-content>
            <div class="tc-wrap tc-hero-grid">
              <div>
                <span class="tc-eyebrow">Kuala Lumpur · M-AVENUE 1F C-1-1</span>
                <h1>${e(data.welcomeTitle)}</h1>
                <p class="tc-hero-lead">${e(data.tagline)} · ${e(data.churchSubtitle)}</p>
                <div class="map-actions tc-hero-actions">
                  <a class="map-btn tc-btn-amber" href="#wayfinding">1층 찾아오는 길 보기</a>
                  <a class="map-btn tc-btn-light-outline tc-hero-map-btn" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.mapPin}<span>Google Maps 바로 열기</span></a>
                </div>
              </div>
              <aside class="tc-hero-card tc-hero-card-desktop">
                <strong>이번 주일 예배</strong>
                <h2>${e(primaryServiceSummary(data))}</h2>
                <p>구 KIMBERLEY CURTAIN 자리 · 7-Eleven 왼쪽 1층 (C-1-1)</p>
                <a class="map-btn tc-btn-light-outline" href="#wayfinding">건물 외관 &amp; 약도 확인 ↓</a>
              </aside>
            </div>
          </div>

          <div class="tc-scroll-cue" data-hero-cue aria-hidden="true">
            <span>SCROLL</span>
            <span class="tc-scroll-line"></span>
          </div>
        </div>
      </section>

      <!-- 모바일에서는 히어로 사진을 가리지 않도록 예배 시간 카드를 히어로 아래로 내려 배치 -->
      <section class="tc-mobile-sunday-band" aria-label="이번 주일 예배 안내">
        <div class="tc-wrap">
          <div class="tc-mobile-sunday-card" data-reveal>
            <strong>이번 주일 예배</strong>
            <h2>${e(primaryServiceSummary(data))}</h2>
            <p class="tc-mobile-sunday-loc">구 KIMBERLEY CURTAIN 자리 · 7-Eleven 왼쪽 1층 (C-1-1)</p>
            <p class="tc-mobile-sunday-tag">${e(data.tagline)}</p>
            <div class="tc-split-links">
              <a class="tc-split-link tc-split-link-primary" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">Google Maps 길안내 ↗</a>
              <a class="tc-split-link" href="#wayfinding">외관 &amp; 약도 보기 ↓</a>
            </div>
          </div>
        </div>
      </section>

      <section id="wayfinding" class="tc-split-band" aria-labelledby="tc-way-title">
        <div class="tc-wrap tc-arch-split">
          <aside class="tc-arch-sticky" data-reveal>
            <img class="tc-arch-logo" src="/assets/yeje-logo.png" alt="YEJE Community Church 공식 로고">
            <span class="tc-arch-kicker">Wayfinding · 1F C-1-1</span>
            <h2 id="tc-way-title">7-Eleven 왼쪽 입구,<br>1층 C-1-1에서 기다립니다.</h2>
            <p class="tc-arch-lead">M-AVENUE의 <strong>RESTORAN ALI FOOD CORNER</strong> 바로 위 1층, 기존 <strong>KIMBERLEY CURTAIN</strong> 간판이 있던 공간이 현재 ${e(data.churchName)}입니다.</p>

            <div class="tc-arch-lines">
              <div>
                <small>Address</small>
                <span>${e(data.wayfinding.address)}</span>
              </div>
              <div>
                <small>Sunday Worship</small>
                <span>${e(primaryServiceSummary(data))} · 1F C-1-1</span>
              </div>
              <div>
                <small>Entrance</small>
                <span>7-Eleven 바로 왼쪽 입구 (계단 · 엘리베이터)</span>
              </div>
              ${
                data.contact.phone || data.contact.email
                  ? `<div>
                <small>Contact</small>
                <span>${renderContactLinks(data.contact)}</span>
              </div>`
                  : ''
              }
            </div>

            <div class="tc-split-links">
              <a class="tc-split-link tc-split-link-primary" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">Google Maps 길안내 ↗</a>
              <a class="tc-split-link" href="${e(links.wazeUrl)}" target="_blank" rel="noopener noreferrer">Waze 길안내 ↗</a>
              <button type="button" class="tc-split-link" data-copy-address="${e(links.address)}"><span>주소 복사</span></button>
            </div>
            ${renderSnsButtons(data.contact)}
            ${data.wayfinding.memo ? `<p class="tc-arch-memo">${e(data.wayfinding.memo)}</p>` : ''}
          </aside>

          <div class="tc-arch-visuals">
            <figure class="tc-arch-figure" data-reveal>
              ${renderExteriorMedia(photos.wayfindingExterior)}
              <figcaption>
                <strong>01 · M-AVENUE 건물 외관</strong>
                <span>${e(photos.wayfindingExterior.caption)}</span>
              </figcaption>
            </figure>

            <figure id="map-guide" class="tc-arch-figure" data-reveal data-reveal-delay="1">
              <div class="yeje-zoomable" data-lightbox-src="${e(photos.wayfindingMap.src)}" data-lightbox-alt="${e(photos.wayfindingMap.alt)}" title="클릭하여 약도 크게 보기">
                <img class="tc-arch-map" src="${e(photos.wayfindingMap.src)}" alt="${e(photos.wayfindingMap.alt)}">
              </div>
              <figcaption>
                <strong>02 · 주변 약도 (United Point · 운전면허 시험장 인근 · 탭하여 확대)</strong>
                <span>${e(photos.wayfindingMap.caption)}</span>
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      ${
        sec.showWorshipSpace
          ? `<section id="worship" class="tc-section" aria-labelledby="tc-worship-title">
        <div class="tc-wrap tc-split-visual">
          <div class="tc-visual-mosaic" data-reveal>
            <img src="${e(photos.communityPrimary.src)}" alt="${e(photos.communityPrimary.alt)}">
            <img src="${e(photos.communitySecondary.src)}" alt="${e(photos.communitySecondary.alt)}">
          </div>
          <div data-reveal data-reveal-delay="1">
            <span class="tc-eyebrow" style="color:#8f5c30;">Worship &amp; Gathering</span>
            <h2 id="tc-worship-title" style="margin:0 0 12px;font-size:clamp(26px,3.2vw,38px);line-height:1.25;">${e(data.churchName)} 예배와 공간</h2>
            <p style="margin:0;color:#554e47;font-size:15px;">${e(data.welcomeBody)}</p>
            <div class="tc-service-stack">
              ${data.services
                .map(
                  (svc) => `
                <article class="tc-service-item">
                  <strong>${e(svc.name)}</strong>
                  <span>${e(svc.time)} · ${e(svc.place)}</span>
                  ${svc.note ? `<small>${e(svc.note)}</small>` : ''}
                </article>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </section>`
          : ''
      }

      ${
        sec.showNews
          ? `<section id="news" class="tc-section" style="${sec.showWorshipSpace ? 'padding-top:0;' : ''}" aria-labelledby="tc-news-title">
        <div class="tc-wrap">
          <div data-reveal>
            <span class="tc-eyebrow" style="color:#8f5c30;">Updates</span>
            <h2 id="tc-news-title" style="margin:0;font-size:clamp(26px,3.2vw,38px);">최근 교회 소식</h2>
          </div>
          <div class="tc-news-grid">
            ${data.news
              .map(
                (item, idx) => `
              <button type="button" class="tc-news-card" data-open-news="${e(item.id)}" data-reveal data-reveal-delay="${(idx % 3) + 1}">
                <time>${e(item.date)} · ${e(item.category)}</time>
                <h3>${e(item.title)}</h3>
                <p>${e(item.summary)}</p>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </section>`
          : ''
      }

      <footer id="contact" class="tc-footer tc-footer-light">
        <div class="tc-wrap tc-footer-grid" data-reveal>
          <div class="tc-footer-brand-col">
            <img class="tc-footer-logo" src="/assets/yeje-logo.png" alt="YEJE Community Church 로고">
            <div>
              <h2>${e(data.churchName)}</h2>
              <p>${e(data.contact.pastorNote)}</p>
            </div>
          </div>
          <div class="tc-footer-info-col">
            ${renderFooterInfoRows(data)}
          </div>
        </div>
      </footer>
    `;
  }

  /* ==================== 시안 W : 에디토리얼 모노크롬 (Weiss & Lameraner 결) ==================== */
  function renderThemeW(data) {
    const e = core.escapeHtml;
    const photos = data.photos;
    const links = core.buildMapLinks(data.wayfinding);
    const sec = data.sections || { showWorshipSpace: false, showNews: false };
    const firstSvc = data.services[0];
    return `
      <header class="tw-header">
        <div class="tw-wrap tw-header-inner">
          <a class="tw-brand" href="#top">
            <img class="tw-brand-logo" src="/assets/yeje-logo.png" alt="">
            <strong>${e(data.churchName)}</strong>
            <span>M-AVENUE · 1F C-1-1</span>
          </a>
          <nav class="tw-nav" aria-label="주요 메뉴">
            <a href="#wayfinding">찾아오시는 길</a>
            <a href="#map-guide">약도</a>
            ${sec.showWorshipSpace ? '<a href="#worship">예배와 공간</a>' : ''}
            ${sec.showNews ? '<a href="#news">소식</a>' : ''}
            <a href="#contact">연락처</a>
            <button type="button" class="yeje-nav-admin" data-open-admin>LOGIN</button>
          </nav>
          <div class="tc-mobile-actions">
            <a class="tc-mobile-quick tw-mobile-quick" href="#wayfinding">오시는 길 ↓</a>
            <button type="button" class="tc-mobile-quick tw-mobile-quick tc-mobile-login" data-open-admin>LOGIN</button>
          </div>
        </div>
      </header>

      <section id="top" class="tw-hero">
        <div class="tw-wrap tw-hero-top">
          <div>
            <span class="tw-kicker">Kuala Lumpur · Segambut Bahagia · 1F C-1-1</span>
            <h1>${e(data.welcomeTitle)}</h1>
          </div>
          <div class="tw-hero-aside">
            <p>${e(data.tagline)} — ${e(data.churchSubtitle)}</p>
            <span class="tw-scroll-note">Scroll down ↓</span>
          </div>
        </div>

        <div class="tw-expand-stage">
          <div class="tw-expand-media" data-weiss-media>
            <img src="${e(photos.hero.src)}" alt="${e(photos.hero.alt)}">
          </div>
          <div class="tw-expand-caption">
            <span>${e(primaryServiceSummary(data))}</span>
            <span>구 KIMBERLEY CURTAIN 자리 · 7-Eleven 왼쪽 1층 (C-1-1)</span>
          </div>
        </div>
      </section>

      <section class="tw-stats" aria-label="핵심 안내 요약">
        <div class="tw-wrap tw-stats-grid">
          <div class="tw-stat-cell" data-reveal>
            <span class="tw-stat-label">Sunday Worship</span>
            <strong class="tw-stat-value">${e(firstSvc ? firstSvc.time : '매주 주일 오전 11:00')}</strong>
            <p class="tw-stat-sub">${e(firstSvc ? firstSvc.name : '주일 예배')} · 처음 오셔도 편하게 자리하실 수 있습니다.</p>
          </div>
          <div class="tw-stat-cell" data-reveal data-reveal-delay="1">
            <span class="tw-stat-label">Location · 1F</span>
            <strong class="tw-stat-value">1F · C-1-1</strong>
            <p class="tw-stat-sub">사진 속 구 KIMBERLEY CURTAIN 자리가 현재 ${e(data.churchName)}입니다.</p>
          </div>
          <div class="tw-stat-cell" data-reveal data-reveal-delay="2">
            <span class="tw-stat-label">Entrance</span>
            <strong class="tw-stat-value">7-Eleven ←</strong>
            <p class="tw-stat-sub">7-Eleven 바로 왼쪽 입구(계단·엘리베이터)로 한 층 올라오세요.</p>
          </div>
        </div>
      </section>

      <section id="wayfinding" class="tw-section" aria-labelledby="tw-way-title">
        <div class="tw-wrap tw-sec-grid">
          <span class="tw-sec-index" data-reveal>01 / Wayfinding</span>
          <div>
            <h2 id="tw-way-title" class="tw-sec-heading" data-reveal>사진과 약도로 보는 1층 찾아오는 길</h2>
            <p class="tw-sec-copy" data-reveal>${e(data.wayfinding.floorSummary)}</p>

            <div class="tw-address-bar" data-reveal>
              <div>
                <strong>${e(data.wayfinding.address)}</strong>
                <span>${e(data.wayfinding.floorBadge)}</span>
              </div>
              ${renderMapActions(data, {
                google: 'tw-btn-black',
                waze: 'tw-btn-outline',
                copy: 'tw-btn-outline'
              })}
            </div>

            <div class="tw-way-split" data-reveal>
              <figure class="tw-way-photo">
                ${renderExteriorMedia(photos.wayfindingExterior)}
                <figcaption>${e(photos.wayfindingExterior.caption)}</figcaption>
              </figure>

              <aside class="tw-way-note">
                <h3>KIMBERLEY CURTAIN 자리가 현재 ${e(data.churchName)}입니다</h3>
                <p>M-AVENUE의 <strong>RESTORAN ALI FOOD CORNER</strong> 바로 위 1층을 봐주세요. 기존 <strong>KIMBERLEY CURTAIN</strong> 간판이 있던 1층 <strong>C-1-1</strong> 공간입니다.</p>
                <ul class="tw-way-list">
                  <li><strong>기준</strong> · ALI FOOD CORNER 바로 위 1층</li>
                  <li><strong>입구</strong> · 7-Eleven 바로 왼쪽 통로 (계단 · 엘리베이터)</li>
                  <li><strong>호실</strong> · M-AVENUE 1층(1F) C-1-1</li>
                </ul>
                <a class="map-btn tw-btn-black" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="width:100%;margin-top:18px;">
                  ${ICONS.mapPin}<span>Google Maps 길안내 열기</span>
                </a>
              </aside>
            </div>

            <figure id="map-guide" class="tw-map-plate" data-reveal>
              <div class="tw-map-plate-head">
                <div>
                  <strong>Google Maps 참고 · M-AVENUE 오시는 길 약도</strong>
                  <span>주변 진입 도로와 1층(구 KIMBERLEY CURTAIN 자리) 동선</span>
                </div>
                <a class="map-btn tw-btn-outline" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:36px;padding:6px 14px;font-size:12px;">
                  Google Maps ↗
                </a>
              </div>
              <img src="${e(photos.wayfindingMap.src)}" alt="${e(photos.wayfindingMap.alt)}">
            </figure>
            ${data.wayfinding.memo ? `<p class="tw-memo" data-reveal>${e(data.wayfinding.memo)}</p>` : ''}
          </div>
        </div>
      </section>

      ${
        sec.showWorshipSpace
          ? `<section id="worship" class="tw-section" aria-labelledby="tw-worship-title">
        <div class="tw-wrap tw-sec-grid">
          <span class="tw-sec-index" data-reveal>02 / Worship</span>
          <div>
            <h2 id="tw-worship-title" class="tw-sec-heading" data-reveal>${e(data.churchName)} 예배와 공간</h2>
            <p class="tw-sec-copy" data-reveal>${e(data.welcomeBody)}</p>
            <div class="tw-service-rows" data-reveal>
              ${data.services
                .map(
                  (svc) => `
                <div class="tw-service-row">
                  <strong>${e(svc.name)}</strong>
                  <span>${e(svc.time)}</span>
                  <span style="color:#57534e;font-size:13.5px;">${e(svc.place)}${svc.note ? ` · ${e(svc.note)}` : ''}</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </section>`
          : ''
      }

      ${
        sec.showNews
          ? `<section id="news" class="tw-section" aria-labelledby="tw-news-title">
        <div class="tw-wrap tw-sec-grid">
          <span class="tw-sec-index" data-reveal>03 / Updates</span>
          <div>
            <h2 id="tw-news-title" class="tw-sec-heading" data-reveal>최근 교회 소식</h2>
            <div class="tw-news-rows" data-reveal>
              ${data.news
                .map(
                  (item) => `
                <button type="button" class="tw-news-row" data-open-news="${e(item.id)}">
                  <time style="font-size:12.5px;color:#78716c;">${e(item.date)}</time>
                  <span>
                    <strong style="display:block;font-size:18px;font-weight:500;margin-bottom:4px;">${e(item.title)}</strong>
                    <span style="font-size:13.5px;color:#57534e;">${e(item.summary)}</span>
                  </span>
                  <span aria-hidden="true">→</span>
                </button>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </section>`
          : ''
      }

      <footer id="contact" class="tw-footer">
        <div class="tw-wrap tw-footer-grid" data-reveal>
          <div>
            <span class="tw-kicker" style="color:#a8a29e;">Visit &amp; Contact</span>
            <h2>${e(data.churchName)}.</h2>
            <p>${e(data.contact.pastorNote)}</p>
          </div>
          <div>
            ${renderFooterInfoRows(data, 'color:#ffffff;')}
          </div>
        </div>
      </footer>
    `;
  }

  /* ==================== 시안 R : 건축 헤리티지 프레임 (RJ Smith & Co 결) ==================== */
  function renderThemeR(data) {
    const e = core.escapeHtml;
    const photos = data.photos;
    const links = core.buildMapLinks(data.wayfinding);
    const sec = data.sections || { showWorshipSpace: false, showNews: false };
    return `
      <header class="tr-header">
        <a class="tr-brand-box" href="#top">
          <img class="tr-brand-logo" src="/assets/yeje-logo.png" alt="">
          <span>${e(data.churchName)}</span>
        </a>
        <div class="tr-header-bar">
          <nav class="tr-nav" aria-label="주요 메뉴">
            <a href="#wayfinding">찾아오시는 길</a>
            <a href="#map-guide">오시는 길 약도</a>
            ${sec.showWorshipSpace ? '<a href="#worship">예배와 공간</a>' : ''}
            ${sec.showNews ? '<a href="#news">교회 소식</a>' : ''}
            <a href="#contact">연락처</a>
            <button type="button" class="yeje-nav-admin" data-open-admin>LOGIN</button>
          </nav>
          <div class="tr-header-contact">
            ${data.contact.phone ? `<span>Tel: ${e(data.contact.phone)}</span>` : ''}
            ${data.contact.email ? `<span>${e(data.contact.email)}</span>` : ''}
          </div>
          <div class="tc-mobile-actions">
            <a class="tc-mobile-quick tr-mobile-quick" href="#wayfinding">오시는 길 ↓</a>
            <button type="button" class="tc-mobile-quick tr-mobile-quick tc-mobile-login" data-open-admin>LOGIN</button>
          </div>
        </div>
      </header>

      <section id="top" class="tr-hero-stage" data-hero-stage>
        <div class="tr-hero-sticky">
          <img class="tr-hero-bg" data-hero-bg src="${e(photos.hero.src)}" alt="${e(photos.hero.alt)}">
          <div class="tr-hero-scrim" aria-hidden="true"></div>
          <div class="tr-hero-fade" data-hero-fade aria-hidden="true"></div>

          <div class="tr-frame-box" data-hero-content>
            <span class="tr-frame-kicker">M-AVENUE · 1F C-1-1 · KUALA LUMPUR</span>
            <h1>${e(data.welcomeTitle)}</h1>
            <a class="tr-frame-link" href="#wayfinding">1층 찾아오시는 길 보기 ↓</a>
          </div>

          <span class="tr-scroll-hint" data-hero-cue aria-hidden="true">SCROLL</span>
        </div>
      </section>

      <section class="tr-info-band" aria-label="주일 예배 및 위치 요약">
        <div class="tr-wrap tr-info-grid">
          <div class="tr-info-item" data-reveal>
            <small>Sunday Worship</small>
            <strong>${e(primaryServiceSummary(data))}</strong>
          </div>
          <div class="tr-info-item" data-reveal data-reveal-delay="1">
            <small>Exact Location</small>
            <strong>구 KIMBERLEY CURTAIN 자리 · 1F C-1-1</strong>
          </div>
          <div class="tr-info-item" data-reveal data-reveal-delay="2">
            <small>Entrance Guide</small>
            <strong>7-Eleven 바로 왼쪽 입구 · 한 층 위 1층</strong>
          </div>
        </div>
      </section>

      <section id="wayfinding" class="tr-section" aria-labelledby="tr-way-title">
        <div class="tr-wrap">
          <div class="tr-sec-head" data-reveal>
            <div>
              <span class="tr-sec-kicker">Wayfinding &amp; Architecture</span>
              <h2 id="tr-way-title">사진과 약도로 보는 1층 찾아오는 길</h2>
            </div>
            ${renderMapActions(data, {
              google: 'tr-btn-navy',
              waze: 'tr-btn-bronze',
              copy: 'tr-btn-line'
            })}
          </div>

          <div class="tr-banner" data-reveal>
            <strong>${e(data.wayfinding.floorBadge)}</strong>
            <span>${e(data.wayfinding.address)}</span>
          </div>

          <div class="tr-plate-grid" data-reveal>
            <figure class="tr-photo-plate">
              ${renderExteriorMedia(photos.wayfindingExterior)}
              <figcaption>${e(photos.wayfindingExterior.caption)}</figcaption>
            </figure>

            <aside class="tr-navy-panel">
              <div>
                <span class="tr-sec-kicker" style="color:#c29563;">Our Location · 1F C-1-1</span>
                <h3>사진 속 KIMBERLEY CURTAIN 자리가 현재 ${e(data.churchName)}입니다</h3>
                <p>M-AVENUE에 도착하시면 <strong>RESTORAN ALI FOOD CORNER</strong> 바로 위 1층을 봐주세요. 기존 <strong>KIMBERLEY CURTAIN</strong> 간판이 있던 1층 <strong>C-1-1</strong> 공간에 교회가 자리하고 있습니다.</p>
                <ul class="tr-navy-list">
                  <li><strong>기준 건물</strong> : ALI FOOD CORNER 바로 위 1층</li>
                  <li><strong>올라오는 문</strong> : 7-Eleven 바로 왼쪽 입구 (계단 · 엘리베이터)</li>
                  <li><strong>호실 안내</strong> : M-AVENUE 1층 C-1-1</li>
                </ul>
              </div>
              <a class="map-btn tr-btn-bronze" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="width:100%;">
                ${ICONS.mapPin}<span>Google Maps 바로 길안내</span>
              </a>
            </aside>
          </div>

          <div id="map-guide" class="tr-map-plate" data-reveal>
            <div class="tr-map-plate-head">
              <div>
                <strong>Google Maps 참고 · M-AVENUE 오시는 길 약도</strong>
                <span>주변 진입 도로와 건물 1층(구 KIMBERLEY CURTAIN 자리) 안내</span>
              </div>
              <a class="map-btn tr-btn-navy" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer" style="min-height:38px;padding:7px 14px;font-size:12.5px;">
                ${ICONS.mapPin}<span>Google Maps 열기 ↗</span>
              </a>
            </div>
            <img src="${e(photos.wayfindingMap.src)}" alt="${e(photos.wayfindingMap.alt)}">
          </div>
          ${data.wayfinding.memo ? `<p style="margin:22px 0 0;color:#4a5867;font-size:13.5px;" data-reveal>${e(data.wayfinding.memo)}</p>` : ''}
        </div>
      </section>

      ${
        sec.showWorshipSpace
          ? `<section id="worship" class="tr-section" style="background:#ffffff;" aria-labelledby="tr-worship-title">
        <div class="tr-wrap tc-split-visual">
          <div class="tc-visual-mosaic" data-reveal>
            <img src="${e(photos.communityPrimary.src)}" alt="${e(photos.communityPrimary.alt)}">
            <img src="${e(photos.communitySecondary.src)}" alt="${e(photos.communitySecondary.alt)}">
          </div>
          <div data-reveal data-reveal-delay="1">
            <span class="tr-sec-kicker">Worship &amp; Gathering</span>
            <h2 id="tr-worship-title" style="margin:0 0 12px;font-family:var(--font-serif);font-size:clamp(26px,3.2vw,38px);">${e(data.churchName)} 예배와 공간</h2>
            <p style="margin:0;color:#4a5867;font-size:15px;">${e(data.welcomeBody)}</p>
            <div class="tc-service-stack">
              ${data.services
                .map(
                  (svc) => `
                <article class="tc-service-item" style="border-left-color:#0b1b2b;">
                  <strong>${e(svc.name)}</strong>
                  <span style="color:#a67846;">${e(svc.time)} · ${e(svc.place)}</span>
                  ${svc.note ? `<small>${e(svc.note)}</small>` : ''}
                </article>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </section>`
          : ''
      }

      ${
        sec.showNews
          ? `<section id="news" class="tr-section" aria-labelledby="tr-news-title">
        <div class="tr-wrap">
          <div data-reveal>
            <span class="tr-sec-kicker">Updates</span>
            <h2 id="tr-news-title" style="margin:0;font-family:var(--font-serif);font-size:clamp(26px,3.2vw,38px);">최근 교회 소식</h2>
          </div>
          <div class="tc-news-grid">
            ${data.news
              .map(
                (item, idx) => `
              <button type="button" class="tc-news-card" style="border-top-color:#0b1b2b;" data-open-news="${e(item.id)}" data-reveal data-reveal-delay="${(idx % 3) + 1}">
                <time>${e(item.date)} · ${e(item.category)}</time>
                <h3>${e(item.title)}</h3>
                <p>${e(item.summary)}</p>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </section>`
          : ''
      }

      <footer id="contact" class="tr-footer">
        <div class="tr-wrap tr-footer-grid" data-reveal>
          <div>
            <h2>${e(data.churchName)}</h2>
            <p>${e(data.contact.pastorNote)}</p>
          </div>
          <div>
            ${renderFooterInfoRows(data, 'color:#c29563;')}
          </div>
        </div>
      </footer>
    `;
  }


  /* ==================== 시안 02 : 시네마틱 다크 아틀리에 (Atmos Gallery 결) ==================== */
  function renderThemeD2(data) {
    const e = core.escapeHtml;
    const photos = data.photos;
    const links = core.buildMapLinks(data.wayfinding);
    const sec = data.sections || { showWorshipSpace: false, showNews: false };
    const routes = Array.isArray(data.wayfinding.routesFrom) ? data.wayfinding.routesFrom : [];

    return `
      <section id="top" class="td2-hero-stage" data-hero-stage>
        <div class="td2-hero-sticky">
          ${renderHeroMedia(photos, 'td2-hero-bg', 'data-hero-bg')}
          <div class="td2-hero-scrim" aria-hidden="true"></div>
          <div class="td2-hero-fade" data-hero-fade aria-hidden="true"></div>

          <header class="td2-header">
            <div class="td2-wrap td2-header-inner">
              <a class="td2-brand" href="#top">
                <img class="td2-brand-logo" src="/assets/yeje-logo.png" alt="">
                <span class="td2-brand-word">YEJE CHURCH</span>
              </a>
              <nav class="td2-nav" aria-label="주요 메뉴">
                <a href="#wayfinding">오시는 길</a>
                <a href="#map-guide">주변 약도</a>
                ${sec.showWorshipSpace ? '<a href="#worship">예배 · 공동체</a>' : ''}
                ${sec.showNews ? '<a href="#news">교회 소식</a>' : ''}
                <a href="#contact">연락처</a>
                <a class="td2-nav-pill" href="#wayfinding">첫 방문 안내</a>
                <button type="button" class="yeje-nav-admin" data-open-admin>LOGIN</button>
              </nav>
              <div class="td2-mobile-actions">
                <a class="td2-mobile-btn" href="#wayfinding">오시는 길 ↓</a>
                <button type="button" class="td2-mobile-btn td2-mobile-login" data-open-admin>LOGIN</button>
              </div>
            </div>
          </header>

          <div class="td2-hero-body" data-hero-content>
            <div class="td2-wrap td2-hero-grid">
              <div class="td2-hero-left">
                <span class="td2-kicker">01 / KUALA LUMPUR · M-AVENUE 1F</span>
                <h1>${e(data.welcomeTitle).replace(/\n/g, '<br>')}</h1>
                <p class="td2-lead">${e(data.welcomeBody)}</p>
                <div class="td2-hero-actions">
                  <a class="td2-btn td2-btn-cream" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">
                    ${ICONS.mapPin}<span>구글 지도 · 길안내 ↗</span>
                  </a>
                  <button type="button" class="td2-btn td2-btn-glass" data-copy-address="${e(links.address)}">
                    ${ICONS.copy}<span>주소 복사</span>
                  </button>
                </div>
              </div>

              <aside class="td2-glass-card" aria-label="예배 시간 안내">
                <div class="td2-glass-kicker">WORSHIP SCHEDULE</div>
                <div class="td2-schedule-list">
                  ${data.services
                    .map(
                      (svc) => `
                    <div class="td2-schedule-row">
                      <strong>${e(svc.name)}</strong>
                      <span>${e(svc.time)}</span>
                    </div>
                  `
                    )
                    .join('')}
                </div>
                <div class="td2-glass-foot">
                  <span>${e(data.wayfinding.floorBadge)}</span>
                  <a href="#wayfinding">외관 · 약도 자세히 보기 ↓</a>
                </div>
              </aside>
            </div>
          </div>

          <div class="td2-hero-foot" data-hero-cue>
            <div class="td2-wrap td2-hero-foot-inner">
              <span>${e(data.wayfinding.address)}</span>
              <span class="td2-scroll-tag">SCROLL TO EXPLORE ↓</span>
            </div>
          </div>
        </div>
      </section>

      <section id="wayfinding" class="td2-section td2-wayfinding" aria-labelledby="td2-way-title">
        <div class="td2-wrap td2-split">
          <aside class="td2-sticky-col" data-reveal>
            <span class="td2-sec-kicker">02 / WAYFINDING · 1F C-1-1</span>
            <h2 id="td2-way-title">7-Eleven 왼쪽 입구,<br>1층 C-1-1에서 기다립니다.</h2>
            <p class="td2-sec-lead">${e(data.wayfinding.floorSummary)}</p>

            <div class="td2-meta-table">
              <div>
                <small>ADDRESS</small>
                <span>${e(data.wayfinding.address)}</span>
              </div>
              <div>
                <small>SUNDAY WORSHIP</small>
                <span>${e(primaryServiceSummary(data))} · 1F C-1-1</span>
              </div>
              <div>
                <small>ENTRANCE</small>
                <span>7-Eleven 바로 왼쪽 입구 (계단 · 엘리베이터 1층)</span>
              </div>
              ${
                data.contact.phone || data.contact.email
                  ? `<div>
                <small>CONTACT</small>
                <span>${renderContactLinks(data.contact)}</span>
              </div>`
                  : ''
              }
            </div>

            <div class="td2-action-row">
              <a class="td2-btn td2-btn-cream" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
              <a class="td2-btn td2-btn-glass" href="${e(links.wazeUrl)}" target="_blank" rel="noopener noreferrer">Waze ↗</a>
              <button type="button" class="td2-btn td2-btn-glass" data-copy-address="${e(links.address)}"><span>주소 복사</span></button>
            </div>
            ${renderSnsButtons(data.contact)}
            ${data.wayfinding.memo ? `<p class="td2-memo">${e(data.wayfinding.memo)}</p>` : ''}
          </aside>

          <div class="td2-visual-col">
            <figure class="td2-figure" data-reveal>
              ${renderExteriorMedia(photos.wayfindingExterior)}
              <figcaption>
                <strong>01 · M-AVENUE 건물 외관 (탭하여 확대)</strong>
                <span>${e(photos.wayfindingExterior.caption)}</span>
              </figcaption>
            </figure>

            <figure id="map-guide" class="td2-figure" data-reveal data-reveal-delay="1">
              <div class="yeje-zoomable" data-lightbox-src="${e(photos.wayfindingMap.src)}" data-lightbox-alt="${e(photos.wayfindingMap.alt)}" title="클릭하여 약도 크게 보기">
                <img class="td2-map-img" src="${e(photos.wayfindingMap.src)}" alt="${e(photos.wayfindingMap.alt)}">
              </div>
              <figcaption>
                <strong>02 · 주변 약도 (United Point · 운전면허 시험장 인근 · 탭하여 확대)</strong>
                <span>${e(photos.wayfindingMap.caption)}</span>
              </figcaption>
            </figure>

            ${
              routes.length
                ? `<div class="td2-routes-grid" data-reveal data-reveal-delay="2">
              ${routes
                .map(
                  (r) => `
                <article class="td2-route-card">
                  <div class="td2-route-top">
                    <strong>${e(r.area)}</strong>
                    <span>${e(r.duration)}</span>
                  </div>
                  ${r.description ? `<p>${e(r.description)}</p>` : ''}
                  <a href="${e(core.buildDirectionsUrl(r.originQuery, links.address))}" target="_blank" rel="noopener noreferrer">경로 보기 ↗</a>
                </article>
              `
                )
                .join('')}
            </div>`
                : ''
            }
          </div>
        </div>
      </section>

      ${
        sec.showWorshipSpace
          ? `<section id="worship" class="td2-section td2-section-alt" aria-labelledby="td2-worship-title">
        <div class="td2-wrap td2-worship-grid">
          <div class="td2-mosaic" data-reveal>
            <img src="${e(photos.communityPrimary.src)}" alt="${e(photos.communityPrimary.alt)}">
            <img src="${e(photos.communitySecondary.src)}" alt="${e(photos.communitySecondary.alt)}">
          </div>
          <div data-reveal data-reveal-delay="1">
            <span class="td2-sec-kicker">03 / WORSHIP &amp; FELLOWSHIP</span>
            <h2 id="td2-worship-title">${e(data.churchName)} 예배와 공간</h2>
            ${data.welcomeNote ? `<p class="td2-sec-lead">${e(data.welcomeNote)}</p>` : ''}
            <div class="td2-service-cards">
              ${data.services
                .map(
                  (svc) => `
                <article class="td2-service-card">
                  <strong>${e(svc.name)}</strong>
                  <span>${e(svc.time)} · ${e(svc.place)}</span>
                  ${svc.note ? `<small>${e(svc.note)}</small>` : ''}
                </article>
              `
                )
                .join('')}
            </div>
          </div>
        </div>
      </section>`
          : ''
      }

      ${
        sec.showNews
          ? `<section id="news" class="td2-section" aria-labelledby="td2-news-title">
        <div class="td2-wrap">
          <div data-reveal>
            <span class="td2-sec-kicker">04 / UPDATES</span>
            <h2 id="td2-news-title">최근 교회 소식</h2>
          </div>
          <div class="td2-news-grid">
            ${data.news
              .map(
                (item, idx) => `
              <button type="button" class="td2-news-card" data-open-news="${e(item.id)}" data-reveal data-reveal-delay="${(idx % 3) + 1}">
                <time>${e(item.date)} · ${e(item.category)}</time>
                <h3>${e(item.title)}</h3>
                <p>${e(item.summary)}</p>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </section>`
          : ''
      }

      <footer id="contact" class="td2-footer">
        <div class="td2-wrap td2-footer-grid" data-reveal>
          <div>
            <div class="td2-footer-brand">
              <img src="/assets/yeje-logo.png" alt="">
              <h2>${e(data.churchName)}</h2>
            </div>
            <p class="td2-footer-note">${e(data.contact.pastorNote)}</p>
          </div>
          <div>
            ${renderFooterInfoRows(data, 'color:#EBDDC7;')}
          </div>
        </div>
      </footer>
    `;
  }

  /* ==================== 시안 05 : 풀블리드 호라이즌 (White Desert 결) ==================== */
  function renderThemeH5(data) {
    const e = core.escapeHtml;
    const photos = data.photos;
    const links = core.buildMapLinks(data.wayfinding);
    const sec = data.sections || { showWorshipSpace: false, showNews: false };
    const routes = Array.isArray(data.wayfinding.routesFrom) ? data.wayfinding.routesFrom : [];
    const routeSummary = routes.length
      ? routes.slice(0, 3).map((r) => `${r.area} ${r.duration}`).join(' · ')
      : 'Mont Kiara 5분 · Solaris 6분 · Desa ParkCity 10분';

    return `
      <section id="top" class="th5-hero-stage" data-hero-stage>
        <div class="th5-hero-sticky">
          <img class="th5-hero-bg" data-hero-bg src="/assets/login-bg.jpg?v=4" alt="고요한 아침 일출 풍경 — 쿠알라룸푸르 YEJE 교회">
          <div class="th5-hero-scrim" aria-hidden="true"></div>
          <div class="th5-hero-fade" data-hero-fade aria-hidden="true"></div>

          <header class="th5-header">
            <div class="th5-wrap th5-header-inner">
              <a class="th5-brand" href="#top">
                <span>YEJE · KL</span>
              </a>
              <nav class="th5-nav" aria-label="주요 메뉴">
                <a href="#sanctuary">WORSHIP</a>
                <a href="#wayfinding">LOCATION</a>
                <a href="#map-guide">MAP</a>
                ${sec.showNews ? '<a href="#news">NEWS</a>' : ''}
                <a href="#contact">CONTACT</a>
                <button type="button" class="yeje-nav-admin" data-open-admin>LOGIN</button>
              </nav>
              <div class="th5-mobile-actions">
                <a class="th5-mobile-btn" href="#wayfinding">오시는 길 ↓</a>
                <button type="button" class="th5-mobile-btn" data-open-admin>LOGIN</button>
              </div>
            </div>
          </header>

          <div class="th5-hero-center" data-hero-content>
            <div class="th5-wrap th5-hero-center-inner">
              <span class="th5-eyebrow">KUALA LUMPUR · M-AVENUE 1F</span>
              <h1 class="th5-display-title">YEJE CHURCH</h1>
              <div class="th5-center-logo-wrap" data-pixel-logo-slot>
                <img class="th5-center-logo-fallback" src="/assets/yeje-logo.png" alt="YEJE 교회 로고">
              </div>
              <p class="th5-subtitle">${e(data.tagline)}</p>
            </div>
          </div>

          <div class="th5-hero-bottom" data-hero-cue>
            <div class="th5-wrap th5-bottom-rail">
              <div class="th5-rail-left">
                <strong>${e(primaryServiceSummary(data))}</strong>
                <span>M-AVENUE 1층 C-1-1 (7-Eleven 왼쪽 입구)</span>
              </div>
              <div class="th5-rail-actions">
                <a class="th5-pill th5-pill-solid" href="#wayfinding">오시는 길 안내</a>
                <a class="th5-pill th5-pill-outline" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
              </div>
              <div class="th5-rail-right">
                <span>${e(routeSummary)}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 스크롤 후 펼쳐지는 본당 소개 + 예배 시간 (밝은 웜 아이보리 섹션) -->
      <section id="sanctuary" class="th5-section th5-ivory" aria-labelledby="th5-sanctuary-title">
        <div class="th5-wrap th5-sanctuary-grid">
          <div class="th5-sanctuary-copy" data-reveal data-stagger-group>
            <span class="th5-sec-kicker" data-stagger-item style="--stagger-i:0">01 · WELCOME TO YEJE</span>
            <h2 id="th5-sanctuary-title" data-stagger-item style="--stagger-i:1">${e(data.welcomeTitle).replace(/\n/g, '<br>')}</h2>
            <p class="th5-body" data-stagger-item style="--stagger-i:2">${e(data.welcomeBody)}</p>
            ${data.welcomeNote ? `<p class="th5-note" data-stagger-item style="--stagger-i:3">${e(data.welcomeNote)}</p>` : ''}
            <div class="th5-service-list">
              ${data.services
                .map(
                  (svc, idx) => `
                <div class="th5-service-row" data-stagger-item style="--stagger-i:${idx + 4}">
                  <div>
                    <strong>${e(svc.name)}</strong>
                    ${svc.note ? `<small>${e(svc.note)}</small>` : ''}
                  </div>
                  <span class="th5-service-time">${e(svc.time)}</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
          <figure class="th5-chapel-frame" data-reveal data-scroll-zoom="chapel">
            <div class="yeje-zoomable th5-zoom-media" data-lightbox-src="${e(photos.hero.src)}" data-lightbox-alt="${e(photos.hero.alt)}" title="클릭하여 본당 사진 크게 보기">
              <img data-scroll-zoom-img src="${e(photos.hero.src)}" alt="${e(photos.hero.alt)}">
            </div>
            <figcaption>
              <strong>YEJE 교회 본당</strong>
              <span>KL M-AVENUE 1층 C-1-1</span>
            </figcaption>
          </figure>
        </div>
      </section>

      <!-- 찾아오시는 길 & 약도 (밝은 웜 베이지 · 화이트 카드) -->
      <section id="wayfinding" class="th5-section ts3-stone" aria-labelledby="th5-way-title">
        <div class="th5-wrap">
          <div class="th5-way-head" data-reveal data-stagger-group>
            <div data-stagger-item style="--stagger-i:0">
              <span class="th5-sec-kicker">02 · LOCATION &amp; WAYFINDING</span>
              <h2 id="th5-way-title" style="color:#161b20;">7-Eleven 왼쪽 입구, 1층 C-1-1</h2>
              <p class="th5-body" style="max-width:620px;margin:0;">${e(data.wayfinding.floorSummary)}</p>
            </div>
            <div class="th5-way-cta" data-stagger-item style="--stagger-i:1">
              <a class="ts3-btn-dark" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.mapPin}<span>Google Maps ↗</span></a>
              <a class="ts3-btn-line" href="${e(links.wazeUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.nav}<span>Waze ↗</span></a>
              <button type="button" class="ts3-btn-line" data-copy-address="${e(links.address)}">${ICONS.copy}<span>주소 복사</span></button>
            </div>
          </div>

          <div class="th5-way-gallery">
            <figure class="ts3-way-figure" data-reveal data-scroll-zoom="way" data-scroll-phase="0">
              ${renderExteriorMedia(photos.wayfindingExterior)}
              <figcaption>
                <strong>01 · M-AVENUE 건물 외관 (탭하여 확대)</strong>
                <span>${e(photos.wayfindingExterior.caption)}</span>
              </figcaption>
            </figure>

            <figure id="map-guide" class="ts3-way-figure" data-reveal data-scroll-zoom="way" data-scroll-phase="0.08">
              <div class="yeje-zoomable th5-zoom-media" data-lightbox-src="${e(photos.wayfindingMap.src)}" data-lightbox-alt="${e(photos.wayfindingMap.alt)}" title="클릭하여 약도 크게 보기">
                <img class="th5-map-img" data-scroll-zoom-img src="${e(photos.wayfindingMap.src)}" alt="${e(photos.wayfindingMap.alt)}">
              </div>
              <figcaption>
                <strong>02 · 주변 약도 (탭하여 확대)</strong>
                <span>${e(photos.wayfindingMap.caption)}</span>
              </figcaption>
            </figure>
          </div>

          ${
            routes.length
              ? `<div class="th5-routes-grid" data-reveal data-stagger-group>
            ${routes
              .map(
                (r, idx) => `
              <article class="ts3-route-card" data-stagger-item style="--stagger-i:${idx}">
                <div class="ts3-route-top">
                  <strong>${e(r.area)}</strong>
                  <span>${e(r.duration)}</span>
                </div>
                ${r.description ? `<p>${e(r.description)}</p>` : ''}
                <a href="${e(core.buildDirectionsUrl(r.originQuery, links.address))}" target="_blank" rel="noopener noreferrer">구글 길찾기 ↗</a>
              </article>
            `
              )
              .join('')}
          </div>`
              : ''
          }
          ${data.wayfinding.memo ? `<p class="th5-note" style="margin:22px 0 0;" data-reveal>${e(data.wayfinding.memo)}</p>` : ''}
        </div>
      </section>

      ${
        sec.showNews
          ? `<section id="news" class="th5-section th5-ivory" aria-labelledby="th5-news-title">
        <div class="th5-wrap">
          <div data-reveal>
            <span class="th5-sec-kicker">03 · UPDATES</span>
            <h2 id="th5-news-title">최근 교회 소식</h2>
          </div>
          <div class="tc-news-grid">
            ${data.news
              .map(
                (item, idx) => `
              <button type="button" class="tc-news-card" style="border-top-color:#0E1318;" data-open-news="${e(item.id)}" data-reveal data-reveal-delay="${(idx % 3) + 1}">
                <time>${e(item.date)} · ${e(item.category)}</time>
                <h3>${e(item.title)}</h3>
                <p>${e(item.summary)}</p>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </section>`
          : ''
      }

      <footer id="contact" class="th5-footer">
        <div class="th5-wrap th5-footer-grid" data-reveal>
          <div>
            <div class="th5-footer-brand">
              <img src="/assets/yeje-logo.png" alt="">
              <h2>${e(data.churchName)}</h2>
            </div>
            <p class="th5-footer-note">${e(data.contact.pastorNote)}</p>
          </div>
          <div>
            ${renderFooterInfoRows(data, 'color:#7c6244;')}
          </div>
        </div>
      </footer>
    `;
  }


  /* ==================== 3안 (.ts3-*) : 레이어드 쇼케이스 (Spyker Cars 결) ====================
   * 2K 밝은 일출 풍경 풀블리드 배경 위에 실제 교회 본당 사진을 중앙 쇼케이스 윈도우로 레이어링
   */
  function renderThemeS3(data) {
    const e = core.escapeHtml;
    const photos = data.photos;
    const links = core.buildMapLinks(data.wayfinding);
    const sec = data.sections || { showWorshipSpace: false, showNews: false };
    const routes = Array.isArray(data.wayfinding.routesFrom) ? data.wayfinding.routesFrom : [];

    return `
      <section id="top" class="ts3-stage" data-hero-stage>
        <div class="ts3-sticky">
          <!-- Outer Full-Bleed Scenic Sunrise Backdrop -->
          <img class="ts3-outer-bg" data-hero-bg src="/assets/login-bg.jpg?v=4" alt="고요한 아침 일출 배경">
          <div class="ts3-outer-scrim" aria-hidden="true"></div>
          <div class="ts3-hero-fade" data-hero-fade aria-hidden="true"></div>

          <!-- Inner Layered Church Sanctuary Window (Spyker Cars Framing) -->
          <div class="ts3-window" data-hero-content>
            <img class="ts3-inner-photo" src="${e(photos.hero.src)}" alt="${e(photos.hero.alt)}">
            <div class="ts3-inner-scrim" aria-hidden="true"></div>

            <header class="ts3-win-header">
              <nav class="ts3-win-nav" aria-label="주요 메뉴">
                <a href="#welcome">환영인사</a>
                <a href="#wayfinding">오시는 길</a>
                <a href="#map-guide">약도</a>
              </nav>
              <a class="ts3-win-brand" href="#top">
                <img src="/assets/yeje-logo.png" alt="">
                <span>YEJE</span>
              </a>
              <div class="ts3-win-right">
                <a class="ts3-win-link" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">Maps ↗</a>
                <button type="button" class="yeje-nav-admin" data-open-admin>LOGIN</button>
              </div>
            </header>

            <div class="ts3-win-center">
              <span class="ts3-win-kicker">KUALA LUMPUR · M-AVENUE 1F · SUNDAY 11:00 AM</span>
              <h1 class="ts3-win-title">YEJE CHURCH</h1>
              <p class="ts3-win-sub">${e(data.tagline)}</p>
            </div>

            <div class="ts3-win-bottom">
              <div class="ts3-win-actions">
                <a class="ts3-pill ts3-pill-white" href="#wayfinding">오시는 길 안내</a>
                <a class="ts3-pill ts3-pill-ghost" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.mapPin}<span>Google Maps ↗</span></a>
              </div>
              <a class="ts3-scroll-cue" href="#welcome">
                <span>Scroll to explore</span>
                <span class="ts3-mouse-icon" aria-hidden="true"></span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <!-- 환영 인사 & 예배 안내 (밝고 따뜻한 아이보리 섹션) -->
      <section id="welcome" class="th5-section th5-ivory" aria-labelledby="ts3-welcome-title">
        <div class="th5-wrap th5-sanctuary-grid">
          <div class="th5-sanctuary-copy" data-reveal>
            <span class="th5-sec-kicker">01 · WELCOME TO YEJE</span>
            <h2 id="ts3-welcome-title">${e(data.welcomeTitle).replace(/\n/g, '<br>')}</h2>
            <p class="th5-body">${e(data.welcomeBody)}</p>
            ${data.welcomeNote ? `<p class="th5-note">${e(data.welcomeNote)}</p>` : ''}
            <div class="th5-service-list">
              ${data.services
                .map(
                  (svc) => `
                <div class="th5-service-row">
                  <div>
                    <strong>${e(svc.name)}</strong>
                    ${svc.note ? `<small>${e(svc.note)}</small>` : ''}
                  </div>
                  <span class="th5-service-time">${e(svc.time)}</span>
                </div>
              `
                )
                .join('')}
            </div>
          </div>
          <figure class="th5-chapel-frame" data-reveal data-reveal-delay="1">
            <div class="yeje-zoomable" data-lightbox-src="${e(photos.hero.src)}" data-lightbox-alt="${e(photos.hero.alt)}" title="클릭하여 본당 사진 크게 보기">
              <img src="${e(photos.hero.src)}" alt="${e(photos.hero.alt)}">
            </div>
            <figcaption>
              <strong>YEJE 교회 본당</strong>
              <span>KL M-AVENUE 1층 C-1-1</span>
            </figcaption>
          </figure>
        </div>
      </section>

      <!-- 찾아오시는 길 & 약도 -->
      <section id="wayfinding" class="th5-section ts3-stone" aria-labelledby="ts3-way-title">
        <div class="th5-wrap">
          <div class="th5-way-head" data-reveal>
            <div>
              <span class="th5-sec-kicker">02 · LOCATION &amp; WAYFINDING</span>
              <h2 id="ts3-way-title" style="color:#161b20;">7-Eleven 왼쪽 입구, 1층 C-1-1</h2>
              <p class="th5-body" style="max-width:620px;margin:0;">${e(data.wayfinding.floorSummary)}</p>
            </div>
            <div class="th5-way-cta">
              <a class="ts3-btn-dark" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.mapPin}<span>Google Maps ↗</span></a>
              <a class="ts3-btn-line" href="${e(links.wazeUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.nav}<span>Waze ↗</span></a>
              <button type="button" class="ts3-btn-line" data-copy-address="${e(links.address)}">${ICONS.copy}<span>주소 복사</span></button>
            </div>
          </div>

          <div class="th5-way-gallery">
            <figure class="ts3-way-figure" data-reveal>
              ${renderExteriorMedia(photos.wayfindingExterior)}
              <figcaption>
                <strong>01 · M-AVENUE 건물 외관 (탭하여 확대)</strong>
                <span>${e(photos.wayfindingExterior.caption)}</span>
              </figcaption>
            </figure>

            <figure id="map-guide" class="ts3-way-figure" data-reveal data-reveal-delay="1">
              <div class="yeje-zoomable" data-lightbox-src="${e(photos.wayfindingMap.src)}" data-lightbox-alt="${e(photos.wayfindingMap.alt)}" title="클릭하여 약도 크게 보기">
                <img class="th5-map-img" src="${e(photos.wayfindingMap.src)}" alt="${e(photos.wayfindingMap.alt)}">
              </div>
              <figcaption>
                <strong>02 · 주변 약도 (탭하여 확대)</strong>
                <span>${e(photos.wayfindingMap.caption)}</span>
              </figcaption>
            </figure>
          </div>

          ${
            routes.length
              ? `<div class="th5-routes-grid" data-reveal data-reveal-delay="2">
            ${routes
              .map(
                (r) => `
              <article class="ts3-route-card">
                <div class="ts3-route-top">
                  <strong>${e(r.area)}</strong>
                  <span>${e(r.duration)}</span>
                </div>
                ${r.description ? `<p>${e(r.description)}</p>` : ''}
                <a href="${e(core.buildDirectionsUrl(r.originQuery, links.address))}" target="_blank" rel="noopener noreferrer">구글 길찾기 ↗</a>
              </article>
            `
              )
              .join('')}
          </div>`
              : ''
          }
          ${data.wayfinding.memo ? `<p class="th5-note" style="margin:22px 0 0;" data-reveal>${e(data.wayfinding.memo)}</p>` : ''}
        </div>
      </section>

      ${
        sec.showNews
          ? `<section id="news" class="th5-section th5-ivory" aria-labelledby="ts3-news-title">
        <div class="th5-wrap">
          <div data-reveal>
            <span class="th5-sec-kicker">03 · UPDATES</span>
            <h2 id="ts3-news-title">최근 교회 소식</h2>
          </div>
          <div class="tc-news-grid">
            ${data.news
              .map(
                (item, idx) => `
              <button type="button" class="tc-news-card" style="border-top-color:#161b20;" data-open-news="${e(item.id)}" data-reveal data-reveal-delay="${(idx % 3) + 1}">
                <time>${e(item.date)} · ${e(item.category)}</time>
                <h3>${e(item.title)}</h3>
                <p>${e(item.summary)}</p>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </section>`
          : ''
      }

      <footer id="contact" class="th5-footer">
        <div class="th5-wrap th5-footer-grid" data-reveal>
          <div>
            <div class="th5-footer-brand">
              <img src="/assets/yeje-logo.png" alt="">
              <h2>${e(data.churchName)}</h2>
            </div>
            <p class="th5-footer-note">${e(data.contact.pastorNote)}</p>
          </div>
          <div>
            ${renderFooterInfoRows(data, 'color:#7c6244;')}
          </div>
        </div>
      </footer>
    `;
  }

  /* ==================== 4안 (.tt4-*) : 에디토리얼 스플릿 (TERAKAWA Photo Office 결) ====================
   * 좌측: 교회 본당 풀하이트 사진 / 우측: 환영인사 + 주일·다음세대·수요 예배 안내 + 하단 4열 인덱스 바
   */
  function renderThemeT4(data) {
    const e = core.escapeHtml;
    const photos = data.photos;
    const links = core.buildMapLinks(data.wayfinding);
    const sec = data.sections || { showWorshipSpace: false, showNews: false };
    const routes = Array.isArray(data.wayfinding.routesFrom) ? data.wayfinding.routesFrom : [];

    return `
      <header id="top" class="tt4-header">
        <div class="tt4-header-inner">
          <div class="tt4-brand-group">
            <a class="tt4-brand" href="#top">
              <img class="tt4-brand-logo" src="/assets/yeje-logo.png" alt="">
              <span>${e(data.churchName)}</span>
            </a>
            <span class="tt4-brand-divider" aria-hidden="true"></span>
            <span class="tt4-brand-sub">Kuala Lumpur · M-AVENUE 1F</span>
          </div>

          <nav class="tt4-nav" aria-label="주요 메뉴">
            <a href="#top">환영인사</a>
            <a href="#wayfinding">오시는 길</a>
            <a href="#map-guide">주변 약도</a>
            ${sec.showNews ? '<a href="#news">교회 소식</a>' : ''}
            <a href="#contact">연락처</a>
            <a class="tt4-nav-solid" href="#wayfinding">VISIT · 1F C-1-1</a>
            <button type="button" class="tt4-nav-outline" data-open-admin>LOGIN</button>
          </nav>

          <div class="tt4-mobile-actions">
            <a class="tt4-mobile-btn tt4-mobile-btn-dark" href="#wayfinding">오시는 길</a>
            <button type="button" class="tt4-mobile-btn" data-open-admin>LOGIN</button>
          </div>
        </div>
      </header>

      <!-- Terakawa 50:50 Split Hero -->
      <section class="tt4-split-hero" aria-labelledby="tt4-hero-title">
        <!-- Left 50%: Full-Height Sanctuary Photograph -->
        <div class="tt4-hero-left">
          <div class="tt4-photo-wrap yeje-zoomable" data-lightbox-src="${e(photos.hero.src)}" data-lightbox-alt="${e(photos.hero.alt)}" title="클릭하여 본당 사진 크게 보기">
            <img src="${e(photos.hero.src)}" alt="${e(photos.hero.alt)}">
          </div>
          <div class="tt4-photo-caption-top">
            <strong>YEJE Sanctuary</strong>
            <span>M-AVENUE 1F · Unit C-1-1</span>
          </div>
          <div class="tt4-photo-caption-bottom">
            <span>KUALA LUMPUR · SUNDAY 11:00 AM</span>
            <a href="#wayfinding">SCROLL ↓</a>
          </div>
        </div>

        <!-- Right 50%: Editorial Welcome & Worship Schedule -->
        <div class="tt4-hero-right">
          <div class="tt4-right-inner">
            <div class="tt4-kicker-line">
              <span class="tt4-rule" aria-hidden="true"></span>
              <span>KUALA LUMPUR · SEGAMBUT BAHAGIA · 1F C-1-1</span>
            </div>

            <h1 id="tt4-hero-title" class="tt4-title">
              처음 오셔도 괜찮습니다.<br>
              <em>편하게 문을 열고</em> 들어오세요.
            </h1>

            <p class="tt4-intro-main">
              YEJE 교회는 말레이시아 쿠알라룸푸르 Segambut Bahagia M-AVENUE 1층에 자리한 교회입니다.
            </p>
            <p class="tt4-intro-note">
              별도의 복장이나 준비물은 필요하지 않습니다. 예배 후에는 다 함께 식사와 차를 나누며 자연스럽게 인사합니다.
            </p>

            <!-- Worship Schedule List -->
            <div class="tt4-worship-block" aria-label="예배 시간 안내">
              <div class="tt4-worship-item">
                <div class="tt4-worship-head">
                  <strong>주일 예배</strong>
                  <span class="tt4-worship-time">매주 주일 오전 11:00</span>
                </div>
                <p>찬양 · 말씀 · 예배 후 함께 점심 식사와 교제</p>
              </div>
              <div class="tt4-worship-item">
                <div class="tt4-worship-head">
                  <strong>다음세대 · 어린이 모임</strong>
                  <span class="tt4-worship-time">매주 주일 오전 11:00</span>
                </div>
                <p>아이들과 함께하는 눈높이 성경 이야기와 활동</p>
              </div>
              <div class="tt4-worship-item">
                <div class="tt4-worship-head">
                  <strong>수요 저녁 말씀·기도 나눔</strong>
                  <span class="tt4-worship-time">매주 수요일 저녁 8:00</span>
                </div>
                <p>한 주의 중간, 차 한 잔과 함께 나누는 기도와 묵상</p>
              </div>
            </div>

            <div class="tt4-cta-row">
              <a class="tt4-btn-black" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">GOOGLE MAPS 길안내 ↗</a>
              <a class="tt4-btn-white" href="#wayfinding">건물 외관 · 약도 보기</a>
            </div>
            <div class="tt4-sub-links">
              <button type="button" class="tt4-text-btn" data-copy-address="${e(links.address)}"><span>주소 복사 · ${e(data.wayfinding.address)}</span></button>
            </div>
          </div>
        </div>
      </section>

      <!-- Terakawa Signature Dark 4-Column Index Strip -->
      <section class="tt4-index-strip" aria-label="핵심 안내 요약">
        <div class="tt4-index-grid">
          <div class="tt4-index-cell">
            <span class="tt4-index-num">— 01 —</span>
            <strong>주일 예배</strong>
            <p>매주 주일 오전 11:00<br>M-AVENUE 1층 C-1-1 본당</p>
          </div>
          <div class="tt4-index-cell">
            <span class="tt4-index-num">— 02 —</span>
            <strong>다음세대 · 어린이</strong>
            <p>매주 주일 오전 11:00<br>눈높이 성경 이야기와 활동</p>
          </div>
          <div class="tt4-index-cell">
            <span class="tt4-index-num">— 03 —</span>
            <strong>수요 말씀·기도</strong>
            <p>매주 수요일 저녁 8:00<br>차 한 잔과 나누는 묵상</p>
          </div>
          <div class="tt4-index-cell">
            <span class="tt4-index-num">— 04 —</span>
            <strong>오시는 길 (1F C-1-1)</strong>
            <p>7-Eleven 바로 왼쪽 입구<br>구 KIMBERLEY CURTAIN 자리</p>
          </div>
        </div>
      </section>

      <!-- 찾아오시는 길 & 약도 -->
      <section id="wayfinding" class="th5-section ts3-stone" aria-labelledby="tt4-way-title">
        <div class="th5-wrap">
          <div class="th5-way-head" data-reveal>
            <div>
              <span class="th5-sec-kicker">WAYFINDING · 1F C-1-1</span>
              <h2 id="tt4-way-title" style="color:#161b20;">7-Eleven 왼쪽 입구, 1층 C-1-1</h2>
              <p class="th5-body" style="max-width:620px;margin:0;">${e(data.wayfinding.floorSummary)}</p>
            </div>
            <div class="th5-way-cta">
              <a class="ts3-btn-dark" href="${e(links.googleMapsUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.mapPin}<span>Google Maps ↗</span></a>
              <a class="ts3-btn-line" href="${e(links.wazeUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.nav}<span>Waze ↗</span></a>
              <button type="button" class="ts3-btn-line" data-copy-address="${e(links.address)}">${ICONS.copy}<span>주소 복사</span></button>
            </div>
          </div>

          <div class="th5-way-gallery">
            <figure class="ts3-way-figure" data-reveal>
              ${renderExteriorMedia(photos.wayfindingExterior)}
              <figcaption>
                <strong>01 · M-AVENUE 건물 외관 (탭하여 확대)</strong>
                <span>${e(photos.wayfindingExterior.caption)}</span>
              </figcaption>
            </figure>

            <figure id="map-guide" class="ts3-way-figure" data-reveal data-reveal-delay="1">
              <div class="yeje-zoomable" data-lightbox-src="${e(photos.wayfindingMap.src)}" data-lightbox-alt="${e(photos.wayfindingMap.alt)}" title="클릭하여 약도 크게 보기">
                <img class="th5-map-img" src="${e(photos.wayfindingMap.src)}" alt="${e(photos.wayfindingMap.alt)}">
              </div>
              <figcaption>
                <strong>02 · 주변 약도 (탭하여 확대)</strong>
                <span>${e(photos.wayfindingMap.caption)}</span>
              </figcaption>
            </figure>
          </div>

          ${
            routes.length
              ? `<div class="th5-routes-grid" data-reveal data-reveal-delay="2">
            ${routes
              .map(
                (r) => `
              <article class="ts3-route-card">
                <div class="ts3-route-top">
                  <strong>${e(r.area)}</strong>
                  <span>${e(r.duration)}</span>
                </div>
                ${r.description ? `<p>${e(r.description)}</p>` : ''}
                <a href="${e(core.buildDirectionsUrl(r.originQuery, links.address))}" target="_blank" rel="noopener noreferrer">구글 길찾기 ↗</a>
              </article>
            `
              )
              .join('')}
          </div>`
              : ''
          }
          ${data.wayfinding.memo ? `<p class="th5-note" style="margin:22px 0 0;" data-reveal>${e(data.wayfinding.memo)}</p>` : ''}
        </div>
      </section>

      ${
        sec.showNews
          ? `<section id="news" class="th5-section th5-ivory" aria-labelledby="tt4-news-title">
        <div class="th5-wrap">
          <div data-reveal>
            <span class="th5-sec-kicker">UPDATES</span>
            <h2 id="tt4-news-title">최근 교회 소식</h2>
          </div>
          <div class="tc-news-grid">
            ${data.news
              .map(
                (item, idx) => `
              <button type="button" class="tc-news-card" style="border-top-color:#161513;" data-open-news="${e(item.id)}" data-reveal data-reveal-delay="${(idx % 3) + 1}">
                <time>${e(item.date)} · ${e(item.category)}</time>
                <h3>${e(item.title)}</h3>
                <p>${e(item.summary)}</p>
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      </section>`
          : ''
      }

      <footer id="contact" class="tt4-footer">
        <div class="th5-wrap th5-footer-grid" data-reveal>
          <div>
            <div class="th5-footer-brand">
              <img src="/assets/yeje-logo.png" alt="">
              <h2>${e(data.churchName)}</h2>
            </div>
            <p class="th5-footer-note">${e(data.contact.pastorNote)}</p>
          </div>
          <div>
            ${renderFooterInfoRows(data, 'color:#7c6244;')}
          </div>
        </div>
      </footer>
    `;
  }


export function renderThemeHtml(themeId, data, options = {}) {
  const normalized = core.normalizeThemeId(themeId);
  let html;
  if (normalized === 'h5') html = renderThemeH5(data);
  else if (normalized === 's3') html = renderThemeS3(data);
  else if (normalized === 't4') html = renderThemeT4(data);
  else if (normalized === 'w') html = renderThemeW(data);
  else if (normalized === 'r') html = renderThemeR(data);
  else html = renderThemeC(data);

  if (options && options.isLoggedIn) {
    html = html
      .replace(/(data-open-admin>)LOGIN(<\/button>)/g, '$1MANAGE$2')
      .replace(/(data-open-admin>)Login(<\/button>)/g, '$1Manage$2');
  }
  return html;
}