"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import "@/styles/studio-theme.css";
import type { UserProfile } from "@/lib/auth";
import { canAccessWorshipStudio } from "@/lib/roles";
import { formatKstTimestamp, upcomingSunday } from "@/lib/prayer-schedule";
import { ScripturePicker } from "@/components/ScripturePicker";

export type OrderItem = string | { label: string; text: string };
export type BulletinStyle = "default" | "classic" | "minimal" | "split";

export interface RotationTableRow {
  date: string;
  prayer: string;
  offering: string;
}

export interface BulletinPayload {
  reference_date?: string;
  service_date: string;
  service_title: string;
  creed: string;
  hymn: string;
  prayer: string;
  scripture: string;
  preacher: string;
  sermon: string;
  response_song: string;
  offering_song: string;
  offering_member: string;
  announcements: string;
  benediction: string;
  prayer_upcoming_text?: string;
  offering_schedule_text?: string;
  rotation_table?: RotationTableRow[];
  rotation_month_label?: string;
  offering_info: string;
  order: OrderItem[];
  layout: {
    margin_x: number;
    block_height: number | null;
    font_size: number;
    style: BulletinStyle;
  };
}

interface SavedBulletin {
  id: string;
  service_date: string;
  status: "draft" | "finalized";
  style: BulletinStyle;
  payload: BulletinPayload;
  pdf_path: string | null;
  pptx_path: string | null;
  last_editor_name: string;
  finalized_at: string | null;
  updated_at: string;
}

const ORDER_LABELS: Record<string, string> = {
  creed: "사도신경",
  hymn: "찬양",
  prayer: "대표기도",
  scripture: "말씀",
  sermon: "설교",
  response_song: "결단찬양",
  offering_song: "헌금찬양",
  announcements: "교회소식",
  benediction: "헌금기도 및 축도",
};

const ALL_DEFAULT_KEYS = Object.keys(ORDER_LABELS);

const STYLES: Array<{ id: BulletinStyle; label: string }> = [
  { id: "minimal", label: "미니멀" },
  { id: "default", label: "기본" },
  { id: "classic", label: "클래식" },
  { id: "split", label: "분할형" },
];

function upcomingSundayKL(): string {
  const nowUtc = new Date();
  const kl = new Date(nowUtc.getTime() + 8 * 60 * 60 * 1000);
  const d = new Date(Date.UTC(kl.getUTCFullYear(), kl.getUTCMonth(), kl.getUTCDate()));
  d.setUTCDate(d.getUTCDate() + ((7 - d.getUTCDay()) % 7));
  return d.toISOString().slice(0, 10);
}

function stripOfferingMemberLine(existing: string): string {
  return existing
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((l) => !/^\(?\s*헌금\s*위원\s*[:：]/.test(l.trim()))
    .join("\n")
    .trim();
}

function handleMultilineKeyDown(
  e: React.KeyboardEvent<HTMLTextAreaElement>,
  currentValue: string,
  onChangeValue: (next: string) => void
) {
  if (e.key === "Enter" && (e.altKey || e.shiftKey)) {
    e.preventDefault();
    const target = e.currentTarget;
    const start = target.selectionStart ?? currentValue.length;
    const end = target.selectionEnd ?? currentValue.length;
    const next = currentValue.slice(0, start) + "\n" + currentValue.slice(end);
    onChangeValue(next);
    window.requestAnimationFrame(() => {
      target.selectionStart = start + 1;
      target.selectionEnd = start + 1;
    });
  }
}

function makeDefaultPayload(
  overrides?: Partial<BulletinPayload>,
  lockedStyle: BulletinStyle = "minimal"
): BulletinPayload {
  const cleanOverrides = overrides ? { ...overrides } : undefined;
  if (cleanOverrides && "default_style" in cleanOverrides) {
    delete (cleanOverrides as Record<string, unknown>).default_style;
  }
  const baseLayout = {
    margin_x: 11,
    block_height: null as number | null,
    font_size: 10,
    ...(cleanOverrides?.layout ?? {}),
    style: lockedStyle,
  };
  return {
    service_date: upcomingSundayKL(),
    service_title: "주 일 예 배",
    creed: "다함께",
    hymn: "559장 사철에 봄바람 불어잇고",
    prayer: "이종성 장로",
    scripture: "신명기 16:13~15절",
    preacher: "신명규 목사",
    sermon: "감사의 기준",
    response_song: "날 구원 하신 주 감사",
    offering_song: "나의 모습 나의 소유",
    offering_member: "",
    announcements: "",
    benediction: "신명규 목사",
    offering_info:
      "• CIMB : JONG SUNG YI / 800 7075 247  |  • 카카오뱅크 : 3333-08-2367968 (예금주 : 이수만)",
    order: [...ALL_DEFAULT_KEYS],
    ...cleanOverrides,
    layout: baseLayout,
  };
}

export function BulletinStudio({
  profile,
  initialDefaults,
  defaultStyle = "minimal",
}: {
  profile: UserProfile;
  initialDefaults?: Partial<BulletinPayload>;
  defaultStyle?: BulletinStyle;
}) {
  const router = useRouter();
  const [data, setData] = useState<BulletinPayload>(() =>
    makeDefaultPayload(initialDefaults, defaultStyle)
  );
  const [tab, setTab] = useState<"weekly" | "order" | "settings" | "archive">("weekly");
  const [pasteText, setPasteText] = useState("");
  const [pasteResult, setPasteResult] = useState("");
  const [svg, setSvg] = useState<string>("");
  const [meta, setMeta] = useState<Record<string, unknown> | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState("입력을 마친 뒤 OK · 미리보기를 눌러주세요.");
  const [errorMsg, setErrorMsg] = useState("");
  const [savedList, setSavedList] = useState<SavedBulletin[]>([]);
  const [currentSavedId, setCurrentSavedId] = useState<string | null>(null);
  const [currentStatus, setCurrentStatus] = useState<"draft" | "finalized">("draft");
  const [lastEditorName, setLastEditorName] = useState<string>("");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string>("");
  const [saveModalMode, setSaveModalMode] = useState<"draft" | "finalized" | null>(null);
  const [editorNameInput, setEditorNameInput] = useState<string>("");
  const [archiveYearFilter, setArchiveYearFilter] = useState<string>("all");
  const [archiveStatusFilter, setArchiveStatusFilter] = useState<"all" | "finalized">("all");
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const didAutoLoadRef = useRef(false);

  const loadArchive = useCallback(async (): Promise<SavedBulletin[]> => {
    try {
      const res = await fetch("/api/bulletins");
      if (res.ok) {
        const json = await res.json();
        const list: SavedBulletin[] = json.bulletins ?? [];
        setSavedList(list);
        return list;
      }
    } catch {
      // ignore
    }
    return [];
  }, []);

  const fetchRotationForDate = useCallback(async (dateStr: string) => {
    const queryDate = dateStr || upcomingSunday();
    try {
      const res = await fetch(
        `/api/prayer/next?date=${encodeURIComponent(queryDate)}`
      );
      if (!res.ok) return null;
      const json = await res.json();
      const prayerUpcomingList: Array<{ label: string; name: string }> = Array.isArray(
        json.prayer_upcoming
      )
        ? json.prayer_upcoming
        : [];
      const offeringSchedList: Array<{ label: string; name: string }> = Array.isArray(
        json.offering_schedule
      )
        ? json.offering_schedule
        : [];
      const tableList: RotationTableRow[] = Array.isArray(json.rotation_table)
        ? json.rotation_table.map(
            (row: { label?: string; date?: string; prayer?: string; offering?: string }) => ({
              date: String(row.label || row.date || ""),
              prayer: String(row.prayer || ""),
              offering: String(row.offering || ""),
            })
          )
        : [];
      return {
        service_date: String(json.service_date || queryDate),
        prayer_name: String(json.prayer_name || ""),
        offering_name: String(json.offering_name || ""),
        prayer_upcoming_text: prayerUpcomingList
          .map((item) => `${item.label} ${item.name}`)
          .join("  ·  "),
        offering_schedule_text: offeringSchedList
          .map((item) => `${item.label} ${item.name}`)
          .join("  ·  "),
        rotation_table: tableList,
        rotation_month_label: String(json.rotation_month_label || ""),
      };
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const remembered = window.localStorage.getItem("yeje-last-editor") || "";
        if (remembered) setEditorNameInput(remembered);
      } catch {
        // ignore
      }
      const list = await loadArchive();
      let basePayload = makeDefaultPayload(initialDefaults, defaultStyle);
      if (!didAutoLoadRef.current && list.length > 0) {
        didAutoLoadRef.current = true;
        const latest = list[0];
        basePayload = makeDefaultPayload(latest.payload, defaultStyle);
        setCurrentSavedId(latest.id);
        setCurrentStatus(latest.status);
        setLastEditorName(latest.last_editor_name || "");
        setLastUpdatedAt(latest.updated_at || "");
      }
      // Auto-hydrate offering_member & monthly 3-column rotation_table if blank
      if (
        !basePayload.offering_member ||
        !basePayload.rotation_table ||
        basePayload.rotation_table.length === 0
      ) {
        const rot = await fetchRotationForDate(basePayload.service_date);
        if (rot) {
          basePayload = {
            ...basePayload,
            offering_member: basePayload.offering_member || rot.offering_name,
            prayer_upcoming_text:
              basePayload.prayer_upcoming_text || rot.prayer_upcoming_text,
            offering_schedule_text:
              basePayload.offering_schedule_text || rot.offering_schedule_text,
            rotation_table:
              basePayload.rotation_table && basePayload.rotation_table.length > 0
                ? basePayload.rotation_table
                : rot.rotation_table,
            rotation_month_label:
              basePayload.rotation_month_label || rot.rotation_month_label,
          };
        }
      }
      setData(basePayload);
    })();
  }, [loadArchive, fetchRotationForDate, initialDefaults, defaultStyle]);

  const ensureRotationHydrated = useCallback(
    async (payload: BulletinPayload): Promise<BulletinPayload> => {
      if (
        payload.offering_member &&
        payload.rotation_table &&
        payload.rotation_table.length > 0
      ) {
        return payload;
      }
      const rot = await fetchRotationForDate(payload.service_date);
      if (!rot) return payload;
      const hydrated: BulletinPayload = {
        ...payload,
        offering_member: payload.offering_member || rot.offering_name,
        prayer_upcoming_text:
          payload.prayer_upcoming_text || rot.prayer_upcoming_text,
        offering_schedule_text:
          payload.offering_schedule_text || rot.offering_schedule_text,
        rotation_table:
          payload.rotation_table && payload.rotation_table.length > 0
            ? payload.rotation_table
            : rot.rotation_table,
        rotation_month_label:
          payload.rotation_month_label || rot.rotation_month_label,
      };
      setData(hydrated);
      return hydrated;
    },
    [fetchRotationForDate]
  );

  const requestRender = useCallback(
    async (payload: BulletinPayload) => {
      setBusy(true);
      setErrorMsg("");
      setStatusMsg("Python 엔진으로 미리보기 계산 중...");
      try {
        const hydrated = await ensureRotationHydrated(payload);
        const effectivePayload: BulletinPayload = {
          ...hydrated,
          layout: { ...hydrated.layout, style: defaultStyle },
        };
        const res = await fetch("/api/bulletin/render", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(effectivePayload),
        });
        const json = await res.json();
        if (!res.ok) {
          setErrorMsg(json.error || "미리보기 생성에 실패했습니다.");
          setStatusMsg("입력 내용을 확인해주세요.");
          return;
        }
        setSvg(json.svg);
        setMeta(json.meta);
        setStatusMsg(
          `미리보기 완료 · ${effectivePayload.service_date} (${
            STYLES.find((s) => s.id === effectivePayload.layout.style)?.label ??
            effectivePayload.layout.style
          })`
        );
      } catch {
        setErrorMsg("주보 엔진 연결에 실패했습니다.");
        setStatusMsg("연결 오류");
      } finally {
        setBusy(false);
      }
    },
    [ensureRotationHydrated, defaultStyle]
  );

  async function handleParseMessage() {
    if (!pasteText.trim()) {
      setPasteResult("붙여넣을 메시지를 먼저 입력해주세요.");
      return;
    }
    setErrorMsg("");
    setPasteResult("메시지 분석 중...");
    try {
      const res = await fetch("/api/bulletin/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: pasteText }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPasteResult(json.error || "메시지 분석에 실패했습니다.");
        return;
      }
      const fields = json.fields ?? {};
      const keys = Object.keys(fields);
      if (keys.length === 0) {
        setPasteResult("인식된 항목이 없습니다. '제목: ...', '본문: ...' 형식을 확인해주세요.");
        return;
      }
      setData((prev) => ({ ...prev, ...fields }));
      const parts = [`${keys.length}개 항목 자동 채움`];
      if (json.ignored?.length) parts.push(`참고 제외: ${json.ignored.join(", ")}`);
      if (json.unknown?.length) parts.push(`미인식 ${json.unknown.length}줄`);
      setPasteResult(parts.join(" · "));
    } catch {
      setPasteResult("메시지 분석 요청 중 오류가 발생했습니다.");
    }
  }

  async function handleFetchNextPrayer() {
    setErrorMsg("");
    const queryDate = data.service_date || upcomingSunday();
    try {
      const rot = await fetchRotationForDate(queryDate);
      if (!rot) {
        setErrorMsg("대표기도·헌금위원 정보를 불러오지 못했습니다.");
        return;
      }
      if (!rot.prayer_name && !rot.offering_name) {
        setStatusMsg("등록된 대표기도/헌금위원 명단이 없습니다. '대표기도/헌금위원'에서 명단을 추가해주세요.");
        return;
      }

      const nextData: BulletinPayload = {
        ...data,
        prayer: rot.prayer_name || data.prayer,
        offering_song: stripOfferingMemberLine(data.offering_song),
        offering_member: rot.offering_name || data.offering_member,
        prayer_upcoming_text: rot.prayer_upcoming_text || data.prayer_upcoming_text,
        offering_schedule_text: rot.offering_schedule_text || data.offering_schedule_text,
        rotation_table: rot.rotation_table,
        rotation_month_label: rot.rotation_month_label,
      };
      setData(nextData);
      const summaryParts: string[] = [];
      if (rot.prayer_name) summaryParts.push(`대표기도 '${rot.prayer_name}'`);
      if (rot.offering_name) summaryParts.push(`헌금위원 '${rot.offering_name}'`);
      const monthDesc = rot.rotation_month_label
        ? `${rot.rotation_month_label} 전체 ${rot.rotation_table.length}주 표`
        : `월간 ${rot.rotation_table.length}주 표`;
      setStatusMsg(`${rot.service_date} 주일 ${summaryParts.join(" · ")} (${monthDesc}) 불러옴`);
      await requestRender(nextData);
    } catch {
      setErrorMsg("대표기도·헌금위원 조회 중 오류가 발생했습니다.");
    }
  }

  function openSaveModal(mode: "draft" | "finalized") {
    try {
      const remembered = window.localStorage.getItem("yeje-last-editor") || "";
      if (remembered && !editorNameInput) setEditorNameInput(remembered);
    } catch {
      // ignore
    }
    setSaveModalMode(mode);
  }

  async function handleSaveToDb(
    targetStatus: "draft" | "finalized" = "draft",
    explicitEditorName?: string,
    autoArchivePdf = false
  ) {
    setBusy(true);
    setErrorMsg("");
    const editorName = (
      explicitEditorName ??
      editorNameInput ??
      lastEditorName ??
      profile.display_name
    ).trim();
    if (editorName) {
      try {
        window.localStorage.setItem("yeje-last-editor", editorName);
      } catch {
        // ignore
      }
    }
    try {
      const res = await fetch("/api/bulletins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_date: data.service_date,
          status: targetStatus,
          last_editor_name: editorName,
          payload: data,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "저장에 실패했습니다.");
        return null;
      }
      const saved: SavedBulletin = json.bulletin;
      setCurrentSavedId(saved.id);
      setCurrentStatus(saved.status);
      setLastEditorName(saved.last_editor_name || editorName);
      setLastUpdatedAt(saved.updated_at || new Date().toISOString());

      // On finalization, automatically generate and archive PDF to Supabase Storage
      if (autoArchivePdf && saved.id) {
        try {
          const pdfRes = await fetch("/api/bulletin/pdf", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          });
          if (pdfRes.ok) {
            const pdfBlob = await pdfRes.blob();
            await fetch(`/api/bulletins/${saved.id}/pdf`, {
              method: "POST",
              headers: { "Content-Type": "application/pdf" },
              body: pdfBlob,
            });
          }
        } catch {
          // Non-fatal: bulletin row is already saved
        }
      }

      setStatusMsg(
        targetStatus === "finalized"
          ? `${saved.service_date} 주보가 최종 확정 및 PDF 보관되었습니다. (/ppt 자동 연동)`
          : `${saved.service_date} 주보 초안이 저장되었습니다.`
      );
      await loadArchive();
      return saved;
    } catch {
      setErrorMsg("저장 중 네트워크 오류가 발생했습니다.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function handleDownloadPdf() {
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("한글 폰트 임베딩 A4 PDF 생성 중...");
    try {
      const hydrated = await ensureRotationHydrated(data);
      const effectivePayload: BulletinPayload = {
        ...hydrated,
        layout: { ...hydrated.layout, style: defaultStyle },
      };
      const res = await fetch("/api/bulletin/pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(effectivePayload),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        setErrorMsg(json.error || "PDF 생성에 실패했습니다.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `yeje-${data.service_date}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      // Save bulletin row and archive PDF to Supabase Storage
      const saved = await handleSaveToDb(currentStatus === "finalized" && profile.role === "admin" ? "finalized" : "draft");
      if (saved?.id) {
        await fetch(`/api/bulletins/${saved.id}/pdf`, {
          method: "POST",
          headers: { "Content-Type": "application/pdf" },
          body: blob,
        });
        await loadArchive();
      }
      setStatusMsg(`yeje-${data.service_date}.pdf 다운로드 및 클라우드 보관 완료`);
    } catch {
      setErrorMsg("PDF 다운로드 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSaved(id: string) {
    if (profile.role !== "admin") return;
    if (!window.confirm("이 주차 주보와 저장된 PDF를 삭제할까요?")) return;
    const res = await fetch(`/api/bulletins/${id}`, { method: "DELETE" });
    if (res.ok) {
      if (currentSavedId === id) setCurrentSavedId(null);
      await loadArchive();
      setStatusMsg("주보가 삭제되었습니다.");
    } else {
      const json = await res.json().catch(() => ({}));
      setErrorMsg(json.error || "삭제에 실패했습니다.");
    }
  }

  function moveOrder(from: number, to: number) {
    if (to < 0 || to >= data.order.length || from === to) return;
    setData((prev) => {
      const next = [...prev.order];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return { ...prev, order: next };
    });
  }

  function removeOrder(index: number) {
    if (data.order.length <= 1) {
      setErrorMsg("진행 순서는 최소 1개 이상 남겨야 합니다.");
      return;
    }
    setData((prev) => ({
      ...prev,
      order: prev.order.filter((_, i) => i !== index),
    }));
  }

  function addCustomItem() {
    if (data.order.length >= 29) {
      setErrorMsg("순서는 최대 29개까지 추가할 수 있습니다.");
      return;
    }
    setData((prev) => ({
      ...prev,
      order: [...prev.order, { label: "특별순서", text: "" }],
    }));
    setTab("order");
  }

  const deletedDefaultKeys = ALL_DEFAULT_KEYS.filter(
    (k) => !data.order.includes(k)
  );

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const item of savedList) {
      if (item.service_date && item.service_date.length >= 4) {
        years.add(item.service_date.slice(0, 4));
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [savedList]);

  const filteredSavedList = useMemo(() => {
    return savedList.filter((item) => {
      if (
        archiveYearFilter !== "all" &&
        !item.service_date.startsWith(archiveYearFilter)
      ) {
        return false;
      }
      if (archiveStatusFilter === "finalized" && item.status !== "finalized") {
        return false;
      }
      return true;
    });
  }, [savedList, archiveYearFilter, archiveStatusFilter]);

  const finalizedFilteredCount = useMemo(
    () => filteredSavedList.filter((i) => i.status === "finalized").length,
    [filteredSavedList]
  );

  return (
    <div className="yeje-studio-theme">
      <header className="studio-topbar">
        <div className="studio-brand">
          YEJE<span>주보 만들기</span>
        </div>
        <span className="studio-connection" role="status">
          <span
            className={`studio-badge ${
              currentStatus === "finalized"
                ? "studio-badge-finalized"
                : "studio-badge-draft"
            }`}
          >
            {currentStatus === "finalized" ? "최종 확정" : "초안"}
          </span>
          {lastEditorName && lastUpdatedAt ? (
            <span>
              마지막 수정: <strong style={{ color: "var(--ink)" }}>{lastEditorName}</strong> ·{" "}
              {formatKstTimestamp(lastUpdatedAt)}
            </span>
          ) : (
            <span>Python 연결됨</span>
          )}
        </span>
        <div className="studio-header-actions">
          <button
            type="button"
            className="studio-btn-primary"
            disabled={busy}
            onClick={() => requestRender(data)}
          >
            OK · 미리보기
          </button>
          <button
            type="button"
            className="studio-btn"
            disabled={busy}
            onClick={handleDownloadPdf}
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5" />
            </svg>
            PDF 다운로드
          </button>
          <button
            type="button"
            className="studio-btn"
            disabled={busy}
            onClick={() => openSaveModal("draft")}
          >
            저장
          </button>
          {canAccessWorshipStudio(profile.role) && (
            <button
              type="button"
              className="studio-btn studio-btn-success"
              disabled={busy}
              onClick={() => openSaveModal("finalized")}
            >
              최종 확정
            </button>
          )}
          <button
            type="button"
            className="studio-btn"
            disabled={busy}
            onClick={() => {
              router.push(currentSavedId ? `/ppt?bulletinId=${currentSavedId}` : "/ppt");
            }}
          >
            PPT 만들기 →
          </button>
        </div>
      </header>

      <div className="studio-workspace">
        {/* Left: Editor */}
        <section className="studio-editor" aria-label="주보 편집기">
          <h1>주보 편집</h1>
          <p className="studio-editor-sub">
            이번 주 예배 내용을 작성하고 순서를 정리하세요.
          </p>

          <div className="studio-date-panel">
            <label
              htmlFor="service-date"
              style={{ fontSize: 12, fontWeight: 700, display: "block" }}
            >
              예배 날짜
            </label>
            <div className="studio-date-row">
              <input
                id="service-date"
                type="date"
                value={data.service_date}
                onChange={(e) =>
                  setData((prev) => ({ ...prev, service_date: e.target.value }))
                }
              />
              <button
                type="button"
                className="studio-text-btn"
                onClick={() =>
                  setData((prev) => ({
                    ...prev,
                    service_date: upcomingSundayKL(),
                  }))
                }
              >
                오는 일요일
              </button>
            </div>
            <p className="studio-date-note">
              자동 · 말레이시아 날짜 기준으로 다가오는 일요일을 선택합니다.
            </p>
          </div>

          <div className="studio-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "weekly"}
              className={`studio-tab ${tab === "weekly" ? "active" : ""}`}
              onClick={() => setTab("weekly")}
            >
              이번 주 내용
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "order"}
              className={`studio-tab ${tab === "order" ? "active" : ""}`}
              onClick={() => setTab("order")}
            >
              진행 순서
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "settings"}
              className={`studio-tab ${tab === "settings" ? "active" : ""}`}
              onClick={() => setTab("settings")}
            >
              기본·인쇄
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "archive"}
              className={`studio-tab ${tab === "archive" ? "active" : ""}`}
              onClick={() => setTab("archive")}
            >
              저장 ({savedList.length})
            </button>
          </div>

          {tab === "weekly" && (
            <div>
              <details className="studio-paste-box" open>
                <summary>받은 메시지 붙여넣기 (자동 채우기)</summary>
                <textarea
                  rows={4}
                  maxLength={4000}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder={
                    "제목: ...\n본문: ...\n참고 구절: ... 처럼 받은 메시지를 통째로 붙여넣으세요."
                  }
                />
                <div className="studio-paste-actions">
                  <button
                    type="button"
                    className="studio-btn studio-btn-sm"
                    onClick={handleParseMessage}
                  >
                    보내기 · 칸에 채우기
                  </button>
                  <button
                    type="button"
                    className="studio-text-btn"
                    onClick={() => {
                      setPasteText("");
                      setPasteResult("");
                    }}
                  >
                    지우기
                  </button>
                </div>
                {pasteResult && (
                  <p className="studio-paste-result">{pasteResult}</p>
                )}
              </details>

              <div className="studio-field">
                <label htmlFor="hymn">
                  <span>찬양</span>
                  <small style={{ color: "var(--muted)", fontWeight: 400 }}>
                    Alt+Enter / Shift+Enter 줄바꿈
                  </small>
                </label>
                <textarea
                  id="hymn"
                  rows={Math.max(1, data.hymn.split("\n").length)}
                  maxLength={250}
                  value={data.hymn}
                  onKeyDown={(e) =>
                    handleMultilineKeyDown(e, data.hymn, (next) =>
                      setData((p) => ({ ...p, hymn: next }))
                    )
                  }
                  onChange={(e) =>
                    setData((p) => ({ ...p, hymn: e.target.value }))
                  }
                  style={{ minHeight: 38, resize: "vertical" }}
                />
              </div>

              <div className="studio-field-pair">
                <div className="studio-field">
                  <label htmlFor="prayer">
                    <span>
                      대표기도 <small>선택</small>
                    </span>
                    <button
                      type="button"
                      className="studio-text-btn"
                      style={{ fontSize: 11, padding: 0 }}
                      onClick={() => handleFetchNextPrayer()}
                      title="이번 주 대표기도와 헌금위원을 한 번에 불러옵니다"
                    >
                      이번주 대표기도·헌금위원 불러오기
                    </button>
                  </label>
                  <textarea
                    id="prayer"
                    rows={Math.max(1, data.prayer.split("\n").length)}
                    maxLength={200}
                    value={data.prayer}
                    onKeyDown={(e) =>
                      handleMultilineKeyDown(e, data.prayer, (next) =>
                        setData((p) => ({ ...p, prayer: next }))
                      )
                    }
                    onChange={(e) =>
                      setData((p) => ({ ...p, prayer: e.target.value }))
                    }
                    style={{ minHeight: 38, resize: "vertical" }}
                  />
                </div>
                <div className="studio-field">
                  <label htmlFor="preacher">
                    <span>
                      설교자 <small>필수</small>
                    </span>
                  </label>
                  <input
                    id="preacher"
                    maxLength={150}
                    value={data.preacher}
                    onChange={(e) =>
                      setData((p) => ({ ...p, preacher: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="studio-field">
                <label htmlFor="scripture">
                  <span>
                    말씀 <small>필수</small>
                  </span>
                </label>
                <textarea
                  id="scripture"
                  rows={Math.max(1, data.scripture.split("\n").length)}
                  maxLength={250}
                  value={data.scripture}
                  onKeyDown={(e) =>
                    handleMultilineKeyDown(e, data.scripture, (next) =>
                      setData((p) => ({ ...p, scripture: next }))
                    )
                  }
                  onChange={(e) =>
                    setData((p) => ({ ...p, scripture: e.target.value }))
                  }
                  style={{ minHeight: 38, resize: "vertical" }}
                />
                <ScripturePicker
                  onApply={(refStr, mode) =>
                    setData((p) => ({
                      ...p,
                      scripture:
                        mode === "append" && p.scripture.trim()
                          ? `${p.scripture.trim()}, ${refStr}`
                          : refStr,
                    }))
                  }
                />
              </div>

              <div className="studio-field">
                <label htmlFor="sermon">
                  <span>
                    설교 제목 <small>필수</small>
                  </span>
                </label>
                <textarea
                  id="sermon"
                  rows={Math.max(1, data.sermon.split("\n").length)}
                  maxLength={250}
                  value={data.sermon}
                  onKeyDown={(e) =>
                    handleMultilineKeyDown(e, data.sermon, (next) =>
                      setData((p) => ({ ...p, sermon: next }))
                    )
                  }
                  onChange={(e) =>
                    setData((p) => ({ ...p, sermon: e.target.value }))
                  }
                  style={{ minHeight: 38, resize: "vertical" }}
                />
              </div>

              <div className="studio-field-pair">
                <div className="studio-field">
                  <label htmlFor="response_song">결단찬양</label>
                  <textarea
                    id="response_song"
                    rows={Math.max(1, data.response_song.split("\n").length)}
                    maxLength={250}
                    value={data.response_song}
                    onKeyDown={(e) =>
                      handleMultilineKeyDown(e, data.response_song, (next) =>
                        setData((p) => ({ ...p, response_song: next }))
                      )
                    }
                    onChange={(e) =>
                      setData((p) => ({ ...p, response_song: e.target.value }))
                    }
                    style={{ minHeight: 38, resize: "vertical" }}
                  />
                </div>
                <div className="studio-field">
                  <label htmlFor="offering_song">헌금찬양</label>
                  <textarea
                    id="offering_song"
                    rows={Math.max(1, data.offering_song.split("\n").length)}
                    maxLength={250}
                    value={data.offering_song}
                    onKeyDown={(e) =>
                      handleMultilineKeyDown(e, data.offering_song, (next) =>
                        setData((p) => ({ ...p, offering_song: next }))
                      )
                    }
                    onChange={(e) =>
                      setData((p) => ({ ...p, offering_song: e.target.value }))
                    }
                    style={{ minHeight: 38, resize: "vertical" }}
                  />
                </div>
              </div>

              <div className="studio-field">
                <label htmlFor="offering_member">
                  <span>
                    헌금위원 <small>헌금찬양 다음 줄에 헌금위원: OOO 자동 출력</small>
                  </span>
                  <button
                    type="button"
                    className="studio-text-btn"
                    style={{ fontSize: 11, padding: 0 }}
                    onClick={() => handleFetchNextPrayer()}
                  >
                    이번주 불러오기
                  </button>
                </label>
                <input
                  id="offering_member"
                  maxLength={100}
                  placeholder="예: 최효영 집사"
                  value={data.offering_member}
                  onChange={(e) =>
                    setData((p) => ({ ...p, offering_member: e.target.value }))
                  }
                />
              </div>

              <div className="studio-field">
                <label htmlFor="announcements">
                  <span>
                    교회소식 <small>선택</small>
                  </span>
                </label>
                <textarea
                  id="announcements"
                  rows={3}
                  maxLength={800}
                  value={data.announcements}
                  onChange={(e) =>
                    setData((p) => ({ ...p, announcements: e.target.value }))
                  }
                />
              </div>

              <div className="studio-field">
                <label>
                  <span>
                    하단 월간 로테이션 표{" "}
                    <small>
                      {data.rotation_month_label
                        ? `${data.rotation_month_label} 전체 ${(data.rotation_table ?? []).length}주`
                        : "날짜 | 대표기도 | 헌금위원"}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="studio-text-btn"
                    style={{ fontSize: 11, padding: 0 }}
                    onClick={() => handleFetchNextPrayer()}
                  >
                    월간 표 불러오기
                  </button>
                </label>

                <div
                  style={{
                    border: "1px solid var(--line)",
                    borderRadius: 10,
                    padding: 8,
                    display: "grid",
                    gap: 6,
                    background: "rgba(255, 255, 255, 0.55)",
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "68px 1fr 1fr 26px",
                      gap: 5,
                      fontSize: 11,
                      fontWeight: 700,
                      color: "var(--muted)",
                      padding: "0 2px",
                    }}
                  >
                    <span>{data.rotation_month_label ? `${data.rotation_month_label} 날짜` : "날짜"}</span>
                    <span>대표기도</span>
                    <span>헌금위원</span>
                    <span />
                  </div>

                  {(data.rotation_table ?? []).map((row, idx) => (
                    <div
                      key={`rot-row-${idx}`}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "68px 1fr 1fr 26px",
                        gap: 5,
                        alignItems: "center",
                      }}
                    >
                      <input
                        aria-label={`로테이션 ${idx + 1}행 날짜`}
                        value={row.date}
                        maxLength={40}
                        placeholder="12/13"
                        onChange={(e) => {
                          const val = e.target.value;
                          setData((p) => ({
                            ...p,
                            rotation_table: (p.rotation_table ?? []).map((r, i) =>
                              i === idx ? { ...r, date: val } : r
                            ),
                          }));
                        }}
                        style={{ minHeight: 32, padding: "4px 6px", fontSize: 12 }}
                      />
                      <input
                        aria-label={`로테이션 ${idx + 1}행 대표기도`}
                        value={row.prayer}
                        maxLength={60}
                        placeholder="대표기도"
                        onChange={(e) => {
                          const val = e.target.value;
                          setData((p) => ({
                            ...p,
                            rotation_table: (p.rotation_table ?? []).map((r, i) =>
                              i === idx ? { ...r, prayer: val } : r
                            ),
                          }));
                        }}
                        style={{ minHeight: 32, padding: "4px 7px", fontSize: 12 }}
                      />
                      <input
                        aria-label={`로테이션 ${idx + 1}행 헌금위원`}
                        value={row.offering}
                        maxLength={60}
                        placeholder="헌금위원"
                        onChange={(e) => {
                          const val = e.target.value;
                          setData((p) => ({
                            ...p,
                            rotation_table: (p.rotation_table ?? []).map((r, i) =>
                              i === idx ? { ...r, offering: val } : r
                            ),
                          }));
                        }}
                        style={{ minHeight: 32, padding: "4px 7px", fontSize: 12 }}
                      />
                      <button
                        type="button"
                        className="studio-btn studio-btn-sm studio-btn-danger"
                        aria-label="행 삭제"
                        style={{ minHeight: 30, padding: 0, width: 26 }}
                        onClick={() =>
                          setData((p) => ({
                            ...p,
                            rotation_table: (p.rotation_table ?? []).filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        ×
                      </button>
                    </div>
                  ))}

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 11, color: "var(--muted)" }}>
                      마지막 주일이면 다음 달 전체 주일이 자동 조회됩니다.
                    </span>
                    <button
                      type="button"
                      className="studio-btn studio-btn-sm"
                      style={{ minHeight: 26, padding: "2px 8px", fontSize: 11 }}
                      disabled={(data.rotation_table ?? []).length >= 6}
                      onClick={() =>
                        setData((p) => ({
                          ...p,
                          rotation_table: [
                            ...(p.rotation_table ?? []),
                            { date: "", prayer: "", offering: "" },
                          ],
                        }))
                      }
                    >
                      + 행 추가
                    </button>
                  </div>
                </div>
              </div>

              <div className="studio-field">
                <label htmlFor="offering_info">온라인 헌금 안내</label>
                <textarea
                  id="offering_info"
                  rows={2}
                  maxLength={500}
                  value={data.offering_info}
                  onChange={(e) =>
                    setData((p) => ({ ...p, offering_info: e.target.value }))
                  }
                />
              </div>

              <button
                type="button"
                className="studio-btn"
                style={{ width: "100%", marginTop: 4 }}
                onClick={addCustomItem}
              >
                + 새 목차 추가 (진행 순서에 들어갑니다)
              </button>
            </div>
          )}

          {tab === "order" && (
            <div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
                  손잡이를 끌어 옮기거나 ↑·↓ 버튼으로 순서를 바꿀 수 있습니다.
                </p>
                <button
                  type="button"
                  className="studio-btn studio-btn-sm"
                  onClick={addCustomItem}
                >
                  + 순서 추가
                </button>
              </div>

              {deletedDefaultKeys.length > 0 && (
                <div className="studio-restore-box">
                  <div
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "var(--muted)",
                      marginBottom: 6,
                    }}
                  >
                    삭제한 기본 항목 다시 넣기
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {deletedDefaultKeys.map((key) => (
                      <button
                        key={key}
                        type="button"
                        className="studio-btn studio-btn-sm"
                        onClick={() =>
                          setData((prev) => ({
                            ...prev,
                            order: [...prev.order, key],
                          }))
                        }
                      >
                        + {ORDER_LABELS[key]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <ol className="studio-order-list">
                {data.order.map((item, idx) => {
                  const isDefault = typeof item === "string";
                  return (
                    <li
                      key={isDefault ? item : `custom-${idx}`}
                      draggable
                      onDragStart={() => setDragIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIdx !== null) moveOrder(dragIdx, idx);
                        setDragIdx(null);
                      }}
                      className={`studio-order-item ${
                        dragIdx === idx ? "dragging" : ""
                      }`}
                    >
                      <button
                        type="button"
                        className="studio-drag-handle"
                        aria-label="순서 이동 손잡이"
                        onKeyDown={(e) => {
                          if (e.key === "ArrowUp") {
                            e.preventDefault();
                            moveOrder(idx, idx - 1);
                          } else if (e.key === "ArrowDown") {
                            e.preventDefault();
                            moveOrder(idx, idx + 1);
                          }
                        }}
                      >
                        ⋮⋮
                      </button>

                      {isDefault ? (
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ fontSize: 13 }}>
                            {ORDER_LABELS[item]}
                          </strong>
                          <div
                            style={{
                              fontSize: 11.5,
                              color: "var(--muted)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item === "sermon"
                              ? `${data.sermon} / ${data.preacher}`
                              : String(
                                  data[item as keyof BulletinPayload] ||
                                    "(비어 있음)"
                                )}
                          </div>
                        </div>
                      ) : (
                        <div style={{ display: "grid", gap: 5 }}>
                          <input
                            type="text"
                            value={item.label}
                            maxLength={40}
                            placeholder="순서 이름"
                            onChange={(e) => {
                              const val = e.target.value;
                              setData((prev) => ({
                                ...prev,
                                order: prev.order.map((o, i) =>
                                  i === idx && typeof o !== "string"
                                    ? { ...o, label: val }
                                    : o
                                ),
                              }));
                            }}
                            style={{ minHeight: 32, padding: "4px 8px", fontSize: 12.5 }}
                          />
                          <textarea
                            rows={Math.max(1, item.text.split("\n").length)}
                            value={item.text}
                            maxLength={300}
                            placeholder="내용 (Alt+Enter / Shift+Enter 줄바꿈)"
                            onKeyDown={(e) =>
                              handleMultilineKeyDown(e, item.text, (val) =>
                                setData((prev) => ({
                                  ...prev,
                                  order: prev.order.map((o, i) =>
                                    i === idx && typeof o !== "string"
                                      ? { ...o, text: val }
                                      : o
                                  ),
                                }))
                              )
                            }
                            onChange={(e) => {
                              const val = e.target.value;
                              setData((prev) => ({
                                ...prev,
                                order: prev.order.map((o, i) =>
                                  i === idx && typeof o !== "string"
                                    ? { ...o, text: val }
                                    : o
                                ),
                              }));
                            }}
                            style={{ minHeight: 36, padding: "4px 8px", fontSize: 12, resize: "vertical" }}
                          />
                        </div>
                      )}

                      <div style={{ display: "flex", gap: 3 }}>
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm"
                          style={{ padding: "0 7px", minHeight: 30 }}
                          disabled={idx === 0}
                          onClick={() => moveOrder(idx, idx - 1)}
                          aria-label="위로"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm"
                          style={{ padding: "0 7px", minHeight: 30 }}
                          disabled={idx === data.order.length - 1}
                          onClick={() => moveOrder(idx, idx + 1)}
                          aria-label="아래로"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm studio-btn-danger"
                          style={{ padding: "0 7px", minHeight: 30 }}
                          onClick={() => removeOrder(idx)}
                          aria-label="삭제"
                        >
                          ×
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          {tab === "settings" && (
            <div>
              <div className="studio-field">
                <label htmlFor="service_title">예배 제목</label>
                <input
                  id="service_title"
                  maxLength={150}
                  value={data.service_title}
                  onChange={(e) =>
                    setData((p) => ({ ...p, service_title: e.target.value }))
                  }
                />
              </div>
              <div className="studio-field">
                <label htmlFor="creed">사도신경</label>
                <input
                  id="creed"
                  maxLength={150}
                  value={data.creed}
                  onChange={(e) =>
                    setData((p) => ({ ...p, creed: e.target.value }))
                  }
                />
              </div>
              <div className="studio-field">
                <label htmlFor="benediction">헌금기도 및 축도</label>
                <textarea
                  id="benediction"
                  rows={Math.max(1, data.benediction.split("\n").length)}
                  maxLength={200}
                  value={data.benediction}
                  onKeyDown={(e) =>
                    handleMultilineKeyDown(e, data.benediction, (next) =>
                      setData((p) => ({ ...p, benediction: next }))
                    )
                  }
                  onChange={(e) =>
                    setData((p) => ({ ...p, benediction: e.target.value }))
                  }
                  style={{ minHeight: 38, resize: "vertical" }}
                />
              </div>
              <div className="studio-field-pair">
                <div className="studio-field">
                  <label htmlFor="margin_x">좌우 여백 (mm)</label>
                  <input
                    id="margin_x"
                    type="number"
                    min={8}
                    max={25}
                    step={0.5}
                    value={data.layout.margin_x}
                    onChange={(e) =>
                      setData((p) => ({
                        ...p,
                        layout: {
                          ...p.layout,
                          margin_x: Number(e.target.value) || 15,
                        },
                      }))
                    }
                  />
                </div>
                <div className="studio-field">
                  <label htmlFor="font_size">글자 크기 (pt)</label>
                  <input
                    id="font_size"
                    type="number"
                    min={8}
                    max={12}
                    step={0.25}
                    value={data.layout.font_size}
                    onChange={(e) =>
                      setData((p) => ({
                        ...p,
                        layout: {
                          ...p.layout,
                          font_size: Number(e.target.value) || 10,
                        },
                      }))
                    }
                  />
                </div>
              </div>
              <button
                type="button"
                className="studio-text-btn"
                onClick={() => {
                  setData(makeDefaultPayload(initialDefaults));
                  setCurrentSavedId(null);
                  setCurrentStatus("draft");
                }}
              >
                예시로 돌아가기
              </button>
            </div>
          )}

          {tab === "archive" && (
            <div style={{ display: "grid", gap: 10 }}>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <select
                    aria-label="연도 필터"
                    className="studio-select"
                    style={{ width: "auto", padding: "5px 9px", fontSize: 12 }}
                    value={archiveYearFilter}
                    onChange={(e) => setArchiveYearFilter(e.target.value)}
                  >
                    <option value="all">전체 연도</option>
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}년
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="상태 필터"
                    className="studio-select"
                    style={{ width: "auto", padding: "5px 9px", fontSize: 12 }}
                    value={archiveStatusFilter}
                    onChange={(e) =>
                      setArchiveStatusFilter(e.target.value as "all" | "finalized")
                    }
                  >
                    <option value="all">전체 상태</option>
                    <option value="finalized">최종 확정만</option>
                  </select>
                </div>
                <span style={{ fontSize: 11.5, color: "var(--muted)" }}>
                  {archiveYearFilter === "all" ? "전체" : `${archiveYearFilter}년`} · 확정{" "}
                  {finalizedFilteredCount}주 / 총 {filteredSavedList.length}주
                </span>
              </div>

              {filteredSavedList.length === 0 ? (
                <p
                  style={{
                    fontSize: 12.5,
                    color: "var(--muted)",
                    margin: "12px 0",
                  }}
                >
                  조건에 맞는 저장된 주보가 없습니다. 편집 후 &apos;저장&apos; 또는
                  &apos;최종 확정&apos;을 눌러 보관하세요.
                </p>
              ) : (
                filteredSavedList.map((item) => (
                  <div
                    key={item.id}
                    className={`studio-archive-item ${
                      currentSavedId === item.id ? "selected" : ""
                    }`}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 6,
                        }}
                      >
                        <strong style={{ fontSize: 13.5 }}>
                          {item.service_date}
                        </strong>
                        <span
                          className={`studio-badge ${
                            item.status === "finalized"
                              ? "studio-badge-finalized"
                              : "studio-badge-draft"
                          }`}
                        >
                          {item.status === "finalized" ? "확정" : "초안"}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--muted)",
                          marginTop: 2,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {item.payload?.sermon || "(제목 없음)"} ·{" "}
                        {item.payload?.scripture || ""} ·{" "}
                        {item.payload?.prayer || "대표기도 미정"}
                      </div>
                      {(item.last_editor_name || item.updated_at) && (
                        <div
                          style={{
                            fontSize: 11,
                            color: "rgba(209, 201, 192, 0.72)",
                            marginTop: 2,
                          }}
                        >
                          {item.last_editor_name ? `${item.last_editor_name} · ` : ""}
                          {formatKstTimestamp(item.updated_at)}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 5, flexShrink: 0, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="studio-btn studio-btn-sm"
                        onClick={() => {
                          const loaded = makeDefaultPayload(item.payload, defaultStyle);
                          setData(loaded);
                          setCurrentSavedId(item.id);
                          setCurrentStatus(item.status);
                          setLastEditorName(item.last_editor_name || "");
                          setLastUpdatedAt(item.updated_at || "");
                          setTab("weekly");
                          requestRender(loaded);
                        }}
                      >
                        불러오기
                      </button>
                      {item.pdf_path && (
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm"
                          onClick={async () => {
                            const res = await fetch(
                              `/api/bulletins/${item.id}/pdf`
                            );
                            const json = await res.json();
                            if (json.url)
                              window.open(
                                json.url,
                                "_blank",
                                "noopener,noreferrer"
                              );
                          }}
                        >
                          PDF
                        </button>
                      )}
                      <button
                        type="button"
                        className="studio-btn studio-btn-sm"
                        onClick={() => router.push(`/ppt?bulletinId=${item.id}`)}
                      >
                        PPT
                      </button>
                      {canAccessWorshipStudio(profile.role) && (
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm studio-btn-danger"
                          onClick={() => handleDeleteSaved(item.id)}
                        >
                          삭제
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </section>

        {/* Right: Live A4 SVG Preview */}
        <section className="studio-preview" aria-label="주보 인쇄 미리보기">
          <div className="studio-preview-bar">
            <div>
              <h2>인쇄 미리보기</h2>
              <p>A4 210 × 297mm · 동일 주보 2장</p>
            </div>
            <div className="studio-preview-controls">
              <button
                type="button"
                className="studio-btn studio-btn-sm"
                onClick={() => setZoomed((z) => !z)}
              >
                {zoomed ? "기본 크기" : "크게 보기"}
              </button>
            </div>
          </div>

          <div className="studio-render-state" role="status" aria-live="polite">
            {statusMsg}
          </div>

          {errorMsg && (
            <div className="studio-error" role="alert">
              {errorMsg}
            </div>
          )}

          <div className="studio-paper-scroll">
            <div className={`studio-paper-shell ${zoomed ? "zoomed" : ""}`}>
              {svg ? (
                <div dangerouslySetInnerHTML={{ __html: svg }} />
              ) : (
                <div className="studio-paper-placeholder">
                  OK를 누르면 주보 미리보기가 표시됩니다.
                </div>
              )}
              {svg && (
                <div className="studio-cut-guide" aria-hidden="true">
                  <span>148.5mm · 여기서 반으로</span>
                </div>
              )}
            </div>
          </div>

          <p className="studio-print-note">
            인쇄 설정은 A4 · 실제 크기 100%로 선택하세요. 중앙 점선은
            미리보기용입니다.
            {meta && (
              <>
                {" "}
                · 여백: 좌우 {String(meta.side_margin_mm)}mm · 상하{" "}
                {Number(meta.frame_top_mm).toFixed(1)}mm · 글자 크기{" "}
                {String(meta.font_size)}pt
              </>
            )}
          </p>
        </section>
      </div>
      {/* Mobile Fixed Bottom Action Bar */}
      <div className="studio-mobile-actionbar" aria-label="주보 작업 버튼">
        <button
          type="button"
          className="studio-btn-primary"
          disabled={busy}
          onClick={() => requestRender(data)}
        >
          OK · 미리보기
        </button>
        <button
          type="button"
          className="studio-btn"
          disabled={busy}
          onClick={handleDownloadPdf}
        >
          PDF
        </button>
        <button
          type="button"
          className="studio-btn"
          disabled={busy}
          onClick={() => openSaveModal("draft")}
        >
          저장
        </button>
        {canAccessWorshipStudio(profile.role) && (
          <button
            type="button"
            className="studio-btn studio-btn-success"
            disabled={busy}
            onClick={() => openSaveModal("finalized")}
          >
            최종 확정
          </button>
        )}
      </div>

      {saveModalMode && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="save-editor-modal-title"
          onClick={() => setSaveModalMode(null)}
        >
          <div className="studio-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 id="save-editor-modal-title">
              {saveModalMode === "finalized" ? "주보 최종 확정" : "주보 초안 저장"}
            </h3>
            <p>
              {saveModalMode === "finalized"
                ? `${data.service_date} 주보를 최종 확정하고 PDF를 클라우드에 자동 보관합니다. 예배 PPT(/ppt)에도 자동 연동됩니다.`
                : `${data.service_date} 주보 초안을 저장합니다. 다음 작업자가 마지막 수정자를 확인할 수 있습니다.`}
            </p>
            <div className="studio-field">
              <label htmlFor="editor-name-input">작성자 이름</label>
              <input
                id="editor-name-input"
                className="studio-input"
                type="text"
                maxLength={60}
                value={editorNameInput}
                onChange={(e) => setEditorNameInput(e.target.value)}
                placeholder="예: 신명규"
                autoFocus
                onKeyDown={async (e) => {
                  if (e.key === "Enter" && editorNameInput.trim()) {
                    const mode = saveModalMode;
                    setSaveModalMode(null);
                    await handleSaveToDb(mode, editorNameInput.trim(), mode === "finalized");
                  }
                }}
              />
            </div>
            <div className="studio-modal-actions">
              <button
                type="button"
                className="studio-btn studio-btn-sm"
                onClick={() => setSaveModalMode(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="studio-btn studio-btn-sm studio-btn-primary"
                disabled={busy || !editorNameInput.trim()}
                onClick={async () => {
                  const mode = saveModalMode;
                  setSaveModalMode(null);
                  await handleSaveToDb(mode, editorNameInput.trim(), mode === "finalized");
                }}
              >
                {saveModalMode === "finalized" ? "확정 및 PDF 보관" : "저장하기"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
