/* YEJE 교회 시안 4종 및 경량 Admin 공용 코어 (브라우저 · Node 테스트 공용, 외부 의존성 없음) */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.YejeCore = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const SCHEMA_VERSION = 1;
  const STORAGE_KEY = 'yeje.church.siteData.v1';
  const THEME_STORAGE_KEY = 'yeje.church.activeTheme.v1';
  const AUTH_SESSION_KEY = 'yeje.church.adminSession.v1';

  const THEME_CATALOG = Object.freeze([
    {
      id: 'c',
      code: '1',
      name: '기존안 · 큰 사진 다이나믹',
      reference: 'YEJE 기본안',
      summary: '풀스크린 본당 히어로 · 스크롤 Fade-Away · 오시는 길 강조'
    },
    {
      id: 'h5',
      code: '2',
      name: '풀블리드 호라이즌 (h5)',
      reference: 'White Desert (Awwwards SOTD)',
      summary: '밝은 2K 일출 풀스크린 · 중앙 대형 타이틀 · 하단 핵심 정보 바'
    },
    {
      id: 's3',
      code: '3',
      name: '레이어드 쇼케이스 (Spyker 결)',
      reference: 'Spyker Cars (Awwwards SOTD)',
      summary: '2K 일출 파노라마 배경 위에 교회 본당 사진을 액자처럼 레이어링'
    },
    {
      id: 't4',
      code: '4',
      name: '에디토리얼 스플릿 (Terakawa 결)',
      reference: 'TERAKAWA Photo Office (Awwwards)',
      summary: '좌측 본당 풀하이트 사진 · 우측 환영인사 및 주일/다음세대/수요 예배 안내'
    }
  ]);

  const PHOTO_SLOT_META = Object.freeze([
    {
      key: 'hero',
      label: '대표 메인 사진 (모바일 · 기본)',
      hint: '예배당 내부 또는 따뜻한 공동체 분위기 사진 (기본 배경, 데스크톱 전용 사진 미등록 시 전체 사용)'
    },
    {
      key: 'heroDesktop',
      label: '데스크톱 전용 메인 사진 (선택 · 1920×1080+ 가로 권장)',
      hint: '가로 고해상도 사진을 등록하면 데스크톱(769px 이상)에서 자동 분기되어 화질 저하 없이 표시됩니다'
    },
    {
      key: 'wayfindingExterior',
      label: '찾아오시는 길 ① — 건물 외관 (KIMBERLEY CURTAIN · 7-Eleven)',
      hint: '현재 실제 M-AVENUE 외관 사진 적용 중 · 구 KIMBERLEY CURTAIN 자리가 YEJE 교회 1층입니다'
    },
    {
      key: 'wayfindingMap',
      label: '찾아오시는 길 ② — 오시는 길 약도 (Google Maps 참고)',
      hint: '구글 맵을 참고해 제작한 커스텀 약도 (필요 시 다른 약도 이미지로 교체 가능)'
    },
    {
      key: 'wayfindingDoor',
      label: '찾아오시는 길 ③ — 1층 C-1-1 출입문',
      hint: '1층에 올라왔을 때 바로 보이는 C-1-1 출입문과 간판'
    },
    {
      key: 'communityPrimary',
      label: '공동체 사진 ① — 식탁·교제',
      hint: '예배 후 식사, 커피 교제 등 따뜻한 가족 같은 분위기'
    },
    {
      key: 'communitySecondary',
      label: '공동체 사진 ② — 예배·찬양',
      hint: '찬양, 말씀 나눔, 소그룹 모임 분위기'
    }
  ]);

  const NEWS_CATEGORIES = Object.freeze(['새가족', '예배', '모임', '안내', '공지']);

  const DEFAULT_CHURCH_DATA = Object.freeze({
    schemaVersion: SCHEMA_VERSION,
    activeTheme: 'c',
    sections: {
      showWorshipSpace: false,
      showNews: false
    },
    churchName: 'YEJE 교회',
    churchSubtitle: '쿠알라룸푸르 M-AVENUE 1층의 작은 가족 공동체',
    tagline: '서로 이름을 부르고, 따뜻한 말씀과 식탁으로 쉬어가는 곳',
    welcomeTitle: '처음 오셔도 괜찮습니다.\n편하게 문을 열고 들어오세요.',
    welcomeBody:
      'YEJE 교회는 말레이시아 쿠알라룸푸르 Segambut Bahagia M-AVENUE 1층에 자리한 소규모·가족 같은 교회입니다. 낯선 땅에서 잠시 숨을 고르고 싶은 분, 정직한 예배와 따뜻한 식탁의 교제를 찾는 모든 분을 진심으로 환영합니다.',
    welcomeNote:
      '별도의 복장이나 준비물은 필요하지 않습니다. 예배 후에는 다 함께 식사와 차를 나누며 자연스럽게 인사합니다.',
    services: [
      {
        id: 'svc-sunday',
        name: '주일 예배',
        time: '매주 주일 오전 11:00',
        place: 'M-AVENUE 1층 C-1-1 본당',
        note: '찬양 · 말씀 · 예배 후 함께 점심 식사와 교제'
      },
      {
        id: 'svc-nextgen',
        name: '다음세대 · 어린이 모임',
        time: '매주 주일 오전 11:00',
        place: '1층 소모임실',
        note: '아이들과 함께하는 눈높이 성경 이야기와 활동'
      },
      {
        id: 'svc-wednesday',
        name: '수요 저녁 말씀·기도 나눔',
        time: '매주 수요일 저녁 8:00',
        place: 'M-AVENUE 1층 C-1-1',
        note: '한 주의 중간, 차 한 잔과 함께 나누는 기도와 묵상'
      }
    ],
    wayfinding: {
      address: 'C-1-1, M-AVENUE, Jalan 1/38A, Segambut Bahagia 51200 KL',
      floorBadge: '구 KIMBERLEY CURTAIN 자리 · 7-Eleven 왼쪽 1층 (1F · C-1-1)',
      floorSummary:
        'M-AVENUE에서 RESTORAN ALI FOOD CORNER 바로 위 1층(사진 속 KIMBERLEY CURTAIN 간판 자리)이 YEJE 교회입니다. 7-Eleven 바로 왼쪽 입구로 한 층 올라오세요.',
      steps: [
        {
          step: '01',
          title: 'M-AVENUE의 7-Eleven & ALI FOOD CORNER 찾기',
          description:
            'Jalan Segambut에서 Jalan 1/38A로 들어와 M-AVENUE 상가의 7-Eleven과 바로 왼쪽 RESTORAN ALI FOOD CORNER를 찾아주세요.'
        },
        {
          step: '02',
          title: '위층 KIMBERLEY CURTAIN 자리 확인 → 7-Eleven 왼쪽 1층 입구',
          description:
            'ALI FOOD CORNER 바로 위 1층(구 KIMBERLEY CURTAIN 자리)이 현재 YEJE 교회입니다. 7-Eleven 바로 왼쪽 통로(계단·엘리베이터)로 한 층(1F) 올라오세요.'
        },
        {
          step: '03',
          title: '1층 C-1-1 출입문 도착',
          description:
            '1층에 올라오시면 바로 C-1-1 (YEJE 교회) 출입문이 보입니다. 처음 방문하셔도 편하게 문을 열고 들어오세요.'
        }
      ],
      memo:
        '건물 앞 노상 주차 및 M-AVENUE 주차장을 이용하실 수 있습니다. 7-Eleven 앞에서 입구가 헷갈리시면 아래 연락처로 편하게 전화나 메시지 주세요. 바로 내려가서 안내해 드립니다.',
      routesFrom: [
        {
          id: 'route-solaris',
          area: 'Solaris Mont Kiara',
          badge: '남쪽 · 6~10분',
          duration: '차량 약 6~10분 (3~4km)',
          roads: 'Jalan Dutamas → Jalan Segambut → Jalan 1/38A',
          description:
            'Solaris Mont Kiara에서 Jalan Dutamas 방면으로 나와 Jalan Segambut으로 연결된 뒤, Segambut Bahagia 방향 Jalan 1/38A로 진입하면 M-AVENUE가 보입니다.',
          tip: '주일 오전에는 정체가 적어 보통 6~8분 내외로 편하게 도착합니다.',
          originQuery: 'Solaris Mont Kiara, Kuala Lumpur'
        },
        {
          id: 'route-montkiara',
          area: 'Mont Kiara',
          badge: '남서쪽 · 5~10분',
          duration: '차량 약 5~10분 (3~4km)',
          roads: 'Jalan Kiara → Jalan Segambut Dalam → Jalan Segambut → Jalan 1/38A',
          description:
            'Mont Kiara(Jalan Kiara)에서 Segambut Dalam 방면으로 올라와 Jalan Segambut에 합류한 뒤, Jalan 1/38A로 들어오시면 바로 M-AVENUE Block C입니다.',
          tip: '주요 콘도 단지에서 가까워 주일 오전 기준 5~7분이면 도착합니다.',
          originQuery: 'Mont Kiara, Kuala Lumpur'
        },
        {
          id: 'route-desapark',
          area: 'Desa ParkCity',
          badge: '서쪽 · 10~15분',
          duration: '차량 약 10~15분 (5~6km)',
          roads: 'Persiaran Residen → Jalan Taman Sri Sinar / Segambut Pusat → Jalan 1/38A',
          description:
            'Desa ParkCity에서 Persiaran Residen 또는 Jalan Residen Utama로 나와 Taman Sri Sinar 방면으로 동쪽 이동 후, Jalan Segambut에서 Jalan 1/38A로 진입하세요.',
          tip: '주일 오전 예배 시간대는 보통 10~12분 내외로 쾌적하게 오실 수 있습니다.',
          originQuery: 'Desa ParkCity, Kuala Lumpur'
        }
      ],
      googleMapsUrl: '',
      wazeUrl: ''
    },
    contact: {
      phone: '+60 12-000-0000',
      email: 'hello@yejechurch.org',
      whatsappUrl: '',
      kakaoUrl: '',
      messengerNote: 'WhatsApp · 카카오톡 문의 환영 (방문 전 길안내 · 주차 문의 언제든 편하게)',
      pastorNote:
        '쿠알라룸푸르에 새로 정착하셨거나 조용히 예배드릴 교회를 찾고 계시다면, 방문 전에 가볍게 안부만 남겨주셔도 좋습니다.'
    },
    news: [
      {
        id: 'news-1',
        date: '2026-11-22',
        category: '새가족',
        title: '이번 주일 예배 및 새가족 환영 점심 식사 안내',
        summary:
          '주일 오전 11시 예배 후 함께 따뜻한 점심 식사를 나눕니다. 처음 오시는 분도 편하게 머물다 가세요.',
        body:
          '매주 주일 예배를 마친 뒤 1층 C-1-1 공간에서 함께 식탁 교제를 나눕니다. 별도 신청이나 준비물 없이 가볍게 오셔서 서로 인사 나누면 좋겠습니다.',
        pinned: true
      },
      {
        id: 'news-2',
        date: '2026-11-18',
        category: '안내',
        title: '처음 오시는 분들을 위한 1층(C-1-1) 찾아오시는 길 안내',
        summary:
          'M-AVENUE 7-Eleven 왼쪽 1층 입구와 구 KIMBERLEY CURTAIN 자리 위치를 사진과 약도로 정리했습니다.',
        body:
          'M-AVENUE에 도착하시면 먼저 7-Eleven 간판을 찾아주세요. 7-Eleven 바로 왼쪽 입구(계단·엘리베이터)로 한 층(1F) 올라오시면 C-1-1 YEJE 교회가 보입니다.',
        pinned: false
      },
      {
        id: 'news-3',
        date: '2026-11-15',
        category: '모임',
        title: '수요 저녁 소그룹 말씀·기도 나눔',
        summary:
          '한 주의 중간, 조용히 말씀을 읽고 서로의 일상을 위해 함께 기도하는 따뜻한 모임입니다.',
        body:
          '매주 수요일 저녁 8시, 하루를 마치고 따뜻한 차 한 잔과 함께 모입니다. 직장인·유학생·가족 누구나 편하게 참여하실 수 있습니다.',
        pinned: false
      },
      {
        id: 'news-4',
        date: '2026-11-10',
        category: '공지',
        title: '12월 성탄 감사 예배 및 가족 애찬 예고',
        summary:
          '다가오는 12월 성탄 주일에는 이웃과 지인을 초대해 따뜻한 감사 예배와 식탁 나눔을 준비합니다.',
        body:
          '세부 시간과 순서, 함께 나눌 음식 준비 안내는 12월 첫째 주 소식으로 다시 전해드리겠습니다.',
        pinned: false
      }
    ],
    photos: {
      hero: {
        src: '/assets/chapel-hero-real.jpg',
        alt: '따뜻한 우드 톤의 YEJE 교회 M-AVENUE 1층 예배당 내부',
        caption: 'KL M-AVENUE 1층 YEJE 교회 본당 내부'
      },
      heroDesktop: {
        src: '',
        alt: '따뜻한 우드 톤의 YEJE 교회 M-AVENUE 1층 예배당 내부 (데스크톱)',
        caption: ''
      },
      wayfindingExterior: {
        src: '/assets/m-avenue-exterior.jpg',
        alt: 'M-AVENUE 건물 외관 — 1층 KIMBERLEY CURTAIN 자리가 YEJE 교회(C-1-1)이며 아래에 ALI FOOD CORNER와 7-Eleven이 있습니다',
        caption: '① 사진 속 1층 KIMBERLEY CURTAIN 자리가 현재 YEJE 교회(C-1-1)입니다 · 7-Eleven 왼쪽 입구로 올라오세요'
      },
      wayfindingMap: {
        src: '/assets/m-avenue-map.svg',
        alt: 'United Point, Nation Drive Wilayah 운전면허 시험장 인근 M-AVENUE 1층 C-1-1 오시는 길 약도',
        caption: '② Google Maps 참고 오시는 길 약도 · United Point · Segambut 운전면허 시험장 인근 M-AVENUE 1층 C-1-1'
      },
      wayfindingDoor: {
        src: '/assets/wayfinding-door.svg',
        alt: 'M-AVENUE 1층 C-1-1 YEJE 교회 출입문과 문패',
        caption: '③ 1층 복도의 C-1-1 출입문 · 처음 오셔도 편하게 열고 들어오세요'
      },
      communityPrimary: {
        src: '/assets/community-table.svg',
        alt: '예배 후 함께 식사하고 차를 나누는 따뜻한 공동체 식탁',
        caption: '예배 후 따뜻한 식사와 커피를 나누는 가족 같은 식탁'
      },
      communitySecondary: {
        src: '/assets/community-worship.svg',
        alt: '고요하고 따뜻한 주일 찬양과 말씀의 시간',
        caption: '찬양과 말씀으로 한 주를 쉬어가는 주일 예배'
      }
    }
  });

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function cleanText(value, fallback, maxLength) {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    return typeof maxLength === 'number' ? trimmed.slice(0, maxLength) : trimmed;
  }

  function cleanOptionalText(value, maxLength) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    return typeof maxLength === 'number' ? trimmed.slice(0, maxLength) : trimmed;
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeImageSrc(value, fallback) {
    if (typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    if (!trimmed) return fallback;
    if (/^\/?assets\/[a-zA-Z0-9._/-]+\.(?:svg|png|jpe?g|webp|gif)$/i.test(trimmed)) return trimmed;
    if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed;
    if (/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=\s]+$/i.test(trimmed)) return trimmed;
    return fallback;
  }

  function sanitizeExternalUrl(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!trimmed) return '';
    if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed)) return trimmed;
    return '';
  }

  function buildMapLinks(wayfinding) {
    const address = cleanText(
      wayfinding && wayfinding.address,
      DEFAULT_CHURCH_DATA.wayfinding.address,
      240
    );
    const encoded = encodeURIComponent(address);
    const customGoogle = sanitizeExternalUrl(wayfinding && wayfinding.googleMapsUrl);
    const customWaze = sanitizeExternalUrl(wayfinding && wayfinding.wazeUrl);
    return {
      address,
      googleMapsUrl: customGoogle || `https://www.google.com/maps/search/?api=1&query=${encoded}`,
      wazeUrl: customWaze || `https://waze.com/ul?q=${encoded}&navigate=yes`
    };
  }

  function buildDirectionsUrl(originQuery, destinationAddress) {
    const origin = cleanText(originQuery, 'Mont Kiara, Kuala Lumpur', 160);
    const dest = cleanText(destinationAddress, DEFAULT_CHURCH_DATA.wayfinding.address, 240);
    return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(dest)}&travelmode=driving`;
  }

  function normalizeRoutesFrom(input) {
    const defaults = DEFAULT_CHURCH_DATA.wayfinding.routesFrom;
    if (!Array.isArray(input) || input.length === 0) return clone(defaults);
    return input
      .slice(0, 6)
      .map((item, idx) => {
        const fb = defaults[idx] || defaults[0];
        if (!item || typeof item !== 'object') return clone(fb);
        return {
          id: cleanText(item.id, fb.id || `route-${idx + 1}`, 40),
          area: cleanText(item.area, fb.area, 60),
          badge: cleanText(item.badge, fb.badge, 40),
          duration: cleanText(item.duration, fb.duration, 60),
          roads: cleanText(item.roads, fb.roads, 160),
          description:
            typeof item.description === 'string'
              ? cleanOptionalText(item.description, 320)
              : fb.description,
          tip: cleanOptionalText(typeof item.tip === 'string' ? item.tip : fb.tip, 200),
          originQuery: cleanText(item.originQuery, fb.originQuery, 160)
        };
      });
  }

  function normalizeThemeId(themeId) {
    const raw = typeof themeId === 'string' ? themeId.trim().toLowerCase() : '';
    if (raw === '1' || raw === 'c') return 'c';
    if (raw === '2' || raw === '5' || raw === '05' || raw === 'h5' || raw === 'horizon') return 'h5';
    if (raw === '3' || raw === '03' || raw === 's3' || raw === 'spyker') return 's3';
    if (raw === '4' || raw === '04' || raw === 't4' || raw === 'terakawa') return 't4';
    return THEME_CATALOG.some((item) => item.id === raw) ? raw : 'c';
  }

  function normalizeServices(input) {
    if (!Array.isArray(input) || input.length === 0) return clone(DEFAULT_CHURCH_DATA.services);
    const normalized = input
      .slice(0, 12)
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null;
        const name = cleanOptionalText(item.name, 80);
        const time = cleanOptionalText(item.time, 80);
        if (!name && !time) return null;
        return {
          id: cleanText(item.id, `svc-${idx + 1}`, 40),
          name: name || '예배 안내',
          time: time || '시간 추후 안내',
          place: cleanOptionalText(item.place, 100) || 'M-AVENUE 1층 C-1-1',
          note: cleanOptionalText(item.note, 200)
        };
      })
      .filter(Boolean);
    return normalized.length ? normalized : clone(DEFAULT_CHURCH_DATA.services);
  }

  function normalizeSteps(input) {
    const defaults = DEFAULT_CHURCH_DATA.wayfinding.steps;
    if (!Array.isArray(input) || input.length === 0) return clone(defaults);
    return defaults.map((fallbackStep, idx) => {
      const candidate = input[idx] && typeof input[idx] === 'object' ? input[idx] : {};
      return {
        step: `0${idx + 1}`,
        title: cleanText(candidate.title, fallbackStep.title, 100),
        description: cleanText(candidate.description, fallbackStep.description, 260)
      };
    });
  }

  function normalizeNews(input) {
    if (!Array.isArray(input)) return clone(DEFAULT_CHURCH_DATA.news);
    return input
      .slice(0, 30)
      .map((item, idx) => {
        if (!item || typeof item !== 'object') return null;
        const title = cleanOptionalText(item.title, 120);
        if (!title) return null;
        const rawCategory = cleanOptionalText(item.category, 20);
        const category = NEWS_CATEGORIES.includes(rawCategory) ? rawCategory : '공지';
        const dateRaw = cleanOptionalText(item.date, 20);
        const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : '2026-11-22';
        return {
          id: cleanText(item.id, `news-${idx + 1}`, 40),
          date,
          category,
          title,
          summary: cleanOptionalText(item.summary, 240),
          body: cleanOptionalText(item.body, 1500),
          pinned: Boolean(item.pinned)
        };
      })
      .filter(Boolean)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.date.localeCompare(a.date);
      });
  }

  const LEGACY_EXTERIOR_SRC = '/assets/wayfinding-7eleven.svg';
  const LEGACY_FLOOR_BADGES = [
    'G층(Ground Floor)이 아닙니다 · 7-Eleven 왼쪽 1층 (1F · C-1-1)',
    'G층 아님 · 구 KIMBERLEY CURTAIN 자리 (7-Eleven 왼쪽 1층 · C-1-1)'
  ];

  function normalizePhotos(input) {
    const defaults = DEFAULT_CHURCH_DATA.photos;
    const source = input && typeof input === 'object' ? input : {};
    const result = {};
    for (const meta of PHOTO_SLOT_META) {
      const fallback = defaults[meta.key];
      const rawSlot = source[meta.key];
      const candidate =
        typeof rawSlot === 'string'
          ? { src: rawSlot }
          : rawSlot && typeof rawSlot === 'object'
            ? rawSlot
            : {};
      const isLegacyExterior = meta.key === 'wayfindingExterior' && candidate.src === LEGACY_EXTERIOR_SRC;
      result[meta.key] = {
        src: isLegacyExterior ? fallback.src : sanitizeImageSrc(candidate.src, fallback.src),
        alt: isLegacyExterior ? fallback.alt : cleanText(candidate.alt, fallback.alt, 140),
        caption: isLegacyExterior ? fallback.caption : cleanOptionalText(candidate.caption, 200) || fallback.caption
      };
    }
    return result;
  }

  function normalizeChurchData(raw) {
    const input = raw && typeof raw === 'object' ? raw : {};
    const secInput = input.sections && typeof input.sections === 'object' ? input.sections : {};
    const wayInput = input.wayfinding && typeof input.wayfinding === 'object' ? input.wayfinding : {};
    const contactInput = input.contact && typeof input.contact === 'object' ? input.contact : {};

    return {
      schemaVersion: SCHEMA_VERSION,
      activeTheme: normalizeThemeId(input.activeTheme),
      sections: {
        showWorshipSpace:
          typeof secInput.showWorshipSpace === 'boolean'
            ? secInput.showWorshipSpace
            : DEFAULT_CHURCH_DATA.sections.showWorshipSpace,
        showNews:
          typeof secInput.showNews === 'boolean'
            ? secInput.showNews
            : DEFAULT_CHURCH_DATA.sections.showNews
      },
      churchName: cleanText(input.churchName, DEFAULT_CHURCH_DATA.churchName, 60),
      churchSubtitle: cleanText(input.churchSubtitle, DEFAULT_CHURCH_DATA.churchSubtitle, 120),
      tagline: cleanText(input.tagline, DEFAULT_CHURCH_DATA.tagline, 160),
      welcomeTitle: cleanText(input.welcomeTitle, DEFAULT_CHURCH_DATA.welcomeTitle, 140),
      welcomeBody: cleanText(input.welcomeBody, DEFAULT_CHURCH_DATA.welcomeBody, 800),
      welcomeNote: cleanOptionalText(
        typeof input.welcomeNote === 'string' ? input.welcomeNote : DEFAULT_CHURCH_DATA.welcomeNote,
        300
      ),
      services: normalizeServices(input.services),
      wayfinding: {
        address: cleanText(wayInput.address, DEFAULT_CHURCH_DATA.wayfinding.address, 240),
        floorBadge:
          LEGACY_FLOOR_BADGES.includes(wayInput.floorBadge)
            ? DEFAULT_CHURCH_DATA.wayfinding.floorBadge
            : cleanText(wayInput.floorBadge, DEFAULT_CHURCH_DATA.wayfinding.floorBadge, 140),
        floorSummary: cleanText(wayInput.floorSummary, DEFAULT_CHURCH_DATA.wayfinding.floorSummary, 240),
        steps: normalizeSteps(wayInput.steps),
        memo: cleanOptionalText(
          typeof wayInput.memo === 'string' ? wayInput.memo : DEFAULT_CHURCH_DATA.wayfinding.memo,
          500
        ),
        routesFrom: normalizeRoutesFrom(wayInput.routesFrom),
        googleMapsUrl: sanitizeExternalUrl(wayInput.googleMapsUrl),
        wazeUrl: sanitizeExternalUrl(wayInput.wazeUrl)
      },
      contact: {
        phone: cleanOptionalText(
          typeof contactInput.phone === 'string' ? contactInput.phone : DEFAULT_CHURCH_DATA.contact.phone,
          60
        ),
        email: cleanOptionalText(
          typeof contactInput.email === 'string' ? contactInput.email : DEFAULT_CHURCH_DATA.contact.email,
          100
        ),
        whatsappUrl: sanitizeExternalUrl(contactInput.whatsappUrl),
        kakaoUrl: sanitizeExternalUrl(contactInput.kakaoUrl),
        messengerNote: cleanOptionalText(
          typeof contactInput.messengerNote === 'string'
            ? contactInput.messengerNote
            : DEFAULT_CHURCH_DATA.contact.messengerNote,
          200
        ),
        pastorNote: cleanOptionalText(
          typeof contactInput.pastorNote === 'string'
            ? contactInput.pastorNote
            : DEFAULT_CHURCH_DATA.contact.pastorNote,
          400
        )
      },
      news: normalizeNews(input.news),
      photos: normalizePhotos(input.photos)
    };
  }

  function validateImportJson(jsonText) {
    if (typeof jsonText !== 'string' || !jsonText.trim()) {
      return { ok: false, error: '비어 있는 JSON 파일입니다.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false, error: '올바른 JSON 형식이 아닙니다.' };
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '교회 설정 객체 형태의 JSON이 아닙니다.' };
    }
    const knownKeys = ['churchName', 'wayfinding', 'services', 'news', 'contact', 'photos'];
    if (!knownKeys.some((key) => Object.prototype.hasOwnProperty.call(parsed, key))) {
      return { ok: false, error: 'YEJE 교회 설정 항목을 찾을 수 없습니다.' };
    }
    return { ok: true, data: normalizeChurchData(parsed) };
  }

  /* 추후 분리 배포 시 서버/Supabase 어댑터로 교체 가능한 저장 어댑터 인터페이스 */
  function createLocalStorageAdapter(options = {}) {
    const storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const key = options.storageKey || STORAGE_KEY;

    return {
      mode: 'localStorage',
      load() {
        if (!storage) return normalizeChurchData(DEFAULT_CHURCH_DATA);
        try {
          const raw = storage.getItem(key);
          if (!raw) return normalizeChurchData(DEFAULT_CHURCH_DATA);
          return normalizeChurchData(JSON.parse(raw));
        } catch {
          return normalizeChurchData(DEFAULT_CHURCH_DATA);
        }
      },
      save(data) {
        const normalized = normalizeChurchData(data);
        if (!storage) return { ok: true, data: normalized };
        try {
          storage.setItem(key, JSON.stringify(normalized));
          return { ok: true, data: normalized };
        } catch (err) {
          return {
            ok: false,
            error: '브라우저 저장 공간이 부족합니다. 사진 크기를 줄이거나 외부 이미지 URL을 사용해 주세요.',
            cause: err
          };
        }
      },
      reset() {
        const defaults = normalizeChurchData(DEFAULT_CHURCH_DATA);
        if (storage) {
          try {
            storage.removeItem(key);
          } catch {
            // ignore storage errors on reset
          }
        }
        return defaults;
      },
      exportJson(data) {
        return JSON.stringify(normalizeChurchData(data), null, 2);
      },
      importJson(jsonText) {
        const check = validateImportJson(jsonText);
        if (!check.ok) return check;
        const saved = this.save(check.data);
        return saved.ok ? { ok: true, data: saved.data } : saved;
      }
    };
  }

  /* 추후 분리 배포 시 서버/환경변수 인증 어댑터로 교체 가능한 경량 로컬 인증 어댑터 */
  function createLocalAuthAdapter(options = {}) {
    const storage = options.sessionStorage || (typeof sessionStorage !== 'undefined' ? sessionStorage : null);
    const key = options.sessionKey || AUTH_SESSION_KEY;
    const expectedId = options.expectedId || 'admin';
    const expectedPassword = options.expectedPassword || 'eyeje';

    return {
      mode: 'local-prototype',
      isAuthenticated() {
        if (!storage) return false;
        try {
          return storage.getItem(key) === 'authenticated';
        } catch {
          return false;
        }
      },
      login(username, password) {
        const id = typeof username === 'string' ? username.trim() : '';
        const pw = typeof password === 'string' ? password : '';
        if (id === expectedId && pw === expectedPassword) {
          if (storage) {
            try {
              storage.setItem(key, 'authenticated');
            } catch {
              // ignore storage errors
            }
          }
          return { ok: true };
        }
        return { ok: false, error: '아이디 또는 비밀번호가 올바르지 않습니다.' };
      },
      logout() {
        if (storage) {
          try {
            storage.removeItem(key);
          } catch {
            // ignore
          }
        }
      }
    };
  }

  return {
    SCHEMA_VERSION,
    STORAGE_KEY,
    THEME_STORAGE_KEY,
    AUTH_SESSION_KEY,
    THEME_CATALOG,
    PHOTO_SLOT_META,
    NEWS_CATEGORIES,
    DEFAULT_CHURCH_DATA,
    escapeHtml,
    sanitizeImageSrc,
    sanitizeExternalUrl,
    buildMapLinks,
    buildDirectionsUrl,
    normalizeThemeId,
    normalizeChurchData,
    validateImportJson,
    createLocalStorageAdapter,
    createLocalAuthAdapter
  };
});
