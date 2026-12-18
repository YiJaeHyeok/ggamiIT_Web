(() => {
  'use strict';

  const APP_CATALOG = [
    {
      id: 'auto-yt-radio',
      name: '내 라디오 (Auto YT Radio)',
      icon: '▶',
      platform: 'Android · Android Auto',
      featured: true,
      repo: 'YiJaeHyeok/auto-yt-radio',
      assetExt: '.apk',
      description:
        '2020 Honda CR-V + Galaxy S24 Ultra용 음성 유튜브 라디오. Waze 화면을 유지한 채 핸들 말하기 버튼이나 원터치로 숏츠 제외 라디오 영상을 차량 스피커로 바로 재생합니다. (API 키 없이 100% 무료 즉시 작동)',
      fallback: {
        tag: 'v1.1.0',
        publishedAt: '2026-12-18',
        sizeLabel: '7.62 MB',
        fileName: 'auto-yt-radio-v1.1.0.apk',
        downloadUrl:
          'https://github.com/YiJaeHyeok/auto-yt-radio/releases/download/v1.1.0/auto-yt-radio-v1.1.0.apk',
        releaseUrl: 'https://github.com/YiJaeHyeok/auto-yt-radio/releases/tag/v1.1.0',
        notes:
          '• CR-V 핸들 말하기 버튼 길게(1초) → "내 라디오에서 안될과학 심해소설 틀어줘"\n• 핸들 다음곡(▶▶) 1번: 다음 후보 영상 / 2번 따닥: 음성 검색\n• S24 Ultra Android 15 음성 입력 안정화 완료'
      }
    },
    {
      id: 'yeje-utility',
      name: 'YEJE Utility Tool',
      icon: '⌘',
      platform: 'Windows',
      featured: false,
      repo: 'YiJaeHyeok/YEJE-Utility-Tool-Downloads',
      assetExt: '.zip',
      description: 'Windows용 YEJE 유틸리티 툴 배포 패키지입니다. 최신 릴리스 ZIP을 바로 다운로드할 수 있습니다.',
      fallback: {
        tag: 'Latest',
        publishedAt: '',
        sizeLabel: '',
        fileName: '최신 릴리스 페이지 열기',
        downloadUrl: 'https://github.com/YiJaeHyeok/YEJE-Utility-Tool-Downloads/releases/latest',
        releaseUrl: 'https://github.com/YiJaeHyeok/YEJE-Utility-Tool-Downloads/releases',
        notes: 'GitHub 릴리스에서 최신 Windows 패키지를 받을 수 있습니다.'
      }
    }
  ];

  const listEl = document.getElementById('apps-list');
  if (!listEl) return;

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '';
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(2)} MB` : `${Math.round(bytes / 1024)} KB`;
  }

  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  }

  function cleanNotes(body) {
    if (!body) return '';
    return body
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*/g, '')
      .replace(/\n{3,}/g, '\n\n')
      .trim()
      .slice(0, 420);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function pickAsset(release, ext) {
    const assets = Array.isArray(release.assets) ? release.assets : [];
    return (
      assets.find(a => a.name && a.name.toLowerCase().endsWith(ext)) ||
      assets[0] ||
      null
    );
  }

  function renderCard(app, releases) {
    const card = document.createElement('article');
    card.className = `app-card${app.featured ? ' is-featured' : ''}`;

    const latest = Array.isArray(releases) && releases.length > 0 ? releases[0] : null;
    const latestAsset = latest ? pickAsset(latest, app.assetExt) : null;

    const version = latest ? latest.tag_name : app.fallback.tag;
    const dateLabel = latest ? formatDate(latest.published_at) : app.fallback.publishedAt;
    const sizeLabel = latestAsset ? formatBytes(latestAsset.size) : app.fallback.sizeLabel;
    const downloadUrl = latestAsset ? latestAsset.browser_download_url : app.fallback.downloadUrl;
    const fileName = latestAsset ? latestAsset.name : app.fallback.fileName;
    const releaseUrl = latest ? latest.html_url : app.fallback.releaseUrl;
    const notes = latest ? cleanNotes(latest.body) : app.fallback.notes;
    const older = Array.isArray(releases) ? releases.slice(1, 6) : [];

    const olderHtml = older.length
      ? `<details class="app-older">
          <summary>이전 버전 보기 (${older.length}개)</summary>
          <ul class="app-older-list">
            ${older
              .map(rel => {
                const asset = pickAsset(rel, app.assetExt);
                const href = asset ? asset.browser_download_url : rel.html_url;
                const size = asset ? ` · ${formatBytes(asset.size)}` : '';
                return `<li><span><strong>${escapeHtml(rel.tag_name)}</strong> · ${escapeHtml(formatDate(rel.published_at))}${escapeHtml(size)}</span><a href="${escapeHtml(href)}">다운로드 ↓</a></li>`;
              })
              .join('')}
          </ul>
        </details>`
      : '';

    card.innerHTML = `
      <div class="app-card-top">
        <div class="app-identity">
          <div class="app-icon" aria-hidden="true">${escapeHtml(app.icon)}</div>
          <div class="app-title-wrap">
            <h2>${escapeHtml(app.name)}</h2>
            <div class="app-meta-row">
              <span class="app-pill is-version">${escapeHtml(version)}</span>
              <span class="app-pill is-platform">${escapeHtml(app.platform)}</span>
              ${sizeLabel ? `<span class="app-pill">${escapeHtml(sizeLabel)}</span>` : ''}
              ${dateLabel ? `<span class="app-pill">${escapeHtml(dateLabel)}</span>` : ''}
            </div>
          </div>
        </div>
      </div>
      <p class="app-desc">${escapeHtml(app.description)}</p>
      <div class="app-actions">
        <a class="btn-download" href="${escapeHtml(downloadUrl)}">⬇ ${escapeHtml(fileName)} 다운로드</a>
        <a class="btn-secondary" href="${escapeHtml(releaseUrl)}" target="_blank" rel="noopener noreferrer">GitHub 릴리스 ↗</a>
      </div>
      ${notes ? `<div class="app-release-notes"><strong>최신 업데이트 (${escapeHtml(version)})</strong>${escapeHtml(notes)}</div>` : ''}
      ${olderHtml}
    `;

    return card;
  }

  async function init() {
    // Render immediately with verified fallback so mobile never sees a blank screen
    listEl.replaceChildren(...APP_CATALOG.map(app => renderCard(app, null)));

    // Then live-sync latest GitHub Releases in parallel
    const updatedCards = await Promise.all(
      APP_CATALOG.map(async app => {
        try {
          const resp = await fetch(`https://api.github.com/repos/${app.repo}/releases?per_page=6`, {
            headers: { Accept: 'application/vnd.github+json' }
          });
          if (!resp.ok) return renderCard(app, null);
          const data = await resp.json();
          const valid = Array.isArray(data) ? data.filter(r => !r.draft) : [];
          return renderCard(app, valid);
        } catch {
          return renderCard(app, null);
        }
      })
    );

    listEl.replaceChildren(...updatedCards);
  }

  init();
})();
