"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import "@/styles/studio-theme.css";
import { formatKstTimestamp, todayIsoKL } from "@/lib/prayer-schedule";

interface BulletinItem {
  id: string;
  service_date: string;
  status: "draft" | "finalized";
  pptx_path: string | null;
  last_editor_name?: string;
  finalized_at?: string | null;
  updated_at?: string;
  payload: {
    service_date?: string;
    hymn?: string;
    prayer?: string;
    scripture?: string;
    preacher?: string;
    sermon?: string;
    response_song?: string;
    offering_song?: string;
    announcements?: string;
  };
}

interface VerseItem {
  verse: number;
  content: string;
}

interface LyricSong {
  section: "praise" | "response" | "offering";
  sort_order: number;
  song_title: string;
  lyrics_raw: string;
}

interface SlideOverride {
  slide_key: string;
  title: string;
  body: string;
  enabled: boolean;
  updated_at?: string;
}

function buildOverridesFromPayload(
  p: BulletinItem["payload"]
): Record<string, SlideOverride> {
  return {
    hymn: { slide_key: "hymn", title: "찬송가", body: p.hymn || "", enabled: true },
    prayer: {
      slide_key: "prayer",
      title: "대표기도",
      body: p.prayer || "",
      enabled: true,
    },
    sermon: {
      slide_key: "sermon",
      title: "설교 제목",
      body: p.sermon || "",
      enabled: true,
    },
    offering_song: {
      slide_key: "offering_song",
      title: "헌금찬양",
      body: p.offering_song || "",
      enabled: true,
    },
    announcements: {
      slide_key: "announcements",
      title: "교회 소식",
      body: p.announcements || "",
      enabled: Boolean((p.announcements || "").trim()),
    },
  };
}

const SECTION_META: Array<{
  id: "praise" | "response" | "offering";
  label: string;
  hint: string;
}> = [
  {
    id: "praise",
    label: "찬양팀 콘티 (Slide 02 뒤)",
    hint: "빈 줄(엔터 2번)로 슬라이드를 나눕니다.",
  },
  {
    id: "response",
    label: "결단찬양 가사 (Slide 24 뒤)",
    hint: "설교 후 결단찬양 가사 슬라이드",
  },
  {
    id: "offering",
    label: "헌금찬양 가사 (Slide 27 뒤)",
    hint: "헌금 순서 가사 슬라이드",
  },
];

function countBlocks(text: string): number {
  const t = text.trim();
  if (!t) return 0;
  return t.split(/\n\s*\n/).filter((b) => b.trim()).length;
}

function parseManualVerses(raw: string): VerseItem[] {
  const lines = raw
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.map((line, idx) => {
    const m = line.match(/^(\d+)[\.\s:]+(.+)$/);
    if (m) return { verse: Number(m[1]), content: m[2].trim() };
    return { verse: idx + 1, content: line };
  });
}

function estimateScriptureSlides(verses: VerseItem[]): number {
  if (verses.length === 0) return 4;
  const boxWidthPt = 910.6;
  const boxHeightPt = 305.4;
  const fontSizePt = 36.0;
  const lineH = fontSizePt * 1.22;
  const blankH = Math.max(10, Math.round(fontSizePt * 0.45)) * 1.22;

  const measureWidth = (s: string) => {
    let w = 0;
    for (let i = 0; i < s.length; i++) {
      const code = s.charCodeAt(i);
      if (code > 127) w += fontSizePt * 0.94;
      else if (s[i] === " ") w += fontSizePt * 0.3;
      else w += fontSizePt * 0.56;
    }
    return w;
  };

  let slides = 0;
  let usedH = 0;
  let countInSlide = 0;

  for (const v of verses) {
    const content = v.content.trim();
    if (!content) continue;
    const text = `${v.verse}\u00a0\u00a0\u00a0${content}`;
    const lines = Math.max(1, Math.ceil(measureWidth(text) / boxWidthPt));
    const vH = lines * lineH;
    const addedH = countInSlide === 0 ? vH : blankH + vH;
    if (countInSlide > 0 && usedH + addedH > boxHeightPt) {
      slides += 1;
      usedH = vH;
      countInSlide = 1;
    } else {
      usedH += addedH;
      countInSlide += 1;
    }
  }
  if (countInSlide > 0) slides += 1;
  return Math.max(1, slides);
}

function pickDefaultBulletin(list: BulletinItem[], idParam: string | null): BulletinItem | null {
  if (list.length === 0) return null;
  if (idParam) {
    const exact = list.find((b) => b.id === idParam);
    if (exact) return exact;
  }
  const today = todayIsoKL();
  const finalized = list.filter((b) => b.status === "finalized");
  if (finalized.length > 0) {
    // Prefer upcoming Sunday finalized bulletin, otherwise most recent finalized
    const upcomingFinalized = finalized
      .filter((b) => b.service_date >= today)
      .sort((a, b) => a.service_date.localeCompare(b.service_date));
    if (upcomingFinalized.length > 0) return upcomingFinalized[0];
    return finalized[0];
  }
  return list[0];
}

export function PptStudio() {
  const searchParams = useSearchParams();
  const initialIdParam = searchParams.get("bulletinId");

  const [bulletins, setBulletins] = useState<BulletinItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [tab, setTab] = useState<"scripture" | "lyrics" | "other">("scripture");

  const [scriptureRef, setScriptureRef] = useState("");
  const [verses, setVerses] = useState<VerseItem[]>([]);
  const [manualText, setManualText] = useState("");
  const [bibleSource, setBibleSource] = useState("");
  const [bibleNotice, setBibleNotice] = useState("");

  const [lyrics, setLyrics] = useState<LyricSong[]>([]);
  const [overrides, setOverrides] = useState<Record<string, SlideOverride>>({
    hymn: { slide_key: "hymn", title: "찬송가", body: "", enabled: true },
    prayer: { slide_key: "prayer", title: "대표기도", body: "", enabled: true },
    sermon: { slide_key: "sermon", title: "설교 제목", body: "", enabled: true },
    offering_song: {
      slide_key: "offering_song",
      title: "헌금찬양",
      body: "",
      enabled: true,
    },
    announcements: {
      slide_key: "announcements",
      title: "교회 소식",
      body: "",
      enabled: true,
    },
  });

  const [pptxUrl, setPptxUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState(
    "최종 확정 주보를 불러오는 중입니다..."
  );
  const [errMsg, setErrMsg] = useState("");

  const selectedBulletin = useMemo(
    () => bulletins.find((b) => b.id === selectedId) ?? null,
    [bulletins, selectedId]
  );

  const lookupBible = useCallback(async (ref: string) => {
    if (!ref.trim()) return;
    setErrMsg("");
    setBibleNotice("");
    setStatusMsg(`개역개정 성경 조회 중: ${ref}...`);
    try {
      const res = await fetch(
        `/api/bible/lookup?ref=${encodeURIComponent(ref.trim())}&translation=KRV_REV`
      );
      const json = await res.json();
      if (!res.ok) {
        setBibleNotice(json.error || "성경 자동 조회에 실패했습니다. 아래 입력란에 본문을 직접 붙여넣어 주세요.");
        setBibleSource("수동 입력 필요");
        return;
      }
      if (json.found && Array.isArray(json.verses) && json.verses.length > 0) {
        setVerses(json.verses);
        setManualText(
          json.verses.map((v: VerseItem) => `${v.verse} ${v.content}`).join("\n")
        );
        setBibleSource(
          json.source === "supabase_db"
            ? "Supabase 캐시 DB"
            : "대한성서공회 개역개정(GAE)"
        );
        setBibleNotice("");
        setStatusMsg(
          `${json.parsed?.normalized ?? ref} · ${json.verses.length}절 조회 완료`
        );
      } else {
        setVerses([]);
        setBibleSource("수동 입력 필요");
        const noticeText =
          json.message || "자동 조회 결과가 없습니다. 아래 입력란에 본문을 직접 붙여넣어 주세요.";
        setBibleNotice(noticeText);
        setStatusMsg("성경 본문 수동 입력 대기");
      }
    } catch {
      setBibleNotice("성경 조회 중 연결이 지연되었습니다. 아래 입력란에 본문을 직접 붙여넣어 주세요.");
    }
  }, []);

  const loadBulletinPptData = useCallback(
    async (bulletin: BulletinItem) => {
      const p = bulletin.payload || {};
      const ref = p.scripture || "";
      setScriptureRef(ref);
      setPptxUrl(null);
      setOverrides(buildOverridesFromPayload(p));

      let activeRef = ref;
      try {
        const res = await fetch(`/api/bulletins/${bulletin.id}/ppt-data`);
        if (res.ok) {
          const json = await res.json();
          const freshBulletin: BulletinItem = json.bulletin ?? bulletin;
          const freshPayload = freshBulletin.payload || p;
          activeRef = freshPayload.scripture || ref;
          setScriptureRef(activeRef);
          setLyrics(json.lyrics ?? []);
          setPptxUrl(json.pptxUrl ?? null);

          const freshOverrides = buildOverridesFromPayload(freshPayload);
          const bulletinTs = freshBulletin.updated_at
            ? new Date(freshBulletin.updated_at).getTime()
            : 0;

          if (Array.isArray(json.overrides) && json.overrides.length > 0) {
            for (const ov of json.overrides as SlideOverride[]) {
              if (!ov.body || !ov.body.trim()) continue;
              const ovTs = ov.updated_at ? new Date(ov.updated_at).getTime() : 0;
              // Only apply manual override if it was saved AFTER the latest bulletin update
              if (bulletinTs === 0 || (ovTs > 0 && ovTs > bulletinTs)) {
                freshOverrides[ov.slide_key] = ov;
              }
            }
          }
          setOverrides(freshOverrides);
        }
      } catch {
        // ignore
      }

      if (activeRef) {
        await lookupBible(activeRef);
      } else {
        setStatusMsg(`${bulletin.service_date} 주보가 연동되었습니다.`);
      }
    },
    [lookupBible]
  );

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/bulletins");
      if (!res.ok) return;
      const json = await res.json();
      const list: BulletinItem[] = json.bulletins ?? [];
      setBulletins(list);
      const target = pickDefaultBulletin(list, initialIdParam);
      if (target) {
        setSelectedId(target.id);
        await loadBulletinPptData(target);
      } else {
        setStatusMsg("저장된 주보가 없습니다. 직접 입력하거나 주보를 먼저 저장해주세요.");
      }
    })();
  }, [initialIdParam, loadBulletinPptData]);

  async function handleSavePptData() {
    if (!selectedId) {
      setErrMsg("먼저 저장된 주보를 선택해주세요.");
      return false;
    }
    setBusy(true);
    setErrMsg("");
    try {
      const res = await fetch(`/api/bulletins/${selectedId}/ppt-data`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lyrics: lyrics.map((l, i) => ({ ...l, sort_order: i })),
          overrides: Object.values(overrides),
        }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setErrMsg(j.error || "PPT 편집 내용 저장 실패");
        return false;
      }
      setStatusMsg("PPT 편집 내용(찬양 가사·오버라이드)이 저장되었습니다.");
      return true;
    } finally {
      setBusy(false);
    }
  }

  async function handleGeneratePptx() {
    setBusy(true);
    setErrMsg("");
    setStatusMsg(
      "교회 원본 33슬라이드 템플릿에 이번 주 예배 내용을 조립 중... (약 5~10초 소요)"
    );
    try {
      if (selectedId) {
        await fetch(`/api/bulletins/${selectedId}/ppt-data`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            lyrics: lyrics.map((l, i) => ({ ...l, sort_order: i })),
            overrides: Object.values(overrides),
          }),
        });
      }

      const activeVerses =
        verses.length > 0 ? verses : parseManualVerses(manualText);

      const res = await fetch("/api/ppt/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bulletin_id: selectedId || null,
          bulletin: {
            service_date:
              selectedBulletin?.service_date ||
              new Date().toISOString().slice(0, 10),
            hymn: overrides.hymn.body,
            prayer: overrides.prayer.body,
            scripture: scriptureRef,
            sermon: overrides.sermon.body,
            offering_song: overrides.offering_song.body,
            announcements: overrides.announcements.enabled
              ? overrides.announcements.body
              : "",
          },
          verses: activeVerses,
          lyrics,
          overrides: Object.values(overrides),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setErrMsg(json.error || "PPTX 생성에 실패했습니다.");
        setStatusMsg("생성 오류");
        return;
      }

      setPptxUrl(json.download_url);
      setStatusMsg(
        `PPTX 생성 완료! 총 ${json.slide_count}슬라이드 (${(
          json.size_bytes /
          (1024 * 1024)
        ).toFixed(1)} MB) · Supabase 보관 완료`
      );
      if (json.download_url) {
        window.open(json.download_url, "_blank", "noopener,noreferrer");
      }
    } catch {
      setErrMsg("PPTX 생성 요청 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  const praiseSlides = lyrics
    .filter((l) => l.section === "praise")
    .reduce((sum, s) => sum + countBlocks(s.lyrics_raw), 0);
  const responseSlides = lyrics
    .filter((l) => l.section === "response")
    .reduce((sum, s) => sum + countBlocks(s.lyrics_raw), 0);
  const offeringSlides = lyrics
    .filter((l) => l.section === "offering")
    .reduce((sum, s) => sum + countBlocks(s.lyrics_raw), 0);
  const cleanOfferingSong = useMemo(
    () =>
      (overrides.offering_song.body || "")
        .replace(/\r\n/g, "\n")
        .split("\n")
        .filter((l) => l.trim() && !/^\(?\s*헌금\s*위원\s*[:：]/.test(l.trim()))
        .join(" ")
        .trim(),
    [overrides.offering_song.body]
  );
  const hasAutoOffering50 = useMemo(
    () =>
      offeringSlides === 0 &&
      cleanOfferingSong.replace(/\s+/g, "").includes("내게있는모든것을"),
    [offeringSlides, cleanOfferingSong]
  );
  const annSlides = overrides.announcements.enabled
    ? countBlocks(overrides.announcements.body)
    : 0;
  const scriptureSlides = useMemo(
    () => estimateScriptureSlides(verses),
    [verses]
  );
  const totalEstimatedSlides =
    29 +
    scriptureSlides +
    praiseSlides +
    responseSlides +
    offeringSlides +
    (hasAutoOffering50 ? 6 : 0) +
    annSlides;

  return (
    <div className="yeje-studio-theme">
      <div className="studio-container" style={{ display: "grid", gap: 18 }}>
        <header
          className="studio-card"
          style={{
            padding: "16px 20px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 className="studio-title" style={{ fontSize: 19 }}>
                예배 PPT 만들기
              </h1>
              {selectedBulletin && (
                <span
                  className={`studio-badge ${
                    selectedBulletin.status === "finalized"
                      ? "studio-badge-green"
                      : "studio-badge-cream"
                  }`}
                >
                  {selectedBulletin.status === "finalized" ? "최종 확정 주보 연동" : "초안 주보"}
                </span>
              )}
              {selectedBulletin?.last_editor_name && selectedBulletin?.updated_at && (
                <span style={{ fontSize: 12, color: "var(--muted)" }}>
                  마지막 수정: <strong style={{ color: "var(--ink)" }}>{selectedBulletin.last_editor_name}</strong> ·{" "}
                  {formatKstTimestamp(selectedBulletin.updated_at)}
                </span>
              )}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <select
                aria-label="연동할 주보 선택"
                className="studio-select"
                style={{ width: "auto", minWidth: 260, fontSize: 13 }}
                value={selectedId}
                onChange={async (e) => {
                  const id = e.target.value;
                  setSelectedId(id);
                  const found = bulletins.find((b) => b.id === id);
                  if (found) await loadBulletinPptData(found);
                }}
              >
                {bulletins.length === 0 ? (
                  <option value="">저장된 주보 없음 (직접 입력 모드)</option>
                ) : (
                  bulletins.map((b) => (
                    <option key={b.id} value={b.id}>
                      [{b.status === "finalized" ? "확정" : "초안"}] {b.service_date} ·{" "}
                      {b.payload?.sermon || "(제목 없음)"}
                    </option>
                  ))
                )}
              </select>
              <span style={{ fontSize: 12.5, color: "var(--muted)" }}>{statusMsg}</span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className="studio-btn"
              disabled={busy || !selectedId}
              onClick={handleSavePptData}
            >
              편집 저장
            </button>
            <button
              type="button"
              className="studio-btn studio-btn-primary"
              disabled={busy}
              onClick={handleGeneratePptx}
            >
              {busy ? "PPTX 생성 중..." : "PPTX 생성 & 다운로드"}
            </button>
            {pptxUrl && (
              <a
                href={pptxUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="studio-btn studio-btn-success"
                style={{ textDecoration: "none" }}
              >
                생성본 다시 받기 ↓
              </a>
            )}
          </div>
        </header>

        {errMsg && (
          <div className="studio-alert-err" role="alert">
            {errMsg}
          </div>
        )}

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.35fr) minmax(300px, 410px)",
            gap: 20,
            alignItems: "start",
          }}
        >
          {/* Left: 3-Tab Editor */}
          <section className="studio-card" style={{ display: "grid", gap: 16 }}>
            <div className="studio-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={tab === "scripture"}
                className={`studio-tab ${tab === "scripture" ? "active" : ""}`}
                onClick={() => setTab("scripture")}
              >
                1. 성경 본문 ({verses.length}절)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "lyrics"}
                className={`studio-tab ${tab === "lyrics" ? "active" : ""}`}
                onClick={() => setTab("lyrics")}
              >
                2. 찬양 콘티 & 가사 ({praiseSlides + responseSlides + offeringSlides}장)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "other"}
                className={`studio-tab ${tab === "other" ? "active" : ""}`}
                onClick={() => setTab("other")}
              >
                3. 기타 순서 확인
              </button>
            </div>

            {tab === "scripture" && (
              <div style={{ display: "grid", gap: 14 }}>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
                  <div className="studio-field" style={{ flex: 1, minWidth: 220 }}>
                    <label htmlFor="ppt-scripture-ref">성경 본문 구절 (개역개정)</label>
                    <input
                      id="ppt-scripture-ref"
                      className="studio-input"
                      value={scriptureRef}
                      onChange={(e) => setScriptureRef(e.target.value)}
                      placeholder="예: 사무엘상 18:1-9절 또는 신명기 16:13~15절"
                    />
                  </div>
                  <button
                    type="button"
                    className="studio-btn studio-btn-primary"
                    disabled={busy}
                    onClick={() => lookupBible(scriptureRef)}
                  >
                    개역개정 자동 조회
                  </button>
                </div>

                {bibleNotice && (
                  <div
                    role="status"
                    style={{
                      padding: "10px 14px",
                      borderRadius: 10,
                      background: "rgba(180, 128, 60, 0.12)",
                      border: "1px solid rgba(180, 128, 60, 0.35)",
                      color: "#6b4423",
                      fontSize: 13,
                    }}
                  >
                    {bibleNotice}
                  </div>
                )}

                {bibleSource && !bibleNotice && (
                  <div style={{ fontSize: 12.5, color: "#1f6b3a", fontWeight: 600 }}>
                    출처: {bibleSource} · 예상 성경 본문 슬라이드: {scriptureSlides}장 (원본 텍스트 박스 높이 기준 자동 분할 · 절 사이 빈 줄 포함)
                  </div>
                )}

                <div className="studio-field">
                  <label htmlFor="ppt-manual-verses">
                    조회된 본문 확인 / 직접 수정 (줄마다 `절번호 내용` 형식)
                  </label>
                  <textarea
                    id="ppt-manual-verses"
                    className="studio-textarea"
                    rows={12}
                    value={manualText}
                    onChange={(e) => {
                      setManualText(e.target.value);
                      setVerses(parseManualVerses(e.target.value));
                    }}
                    placeholder={"1 다윗이 사울에게 말하기를 마치매...\n2 그 날에 사울은..."}
                  />
                </div>
              </div>
            )}

            {tab === "lyrics" && (
              <div style={{ display: "grid", gap: 14 }}>
                {SECTION_META.map((sec) => {
                  const secSongs = lyrics
                    .map((item, idx) => ({ item, idx }))
                    .filter((x) => x.item.section === sec.id);

                  return (
                    <div key={sec.id} className="studio-subcard" style={{ display: "grid", gap: 10 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: 14 }}>{sec.label}</strong>
                          <div style={{ fontSize: 12, color: "var(--muted)" }}>{sec.hint}</div>
                        </div>
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm"
                          onClick={() =>
                            setLyrics((prev) => [
                              ...prev,
                              {
                                section: sec.id,
                                sort_order: prev.length,
                                song_title: "",
                                lyrics_raw: "",
                              },
                            ])
                          }
                        >
                          + 곡 추가
                        </button>
                      </div>

                      {secSongs.length === 0 ? (
                        <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}>
                          추가된 가사 없음 (원본 템플릿 유지)
                        </p>
                      ) : (
                        secSongs.map(({ item, idx }) => (
                          <div
                            key={idx}
                            style={{
                              padding: 12,
                              borderRadius: 10,
                              border: "1px solid var(--line)",
                              background: "rgba(18, 16, 15, 0.55)",
                              display: "grid",
                              gap: 8,
                            }}
                          >
                            <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                              <input
                                className="studio-input"
                                style={{ flex: 1 }}
                                value={item.song_title}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setLyrics((prev) =>
                                    prev.map((s, i) =>
                                      i === idx ? { ...s, song_title: val } : s
                                    )
                                  );
                                }}
                                placeholder="곡 제목 (예: 주 발 앞에 나 엎드려)"
                              />
                              <span className="studio-badge studio-badge-cream">
                                {countBlocks(item.lyrics_raw)}슬라이드
                              </span>
                              <button
                                type="button"
                                className="studio-btn studio-btn-sm studio-btn-danger"
                                onClick={() =>
                                  setLyrics((prev) => prev.filter((_, i) => i !== idx))
                                }
                              >
                                삭제
                              </button>
                            </div>
                            <textarea
                              className="studio-textarea"
                              rows={5}
                              value={item.lyrics_raw}
                              onChange={(e) => {
                                const val = e.target.value;
                                setLyrics((prev) =>
                                  prev.map((s, i) =>
                                    i === idx ? { ...s, lyrics_raw: val } : s
                                  )
                                );
                              }}
                              placeholder={
                                "1절 가사 줄 1\n1절 가사 줄 2\n\n(빈 줄로 다음 슬라이드 구분)\n후렴 가사..."
                              }
                            />
                          </div>
                        ))
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {tab === "other" && (
              <div style={{ display: "grid", gap: 12 }}>
                {selectedBulletin && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      flexWrap: "wrap",
                    }}
                  >
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>
                      주보 원문에서 자동으로 가져온 항목입니다. 필요 시 직접 수정할 수 있습니다.
                    </span>
                    <button
                      type="button"
                      className="studio-btn studio-btn-sm"
                      disabled={busy}
                      onClick={async () => {
                        const p = selectedBulletin.payload || {};
                        setOverrides(buildOverridesFromPayload(p));
                        const nextRef = p.scripture || "";
                        setScriptureRef(nextRef);
                        if (nextRef) {
                          await lookupBible(nextRef);
                        }
                        setStatusMsg(`${selectedBulletin.service_date} 주보 원문으로 다시 불러왔습니다.`);
                      }}
                    >
                      주보 내용으로 다시 불러오기
                    </button>
                  </div>
                )}
                <div className="studio-field">
                  <label>Slide 16 · 찬송가 (Hymn)</label>
                  <input
                    className="studio-input"
                    value={overrides.hymn.body}
                    onChange={(e) =>
                      setOverrides((p) => ({
                        ...p,
                        hymn: { ...p.hymn, body: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="studio-field">
                  <label>Slide 17 · 대표기도 (Prayer)</label>
                  <input
                    className="studio-input"
                    value={overrides.prayer.body}
                    onChange={(e) =>
                      setOverrides((p) => ({
                        ...p,
                        prayer: { ...p.prayer, body: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="studio-field">
                  <label>Slide 23 · 말씀 / 설교 제목 (Sermon)</label>
                  <input
                    className="studio-input"
                    value={overrides.sermon.body}
                    onChange={(e) =>
                      setOverrides((p) => ({
                        ...p,
                        sermon: { ...p.sermon, body: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="studio-field">
                  <label>Slide 26 · 헌금찬양 (Offering)</label>
                  <input
                    className="studio-input"
                    value={overrides.offering_song.body}
                    onChange={(e) =>
                      setOverrides((p) => ({
                        ...p,
                        offering_song: { ...p.offering_song, body: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="studio-field">
                  <label>
                    <span>Slide 25 뒤 · 교회 소식 슬라이드</span>
                    <span
                      style={{
                        fontWeight: 400,
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={overrides.announcements.enabled}
                        onChange={(e) =>
                          setOverrides((p) => ({
                            ...p,
                            announcements: {
                              ...p.announcements,
                              enabled: e.target.checked,
                            },
                          }))
                        }
                      />
                      소식 슬라이드 삽입
                    </span>
                  </label>
                  <textarea
                    className="studio-textarea"
                    rows={4}
                    value={overrides.announcements.body}
                    onChange={(e) =>
                      setOverrides((p) => ({
                        ...p,
                        announcements: { ...p.announcements, body: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            )}
          </section>

          {/* Right: Slide Outline Summary */}
          <aside className="studio-card" style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>예배 슬라이드 구성</h2>
              <span className="studio-badge studio-badge-green">
                총 {totalEstimatedSlides}장
              </span>
            </div>
            <p className="studio-subtitle" style={{ marginTop: 0 }}>
              교회 원본 33슬라이드 디자인(배경·로고·사도신경·주기도문·축도)을 100% 유지하며 매주 바뀌는 슬라이드만 업데이트합니다.
            </p>

            <ol
              style={{
                margin: 0,
                paddingLeft: 18,
                fontSize: 13,
                display: "grid",
                gap: 7,
                color: "var(--muted)",
              }}
            >
              <li>
                <strong style={{ color: "var(--ink)" }}>주일예배 표지</strong> (고정 1장)
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>찬양 (Worship Praise)</strong> (고정 1장
                {praiseSlides > 0 ? ` + 가사 ${praiseSlides}장` : ""})
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>신앙고백 · 사도신경</strong> (고정 13장)
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>찬송가 (Hymn)</strong> →{" "}
                <span style={{ color: "var(--accent)" }}>
                  {overrides.hymn.body || "(원본 유지)"}
                </span>
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>대표기도 (Prayer)</strong> →{" "}
                <span style={{ color: "var(--accent)" }}>
                  {overrides.prayer.body || "(원본 유지)"}
                </span>
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>성경봉독 표지</strong> →{" "}
                <span style={{ color: "var(--accent)" }}>
                  {scriptureRef || "(원본 유지)"}
                </span>
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>성경 본문</strong> →{" "}
                <span style={{ color: "#1f6b3a", fontWeight: 600 }}>
                  {scriptureSlides}장 자동 분할 (높이 맞춤 · 절 사이 빈 줄)
                </span>
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>말씀 (Sermon)</strong> →{" "}
                <span style={{ color: "var(--accent)" }}>
                  {overrides.sermon.body || "(원본 유지)"}
                </span>
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>설교 후 / 결단찬양</strong>
                {selectedBulletin?.payload?.response_song ? (
                  <>
                    {" "}
                    →{" "}
                    <span style={{ color: "var(--accent)" }}>
                      {selectedBulletin.payload.response_song}
                    </span>
                  </>
                ) : null}{" "}
                (배경 1장{responseSlides > 0 ? ` + 가사 ${responseSlides}장` : ""})
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>교회 소식</strong> (표지 1장
                {annSlides > 0 ? ` + 소식 ${annSlides}장` : ""})
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>헌금 (Offering)</strong> →{" "}
                <span style={{ color: "var(--accent)" }}>
                  {cleanOfferingSong || "(원본 유지)"}
                </span>
                {offeringSlides > 0
                  ? ` (+ 가사 ${offeringSlides}장)`
                  : hasAutoOffering50
                  ? " (+ 악보 6장 자동 삽입)"
                  : ""}
              </li>
              <li>
                <strong style={{ color: "var(--ink)" }}>
                  2026 표어 · 주기도문 · 축도 · 기도
                </strong>{" "}
                (고정 6장)
              </li>
            </ol>
          </aside>
        </div>
      </div>
    </div>
  );
}
