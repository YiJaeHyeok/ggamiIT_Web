"use client";

import { useCallback, useEffect, useState } from "react";
import "@/styles/studio-theme.css";
import core from "@/lib/yeje-core.js";
import type { ChurchSiteData } from "@/lib/site-data";
import type { UserProfile } from "@/lib/auth";
import {
  ALL_ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  canManageAccounts,
  canManageBackup,
  type UserRole,
} from "@/lib/roles";
import { UtilityDownloadContent } from "@/components/DownloadsClient";
import { formatKstTimestamp } from "@/lib/prayer-schedule";

type AdminTab =
  | "theme"
  | "general"
  | "news"
  | "photos"
  | "bulletin"
  | "ppt"
  | "inquiries"
  | "accounts"
  | "utility"
  | "backup";

interface InquiryRow {
  id: string;
  category: "church" | "website";
  name: string;
  contact: string;
  message: string;
  status: "new" | "in_progress" | "done";
  admin_note: string;
  created_at: string;
  updated_at: string;
}

interface AccountRow {
  id: string;
  username: string;
  display_name: string;
  role: UserRole;
  created_at: string;
}

export function AdminPanel({
  profile,
  initialSiteData,
  initialBulletinDefaults,
}: {
  profile: UserProfile;
  initialSiteData: ChurchSiteData;
  initialBulletinDefaults: Record<string, unknown>;
}) {
  const isAdmin = canManageAccounts(profile.role);
  const allowBackup = canManageBackup(profile.role);
  const [tab, setTab] = useState<AdminTab>("theme");
  const [site, setSite] = useState<ChurchSiteData>(initialSiteData);
  const [siteDirty, setSiteDirty] = useState(false);
  const [bDefaults, setBDefaults] = useState<Record<string, unknown>>({
    service_title: "주 일 예 배",
    creed: "다함께",
    preacher: "신명규 목사",
    benediction: "신명규 목사",
    offering_info:
      "• CIMB : JONG SUNG YI / 800 7075 247  |  • 카카오뱅크 : 3333-08-2367968 (예금주 : 이수만)",
    ...initialBulletinDefaults,
  });
  const [bDefaultsDirty, setBDefaultsDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [bibleCount, setBibleCount] = useState<number | null>(null);
  const [tplInfo, setTplInfo] = useState<{
    exists: boolean;
    updated_at: string | null;
    size: number | null;
  } | null>(null);

  // Account management state
  const [accounts, setAccounts] = useState<AccountRow[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string>("");
  const [newUsername, setNewUsername] = useState("");
  const [newDisplayName, setNewDisplayName] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<UserRole>("ops");
  const [resetPwMap, setResetPwMap] = useState<Record<string, string>>({});

  // Inquiry board state
  const [inquiries, setInquiries] = useState<InquiryRow[]>([]);
  const [unreadInquiries, setUnreadInquiries] = useState<number>(0);
  const [inqCategoryFilter, setInqCategoryFilter] = useState<"all" | "church" | "website">("all");
  const [inqStatusFilter, setInqStatusFilter] = useState<"all" | "new" | "in_progress" | "done">("all");
  const [inqNoteMap, setInqNoteMap] = useState<Record<string, string>>({});
  const [inqStatusMap, setInqStatusMap] = useState<Record<string, "new" | "in_progress" | "done">>({});

  function updateSite(updater: (prev: ChurchSiteData) => ChurchSiteData) {
    setSite(updater);
    setSiteDirty(true);
  }

  function updateBDefaults(
    updater: (prev: Record<string, unknown>) => Record<string, unknown>
  ) {
    setBDefaults(updater);
    setBDefaultsDirty(true);
  }

  const loadAccounts = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/accounts");
      if (res.ok) {
        const j = await res.json();
        setAccounts(j.accounts ?? []);
        setCurrentUserId(j.currentUserId ?? "");
      }
    } catch {
      // ignore
    }
  }, []);

  const loadInquiries = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/inquiries");
      if (res.ok) {
        const j = await res.json();
        const list: InquiryRow[] = j.inquiries ?? [];
        setInquiries(list);
        setUnreadInquiries(Number(j.unreadCount ?? 0));
        setInqNoteMap((prev) => {
          const next = { ...prev };
          for (const row of list) {
            if (next[row.id] === undefined) next[row.id] = row.admin_note || "";
          }
          return next;
        });
        setInqStatusMap((prev) => {
          const next = { ...prev };
          for (const row of list) {
            if (next[row.id] === undefined) next[row.id] = row.status;
          }
          return next;
        });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadInquiries();
  }, [loadInquiries]);

  useEffect(() => {
    if (tab === "ppt") {
      (async () => {
        try {
          const [bRes, tRes] = await Promise.all([
            fetch("/api/bible/import"),
            fetch("/api/ppt/template"),
          ]);
          if (bRes.ok) setBibleCount((await bRes.json()).count ?? 0);
          if (tRes.ok) setTplInfo(await tRes.json());
        } catch {
          // ignore
        }
      })();
    } else if (tab === "accounts") {
      loadAccounts();
    } else if (tab === "inquiries") {
      loadInquiries();
    }
  }, [tab, loadAccounts, loadInquiries]);

  async function handleSaveInquiry(id: string) {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/admin/inquiries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          status: inqStatusMap[id] ?? "new",
          admin_note: inqNoteMap[id] ?? "",
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "문의 상태 저장에 실패했습니다.");
      } else {
        setMsg("문의 상태 및 관리자 메모가 저장되었습니다.");
        await loadInquiries();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteInquiry(id: string) {
    if (!window.confirm("이 문의 내역을 삭제할까요?")) return;
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch(`/api/admin/inquiries?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "문의 삭제에 실패했습니다.");
      } else {
        setMsg("문의 내역이 삭제되었습니다.");
        await loadInquiries();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveSite() {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/site-settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: site }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "사이트 설정 저장 실패");
      } else {
        setSite(j.data);
        setSiteDirty(false);
        setMsg("사이트 설정이 저장되어 공식 홈페이지에 즉시 반영되었습니다.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveBulletinDefaults() {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/bulletin-defaults", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: bDefaults }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "주보 기본 템플릿 저장 실패");
      } else {
        setBDefaultsDirty(false);
        setMsg("주보 기본 템플릿이 저장되었습니다.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handlePhotoUpload(slotKey: string, file: File) {
    setBusy(true);
    setErr("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("slot", slotKey);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "사진 업로드 실패");
      } else {
        updateSite((prev) => ({
          ...prev,
          photos: {
            ...prev.photos,
            [slotKey]: {
              alt: prev.photos[slotKey]?.alt ?? "",
              caption: prev.photos[slotKey]?.caption ?? "",
              src: j.url,
            },
          },
        }));
        setMsg("사진이 업로드되었습니다. '사이트 설정 저장'을 눌러 최종 반영하세요.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleBibleImport(file: File) {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const text = await file.text();
      const isJson = file.name.toLowerCase().endsWith(".json");
      const res = await fetch("/api/bible/import", {
        method: "POST",
        headers: {
          "Content-Type": isJson ? "application/json" : "text/csv; charset=utf-8",
        },
        body: text,
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "성경 DB 임포트 실패");
      } else {
        setMsg(`성경 구절 ${j.imported}건이 Supabase DB에 저장되었습니다.`);
        const bRes = await fetch("/api/bible/import");
        if (bRes.ok) setBibleCount((await bRes.json()).count ?? 0);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleTemplateUpload(file: File) {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/ppt/template", { method: "POST", body: fd });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "PPT 템플릿 업로드 실패");
      } else {
        setMsg(
          `기본 PPT 템플릿이 교체되었습니다. (${(j.size / (1024 * 1024)).toFixed(1)} MB)`
        );
        const tRes = await fetch("/api/ppt/template");
        if (tRes.ok) setTplInfo(await tRes.json());
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateAccount(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: newUsername.trim().toLowerCase(),
          display_name: newDisplayName.trim() || newUsername.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "계정 생성에 실패했습니다.");
      } else {
        const createdRole = j.account.role as UserRole;
        setMsg(
          `계정 '${j.account.username}' (${ROLE_LABELS[createdRole] ?? createdRole}) 생성 완료`
        );
        setNewUsername("");
        setNewDisplayName("");
        setNewPassword("");
        setNewRole("ops");
        await loadAccounts();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateAccount(
    acct: AccountRow,
    changes: { role?: UserRole; display_name?: string; new_password?: string }
  ) {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/admin/accounts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: acct.id, ...changes }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "계정 수정에 실패했습니다.");
      } else {
        setMsg(`계정 '${acct.username}' 정보가 업데이트되었습니다.`);
        if (changes.new_password) {
          setResetPwMap((prev) => ({ ...prev, [acct.id]: "" }));
        }
        await loadAccounts();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteAccount(acct: AccountRow) {
    if (!window.confirm(`계정 '${acct.username}' (${acct.display_name}) 을(를) 삭제할까요?`)) return;
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch(`/api/admin/accounts?id=${encodeURIComponent(acct.id)}`, {
        method: "DELETE",
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "계정 삭제에 실패했습니다.");
      } else {
        setMsg(`계정 '${acct.username}' 삭제 완료`);
        await loadAccounts();
      }
    } finally {
      setBusy(false);
    }
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(site, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `yeje-site-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleImportJson(file: File) {
    const text = await file.text();
    const check = core.validateImportJson(text);
    if (!check.ok) {
      setErr(check.error || "올바른 JSON 파일이 아닙니다.");
      return;
    }
    updateSite(() => check.data as ChurchSiteData);
    setMsg("JSON 백업을 불러왔습니다. '사이트 설정 저장'을 눌러 적용하세요.");
  }

  const showSaveButton =
    tab === "theme" ||
    tab === "general" ||
    tab === "news" ||
    tab === "photos" ||
    tab === "bulletin";

  const isDirty = tab === "bulletin" ? bDefaultsDirty : siteDirty;

  return (
    <div className="yeje-studio-theme">
      <div className="studio-container" style={{ display: "grid", gap: 18 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 12,
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <h1 className="studio-title">YEJE 교회 관리자 설정</h1>
              {showSaveButton && isDirty && (
                <span className="studio-badge studio-badge-cream">미저장 변경사항 있음</span>
              )}
            </div>
            <p className="studio-subtitle">
              공식 홈페이지 테마(C/W/R), 섹션 노출, 소식·사진, 주보·PPT 기본 템플릿 및 계정을 관리합니다.
            </p>
          </div>
          {showSaveButton && (
            <div style={{ display: "flex", gap: 8 }}>
              <button
                type="button"
                className="studio-btn studio-btn-primary"
                disabled={busy}
                onClick={tab === "bulletin" ? handleSaveBulletinDefaults : handleSaveSite}
              >
                {tab === "bulletin" ? "주보 기본값 저장" : "사이트 설정 저장"}
              </button>
            </div>
          )}
        </div>

        {msg && <div className="studio-alert-ok">{msg}</div>}
        {err && <div className="studio-alert-err">{err}</div>}

        <div className="studio-tabs" role="tablist">
          {(
            [
              ["theme", "테마 · 섹션"],
              ["general", "기본 · 예배 · 연락처"],
              ["news", "교회 소식"],
              ["photos", "사진 관리"],
              ["bulletin", "주보 기본 템플릿"],
              ["ppt", "성경 DB · PPT 템플릿"],
              [
                "inquiries",
                unreadInquiries > 0 ? `문의 게시판 (${unreadInquiries})` : "문의 게시판",
              ],
              ...(isAdmin ? ([["accounts", "계정 · 권한"]] as Array<[AdminTab, string]>) : []),
              ["utility", "유틸리티 다운로드"],
              ...(allowBackup ? ([["backup", "백업 · 복원"]] as Array<[AdminTab, string]>) : []),
            ] as Array<[AdminTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              className={`studio-tab ${tab === id ? "active" : ""}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "theme" && (
          <section className="studio-card" style={{ display: "grid", gap: 18 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>활성 테마 선택 (외부 방문자 노출)</h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: 12,
              }}
            >
              {core.THEME_CATALOG.map(
                (t: {
                  id: string;
                  code: string;
                  name: string;
                  reference: string;
                  summary: string;
                }) => {
                  const themeId = t.id as ChurchSiteData["activeTheme"];
                  const selected = site.activeTheme === themeId;
                  return (
                    <div
                      key={t.id}
                      className="studio-subcard"
                      style={{
                        borderColor: selected ? "rgba(127, 93, 56, 0.72)" : undefined,
                        background: selected ? "rgba(244, 234, 216, 0.75)" : undefined,
                        display: "grid",
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <strong>
                          {t.code}안 · {t.name}
                        </strong>
                        {selected && <span className="studio-badge studio-badge-green">적용 중</span>}
                      </div>
                      <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}>
                        {t.summary}
                      </p>
                      <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                        <button
                          type="button"
                          className={`studio-btn studio-btn-sm ${
                            selected ? "studio-btn-primary" : ""
                          }`}
                          onClick={() => updateSite((p) => ({ ...p, activeTheme: themeId }))}
                        >
                          {selected ? "선택됨" : "이 테마 선택"}
                        </button>
                        <a
                          href={`/?theme=${t.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="studio-btn studio-btn-sm"
                          style={{ textDecoration: "none" }}
                        >
                          미리보기 ↗
                        </a>
                      </div>
                    </div>
                  );
                }
              )}
            </div>

            <div
              style={{
                borderTop: "1px solid var(--line)",
                paddingTop: 14,
                display: "grid",
                gap: 12,
                justifyItems: "start",
              }}
            >
              <h3 style={{ margin: 0, fontSize: 15 }}>섹션 표시 설정 (On / Off)</h3>
              <label htmlFor="sec-worship-space" className="studio-checkbox-label">
                <input
                  id="sec-worship-space"
                  type="checkbox"
                  checked={site.sections.showWorshipSpace}
                  onChange={(e) =>
                    updateSite((p) => ({
                      ...p,
                      sections: { ...p.sections, showWorshipSpace: e.target.checked },
                    }))
                  }
                />
                <span>예배 공간 / 공동체 사진 섹션 표시</span>
              </label>
              <label htmlFor="sec-news" className="studio-checkbox-label">
                <input
                  id="sec-news"
                  type="checkbox"
                  checked={site.sections.showNews}
                  onChange={(e) =>
                    updateSite((p) => ({
                      ...p,
                      sections: { ...p.sections, showNews: e.target.checked },
                    }))
                  }
                />
                <span>최근 교회 소식 섹션 표시</span>
              </label>
            </div>
          </section>
        )}

        {tab === "general" && (
          <section className="studio-card" style={{ display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>교회 기본 정보 및 연락처</h2>
            <div className="studio-field-pair">
              <div className="studio-field">
                <label htmlFor="admin-church-name">교회 이름</label>
                <input
                  id="admin-church-name"
                  className="studio-input"
                  value={site.churchName}
                  onChange={(e) => updateSite((p) => ({ ...p, churchName: e.target.value }))}
                />
              </div>
              <div className="studio-field">
                <label htmlFor="admin-church-subtitle">부제목</label>
                <input
                  id="admin-church-subtitle"
                  className="studio-input"
                  value={site.churchSubtitle}
                  onChange={(e) => updateSite((p) => ({ ...p, churchSubtitle: e.target.value }))}
                />
              </div>
            </div>
            <div className="studio-field">
              <label htmlFor="admin-tagline">한 줄 소개 (Tagline)</label>
              <input
                id="admin-tagline"
                className="studio-input"
                value={site.tagline}
                onChange={(e) => updateSite((p) => ({ ...p, tagline: e.target.value }))}
              />
            </div>
            <div className="studio-field">
              <label htmlFor="admin-welcome-title">환영 인사 제목</label>
              <textarea
                id="admin-welcome-title"
                className="studio-textarea"
                rows={2}
                value={site.welcomeTitle}
                onChange={(e) => updateSite((p) => ({ ...p, welcomeTitle: e.target.value }))}
              />
            </div>
            <div className="studio-field">
              <label htmlFor="admin-welcome-body">환영 인사 본문</label>
              <textarea
                id="admin-welcome-body"
                className="studio-textarea"
                rows={3}
                value={site.welcomeBody}
                onChange={(e) => updateSite((p) => ({ ...p, welcomeBody: e.target.value }))}
              />
            </div>
            <div className="studio-field">
              <label htmlFor="admin-welcome-note">
                환영 인사 보조 안내 (복장·식사 등 · 비워두면 홈페이지에서 숨김)
              </label>
              <textarea
                id="admin-welcome-note"
                className="studio-textarea"
                rows={2}
                placeholder="예: 편한 복장으로 오셔도 좋습니다. 예배 후에는 함께 식사를 나눕니다."
                value={site.welcomeNote ?? ""}
                onChange={(e) => updateSite((p) => ({ ...p, welcomeNote: e.target.value }))}
              />
            </div>
            <div className="studio-field-pair">
              <div className="studio-field">
                <label htmlFor="admin-phone">전화번호 (원터치 tel: 링크)</label>
                <input
                  id="admin-phone"
                  className="studio-input"
                  value={site.contact.phone}
                  onChange={(e) =>
                    updateSite((p) => ({
                      ...p,
                      contact: { ...p.contact, phone: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="studio-field">
                <label htmlFor="admin-email">이메일 (원터치 mailto: 링크)</label>
                <input
                  id="admin-email"
                  className="studio-input"
                  value={site.contact.email}
                  onChange={(e) =>
                    updateSite((p) => ({
                      ...p,
                      contact: { ...p.contact, email: e.target.value },
                    }))
                  }
                />
              </div>
            </div>
            <div className="studio-field-pair">
              <div className="studio-field">
                <label htmlFor="admin-whatsapp">WhatsApp URL (선택 · 입력 시 버튼 노출)</label>
                <input
                  id="admin-whatsapp"
                  className="studio-input"
                  placeholder="https://wa.me/60..."
                  value={site.contact.whatsappUrl || ""}
                  onChange={(e) =>
                    updateSite((p) => ({
                      ...p,
                      contact: { ...p.contact, whatsappUrl: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="studio-field">
                <label htmlFor="admin-kakao">카카오톡 오픈채팅 URL (선택 · 입력 시 버튼 노출)</label>
                <input
                  id="admin-kakao"
                  className="studio-input"
                  placeholder="https://open.kakao.com/o/..."
                  value={site.contact.kakaoUrl || ""}
                  onChange={(e) =>
                    updateSite((p) => ({
                      ...p,
                      contact: { ...p.contact, kakaoUrl: e.target.value },
                    }))
                  }
                />
              </div>
            </div>
            <div className="studio-field">
              <label htmlFor="admin-address">오시는 길 주소</label>
              <input
                id="admin-address"
                className="studio-input"
                value={site.wayfinding.address}
                onChange={(e) =>
                  updateSite((p) => ({
                    ...p,
                    wayfinding: { ...p.wayfinding, address: e.target.value },
                  }))
                }
              />
            </div>
            <div className="studio-field">
              <label htmlFor="admin-pastor-note">담임목사 / 푸터 안내 문구</label>
              <textarea
                id="admin-pastor-note"
                className="studio-textarea"
                rows={2}
                value={site.contact.pastorNote}
                onChange={(e) =>
                  updateSite((p) => ({
                    ...p,
                    contact: { ...p.contact, pastorNote: e.target.value },
                  }))
                }
              />
            </div>

            <div
              style={{
                borderTop: "1px solid var(--line)",
                paddingTop: 16,
                marginTop: 6,
                display: "grid",
                gap: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 15 }}>
                    예배 시간표 ({site.services.length}/12)
                  </h3>
                  <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--muted)" }}>
                    공식 홈페이지 예배 안내 섹션에 표시되는 예배·모임 목록입니다.
                  </p>
                </div>
                <button
                  type="button"
                  className="studio-btn studio-btn-sm studio-btn-primary"
                  disabled={site.services.length >= 12}
                  onClick={() =>
                    updateSite((p) => ({
                      ...p,
                      services: [
                        ...p.services,
                        {
                          id: `svc-${Date.now()}`,
                          name: "새 예배 / 모임",
                          time: "매주 주일 오전 11:00",
                          place: "M-AVENUE 1층 C-1-1",
                          note: "",
                        },
                      ],
                    }))
                  }
                >
                  + 예배 추가
                </button>
              </div>

              {site.services.map((svc, idx) => (
                <div
                  key={svc.id || `svc-${idx}`}
                  className="studio-subcard"
                  style={{ display: "grid", gap: 10 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: 13.5 }}>
                      #{idx + 1} · {svc.name || "새 예배"}
                    </strong>
                    <button
                      type="button"
                      className="studio-btn studio-btn-sm studio-btn-danger"
                      disabled={site.services.length <= 1}
                      onClick={() =>
                        updateSite((p) => ({
                          ...p,
                          services: p.services.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      삭제
                    </button>
                  </div>

                  <div className="studio-field-pair">
                    <div className="studio-field">
                      <label htmlFor={`svc-name-${idx}`}>예배명</label>
                      <input
                        id={`svc-name-${idx}`}
                        className="studio-input"
                        value={svc.name || ""}
                        placeholder="예: 주일 예배"
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSite((p) => ({
                            ...p,
                            services: p.services.map((s, i) =>
                              i === idx ? { ...s, name: val } : s
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="studio-field">
                      <label htmlFor={`svc-time-${idx}`}>시간</label>
                      <input
                        id={`svc-time-${idx}`}
                        className="studio-input"
                        value={svc.time || ""}
                        placeholder="예: 매주 주일 오전 11:00"
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSite((p) => ({
                            ...p,
                            services: p.services.map((s, i) =>
                              i === idx ? { ...s, time: val } : s
                            ),
                          }));
                        }}
                      />
                    </div>
                  </div>

                  <div className="studio-field-pair">
                    <div className="studio-field">
                      <label htmlFor={`svc-place-${idx}`}>장소</label>
                      <input
                        id={`svc-place-${idx}`}
                        className="studio-input"
                        value={svc.place || ""}
                        placeholder="예: M-AVENUE 1층 C-1-1"
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSite((p) => ({
                            ...p,
                            services: p.services.map((s, i) =>
                              i === idx ? { ...s, place: val } : s
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="studio-field">
                      <label htmlFor={`svc-note-${idx}`}>설명 (선택)</label>
                      <input
                        id={`svc-note-${idx}`}
                        className="studio-input"
                        value={svc.note || ""}
                        placeholder="예: 찬양 · 말씀 · 예배 후 식사 교제"
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSite((p) => ({
                            ...p,
                            services: p.services.map((s, i) =>
                              i === idx ? { ...s, note: val } : s
                            ),
                          }));
                        }}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                borderTop: "1px solid var(--line)",
                paddingTop: 16,
                marginTop: 6,
                display: "grid",
                gap: 12,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                }}
              >
                <div>
                  <h3 style={{ margin: 0, fontSize: 15 }}>
                    주요 주거지별 오시는 길 (차량 소요시간 · 경로 안내) ({site.wayfinding.routesFrom.length}/6)
                  </h3>
                  <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--muted)" }}>
                    공식 홈페이지 히어로 하단 요약 바와 오시는 길 카드에 즉시 반영됩니다.
                  </p>
                </div>
                <button
                  type="button"
                  className="studio-btn studio-btn-sm studio-btn-primary"
                  disabled={site.wayfinding.routesFrom.length >= 6}
                  onClick={() =>
                    updateSite((p) => ({
                      ...p,
                      wayfinding: {
                        ...p.wayfinding,
                        routesFrom: [
                          ...p.wayfinding.routesFrom,
                          {
                            id: `route-${Date.now()}`,
                            area: "새 지역명",
                            badge: "차량 10분",
                            duration: "차량 약 10분",
                            roads: "",
                            description: "주요 진입 경로 설명을 입력하세요.",
                            tip: "",
                            originQuery: "Kuala Lumpur",
                          },
                        ],
                      },
                    }))
                  }
                >
                  + 지역 추가
                </button>
              </div>

              {site.wayfinding.routesFrom.map((route, idx) => (
                <div
                  key={route.id || `route-${idx}`}
                  className="studio-subcard"
                  style={{ display: "grid", gap: 10 }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                    }}
                  >
                    <strong style={{ fontSize: 13.5 }}>
                      #{idx + 1} · {route.area || "지역"}
                    </strong>
                    <button
                      type="button"
                      className="studio-btn studio-btn-sm studio-btn-danger"
                      disabled={site.wayfinding.routesFrom.length <= 1}
                      onClick={() =>
                        updateSite((p) => ({
                          ...p,
                          wayfinding: {
                            ...p.wayfinding,
                            routesFrom: p.wayfinding.routesFrom.filter((_, i) => i !== idx),
                          },
                        }))
                      }
                    >
                      삭제
                    </button>
                  </div>

                  <div className="studio-field-pair">
                    <div className="studio-field">
                      <label htmlFor={`route-area-${idx}`}>지역명</label>
                      <input
                        id={`route-area-${idx}`}
                        className="studio-input"
                        value={route.area || ""}
                        placeholder="예: Mont Kiara"
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSite((p) => ({
                            ...p,
                            wayfinding: {
                              ...p.wayfinding,
                              routesFrom: p.wayfinding.routesFrom.map((r, i) =>
                                i === idx ? { ...r, area: val } : r
                              ),
                            },
                          }));
                        }}
                      />
                    </div>
                    <div className="studio-field">
                      <label htmlFor={`route-duration-${idx}`}>차량 소요시간</label>
                      <input
                        id={`route-duration-${idx}`}
                        className="studio-input"
                        value={route.duration || ""}
                        placeholder="예: 차량 약 5~10분 (3~4km)"
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSite((p) => ({
                            ...p,
                            wayfinding: {
                              ...p.wayfinding,
                              routesFrom: p.wayfinding.routesFrom.map((r, i) =>
                                i === idx ? { ...r, duration: val } : r
                              ),
                            },
                          }));
                        }}
                      />
                    </div>
                  </div>

                  <div className="studio-field">
                    <label htmlFor={`route-origin-${idx}`}>구글 길찾기 출발지</label>
                    <input
                      id={`route-origin-${idx}`}
                      className="studio-input"
                      value={route.originQuery || ""}
                      placeholder="예: Mont Kiara, Kuala Lumpur"
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSite((p) => ({
                          ...p,
                          wayfinding: {
                            ...p.wayfinding,
                            routesFrom: p.wayfinding.routesFrom.map((r, i) =>
                              i === idx ? { ...r, originQuery: val } : r
                            ),
                          },
                        }));
                      }}
                    />
                  </div>

                  <div className="studio-field">
                    <label htmlFor={`route-desc-${idx}`}>경로 설명</label>
                    <textarea
                      id={`route-desc-${idx}`}
                      className="studio-textarea"
                      rows={2}
                      value={route.description || ""}
                      placeholder="주요 도로 및 진입 안내를 입력하세요."
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSite((p) => ({
                          ...p,
                          wayfinding: {
                            ...p.wayfinding,
                            routesFrom: p.wayfinding.routesFrom.map((r, i) =>
                              i === idx ? { ...r, description: val } : r
                            ),
                          },
                        }));
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {tab === "news" && (
          <section className="studio-card" style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>교회 소식 ({site.news.length}건)</h2>
              <button
                type="button"
                className="studio-btn studio-btn-sm studio-btn-primary"
                onClick={() =>
                  updateSite((p) => ({
                    ...p,
                    news: [
                      {
                        id: `news-${Date.now()}`,
                        date: new Date().toISOString().slice(0, 10),
                        category: "공지",
                        title: "새 소식 제목",
                        summary: "짧은 요약 문구",
                        body: "상세 내용을 입력하세요.",
                      },
                      ...p.news,
                    ],
                  }))
                }
              >
                + 소식 추가
              </button>
            </div>
            {site.news.map((item, idx) => (
              <div key={item.id} className="studio-subcard" style={{ display: "grid", gap: 10 }}>
                <div className="studio-field-pair">
                  <div className="studio-field">
                    <label htmlFor={`news-title-${idx}`}>제목</label>
                    <input
                      id={`news-title-${idx}`}
                      className="studio-input"
                      value={item.title}
                      placeholder="제목"
                      onChange={(e) => {
                        const val = e.target.value;
                        updateSite((p) => ({
                          ...p,
                          news: p.news.map((n, i) => (i === idx ? { ...n, title: val } : n)),
                        }));
                      }}
                    />
                  </div>
                  <div style={{ display: "flex", gap: 6, alignItems: "flex-end" }}>
                    <div className="studio-field" style={{ flex: 1 }}>
                      <label htmlFor={`news-date-${idx}`}>날짜</label>
                      <input
                        id={`news-date-${idx}`}
                        className="studio-input"
                        type="date"
                        value={item.date}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSite((p) => ({
                            ...p,
                            news: p.news.map((n, i) => (i === idx ? { ...n, date: val } : n)),
                          }));
                        }}
                      />
                    </div>
                    <div className="studio-field" style={{ width: 110 }}>
                      <label htmlFor={`news-cat-${idx}`}>분류</label>
                      <select
                        id={`news-cat-${idx}`}
                        className="studio-select"
                        value={item.category}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSite((p) => ({
                            ...p,
                            news: p.news.map((n, i) => (i === idx ? { ...n, category: val } : n)),
                          }));
                        }}
                      >
                        {core.NEWS_CATEGORIES.map((c: string) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      className="studio-btn studio-btn-sm studio-btn-danger"
                      onClick={() =>
                        updateSite((p) => ({
                          ...p,
                          news: p.news.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      삭제
                    </button>
                  </div>
                </div>
                <div className="studio-field">
                  <label htmlFor={`news-summary-${idx}`}>요약</label>
                  <input
                    id={`news-summary-${idx}`}
                    className="studio-input"
                    value={item.summary}
                    placeholder="요약"
                    onChange={(e) => {
                      const val = e.target.value;
                      updateSite((p) => ({
                        ...p,
                        news: p.news.map((n, i) => (i === idx ? { ...n, summary: val } : n)),
                      }));
                    }}
                  />
                </div>
                <div className="studio-field">
                  <label htmlFor={`news-body-${idx}`}>본문</label>
                  <textarea
                    id={`news-body-${idx}`}
                    className="studio-textarea"
                    rows={2}
                    value={item.body}
                    placeholder="본문"
                    onChange={(e) => {
                      const val = e.target.value;
                      updateSite((p) => ({
                        ...p,
                        news: p.news.map((n, i) => (i === idx ? { ...n, body: val } : n)),
                      }));
                    }}
                  />
                </div>
              </div>
            ))}
          </section>
        )}

        {tab === "photos" && (
          <section className="studio-card" style={{ display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>홈페이지 사진 관리</h2>
            {core.PHOTO_SLOT_META.map(
              (slot: { key: string; label: string; hint: string }) => {
                const rawSlot = site.photos[slot.key] as unknown;
                const currentSrc =
                  typeof rawSlot === "string"
                    ? rawSlot
                    : rawSlot && typeof rawSlot === "object" && "src" in rawSlot
                    ? String((rawSlot as { src?: string }).src ?? "")
                    : "";
                return (
                  <div
                    key={slot.key}
                    className="studio-subcard"
                    style={{
                      display: "grid",
                      gridTemplateColumns: "88px minmax(0, 1fr)",
                      gap: 14,
                      alignItems: "center",
                    }}
                  >
                    <div
                      style={{
                        width: 88,
                        height: 64,
                        borderRadius: 8,
                        overflow: "hidden",
                        border: "1px solid var(--line)",
                        background: "rgba(18, 16, 15, 0.72)",
                        display: "grid",
                        placeItems: "center",
                        fontSize: 11,
                        color: "var(--muted)",
                      }}
                    >
                      {currentSrc ? (
                        <img
                          src={currentSrc}
                          alt={slot.label}
                          style={{ width: "100%", height: "100%", objectFit: "cover" }}
                        />
                      ) : (
                        <span>미등록</span>
                      )}
                    </div>
                    <div style={{ display: "grid", gap: 6 }}>
                      <label htmlFor={`photo-${slot.key}`} style={{ fontSize: 14, fontWeight: 700, color: "var(--ink)" }}>
                        {slot.label}
                      </label>
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>{slot.hint}</span>
                      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                        <input
                          id={`photo-${slot.key}`}
                          className="studio-input"
                          style={{ flex: 1, minWidth: 200 }}
                          value={currentSrc}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateSite((p) => ({
                              ...p,
                              photos: {
                                ...p.photos,
                                [slot.key]: {
                                  alt: p.photos[slot.key]?.alt ?? "",
                                  caption: p.photos[slot.key]?.caption ?? "",
                                  src: val,
                                },
                              },
                            }));
                          }}
                          placeholder="/assets/... 또는 https://..."
                        />
                        <label className="studio-btn studio-btn-sm" style={{ cursor: "pointer" }}>
                          사진 업로드
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            hidden
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handlePhotoUpload(slot.key, f);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  </div>
                );
              }
            )}
          </section>
        )}

        {tab === "bulletin" && (
          <section className="studio-card" style={{ display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>주보 기본 템플릿 설정</h2>
            <p className="studio-subtitle" style={{ marginTop: 0 }}>
              새 주보를 열 때 자동으로 채워지는 공통 기본값입니다.
            </p>
            <div className="studio-field-pair">
              <div className="studio-field">
                <label htmlFor="bd-title">기본 예배 제목</label>
                <input
                  id="bd-title"
                  className="studio-input"
                  value={String(bDefaults.service_title ?? "")}
                  onChange={(e) =>
                    updateBDefaults((p) => ({ ...p, service_title: e.target.value }))
                  }
                />
              </div>
              <div className="studio-field">
                <label htmlFor="bd-creed">기본 사도신경</label>
                <input
                  id="bd-creed"
                  className="studio-input"
                  value={String(bDefaults.creed ?? "")}
                  onChange={(e) => updateBDefaults((p) => ({ ...p, creed: e.target.value }))}
                />
              </div>
            </div>
            <div className="studio-field-pair">
              <div className="studio-field">
                <label htmlFor="bd-preacher">기본 설교자</label>
                <input
                  id="bd-preacher"
                  className="studio-input"
                  value={String(bDefaults.preacher ?? "")}
                  onChange={(e) =>
                    updateBDefaults((p) => ({ ...p, preacher: e.target.value }))
                  }
                />
              </div>
              <div className="studio-field">
                <label htmlFor="bd-benediction">기본 축도자</label>
                <input
                  id="bd-benediction"
                  className="studio-input"
                  value={String(bDefaults.benediction ?? "")}
                  onChange={(e) =>
                    updateBDefaults((p) => ({ ...p, benediction: e.target.value }))
                  }
                />
              </div>
            </div>
            <div className="studio-field">
              <label htmlFor="bd-offering">기본 온라인 헌금 안내</label>
              <textarea
                id="bd-offering"
                className="studio-textarea"
                rows={2}
                value={String(bDefaults.offering_info ?? "")}
                onChange={(e) =>
                  updateBDefaults((p) => ({ ...p, offering_info: e.target.value }))
                }
              />
            </div>
            {profile.role === "admin" ? (
              <div className="studio-field">
                <label htmlFor="bd-default-style">
                  기본 주보 디자인 <small>(관리자 전용 · /bulletin 전체에 단일 적용)</small>
                </label>
                <select
                  id="bd-default-style"
                  className="studio-input"
                  value={String(bDefaults.default_style ?? "minimal")}
                  onChange={(e) =>
                    updateBDefaults((p) => ({ ...p, default_style: e.target.value }))
                  }
                >
                  <option value="minimal">미니멀 (기본)</option>
                  <option value="default">기본</option>
                  <option value="classic">클래식</option>
                  <option value="split">분할형</option>
                </select>
              </div>
            ) : (
              <p className="studio-subtitle" style={{ margin: 0, fontSize: 12.5 }}>
                기본 주보 디자인은 관리자(admin) 계정만 변경할 수 있습니다. (현재 적용:{" "}
                <strong>
                  {bDefaults.default_style === "default"
                    ? "기본"
                    : bDefaults.default_style === "classic"
                    ? "클래식"
                    : bDefaults.default_style === "split"
                    ? "분할형"
                    : "미니멀"}
                </strong>
                )
              </p>
            )}
          </section>
        )}

        {tab === "ppt" && (
          <section className="studio-card" style={{ display: "grid", gap: 18 }}>
            <div className="studio-subcard" style={{ display: "grid", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>개역개정 성경 DB 관리</h2>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
                현재 Supabase <code>bible_verses</code> 등록 절 수:{" "}
                <strong style={{ color: "var(--ink)" }}>
                  {bibleCount === null ? "조회 중..." : `${bibleCount.toLocaleString()}절`}
                </strong>{" "}
                (조회된 장은 대한성서공회 개역개정에서 자동으로 캐시되며, JSON/CSV 일괄 임포트도 가능합니다.)
              </p>
              <div>
                <label
                  className="studio-btn studio-btn-sm studio-btn-primary"
                  style={{ cursor: "pointer" }}
                >
                  성경 JSON / CSV 일괄 임포트
                  <input
                    type="file"
                    accept=".json,.csv,application/json,text/csv"
                    hidden
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleBibleImport(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="studio-subcard" style={{ display: "grid", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>교회 기본 예배 PPT 템플릿 (.pptx)</h2>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
                저장 경로: <code>presentations/templates/default.pptx</code> · 상태:{" "}
                <strong style={{ color: "var(--ink)" }}>
                  {tplInfo === null
                    ? "확인 중..."
                    : tplInfo.exists
                    ? `등록됨 (${
                        tplInfo.size
                          ? `${(tplInfo.size / (1024 * 1024)).toFixed(1)} MB`
                          : "크기 확인 중"
                      })`
                    : "미등록"}
                </strong>
              </p>
              <div>
                <label className="studio-btn studio-btn-sm" style={{ cursor: "pointer" }}>
                  새 기본 .pptx 템플릿으로 교체 업로드
                  <input
                    type="file"
                    accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                    hidden
                    disabled={busy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleTemplateUpload(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </section>
        )}

        {tab === "accounts" && isAdmin && (
          <section className="studio-card" style={{ display: "grid", gap: 18 }}>
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>계정 생성 및 권한 관리</h2>
              <p className="studio-subtitle" style={{ marginTop: 4 }}>
                관리자(전체) · 운영팀(계정/백업 제외 전체) · 예배관리(대표기도/헌금위원 편집) · 방문자(대표기도/헌금위원 조회 전용) 4단계 권한을 설정할 수 있습니다.
              </p>
            </div>

            <form
              onSubmit={handleCreateAccount}
              className="studio-subcard"
              style={{ display: "grid", gap: 12 }}
            >
              <strong style={{ fontSize: 14 }}>+ 새 계정 만들기</strong>
              <div className="studio-field-pair">
                <div className="studio-field">
                  <label htmlFor="new-acct-username">아이디 (영문 소문자/숫자 2~32자)</label>
                  <input
                    id="new-acct-username"
                    className="studio-input"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="예: pastor"
                    required
                  />
                </div>
                <div className="studio-field">
                  <label htmlFor="new-acct-display">표시 이름</label>
                  <input
                    id="new-acct-display"
                    className="studio-input"
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="예: 신명규 목사"
                  />
                </div>
              </div>
              <div className="studio-field-pair">
                <div className="studio-field">
                  <label htmlFor="new-acct-password">비밀번호 (4자 이상)</label>
                  <input
                    id="new-acct-password"
                    className="studio-input"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="비밀번호 입력"
                    minLength={4}
                    required
                  />
                </div>
                <div className="studio-field">
                  <label htmlFor="new-acct-role">권한</label>
                  <select
                    id="new-acct-role"
                    className="studio-select"
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                  >
                    {ALL_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]} — {ROLE_DESCRIPTIONS[r]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <button
                  type="submit"
                  className="studio-btn studio-btn-sm studio-btn-primary"
                  disabled={busy}
                >
                  계정 생성
                </button>
              </div>
            </form>

            <div style={{ display: "grid", gap: 10 }}>
              <strong style={{ fontSize: 14 }}>등록된 계정 ({accounts.length}개)</strong>
              {accounts.map((acct) => {
                const isSelf = acct.id === currentUserId;
                return (
                  <div
                    key={acct.id}
                    className="studio-subcard"
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 12,
                    }}
                  >
                    <div style={{ display: "grid", gap: 3 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <strong style={{ fontSize: 14.5 }}>{acct.username}</strong>
                        <span style={{ fontSize: 13, color: "var(--muted)" }}>
                          {acct.display_name}
                        </span>
                        <span
                          className={`studio-badge ${
                            acct.role === "admin"
                              ? "studio-badge-green"
                              : acct.role === "ops"
                              ? "studio-badge-cream"
                              : "studio-badge-muted"
                          }`}
                        >
                          {ROLE_LABELS[acct.role] ?? acct.role}
                        </span>
                        {isSelf && (
                          <span className="studio-badge studio-badge-muted">현재 로그인</span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                      <select
                        aria-label={`${acct.username} 권한`}
                        className="studio-select"
                        style={{ width: 150, height: 34, fontSize: 12.5 }}
                        value={acct.role}
                        disabled={busy}
                        onChange={(e) =>
                          handleUpdateAccount(acct, {
                            role: e.target.value as UserRole,
                          })
                        }
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r} value={r}>
                            {ROLE_LABELS[r]} ({r})
                          </option>
                        ))}
                      </select>

                      <input
                        aria-label={`${acct.username} 새 비밀번호`}
                        className="studio-input"
                        type="password"
                        style={{ width: 140, padding: "6px 9px", fontSize: 12.5 }}
                        placeholder="새 비밀번호"
                        value={resetPwMap[acct.id] || ""}
                        onChange={(e) =>
                          setResetPwMap((p) => ({ ...p, [acct.id]: e.target.value }))
                        }
                      />
                      <button
                        type="button"
                        className="studio-btn studio-btn-sm"
                        disabled={busy || !(resetPwMap[acct.id] || "").trim()}
                        onClick={() =>
                          handleUpdateAccount(acct, {
                            new_password: resetPwMap[acct.id],
                          })
                        }
                      >
                        비번 변경
                      </button>

                      {!isSelf && (
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm studio-btn-danger"
                          disabled={busy}
                          onClick={() => handleDeleteAccount(acct)}
                        >
                          삭제
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === "inquiries" && (
          <section className="studio-card" style={{ display: "grid", gap: 16 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 10,
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: 16 }}>
                  문의 게시판 ({inquiries.length}건 · 미확인 {unreadInquiries}건)
                </h2>
                <p className="studio-subtitle" style={{ margin: "4px 0 0", fontSize: 12.5 }}>
                  추후 Google Apps Script 웹훅(<code>INQUIRY_WEBHOOK_URL</code>)을 연결하면 새 문의 접수 시 이메일 알림도 자동 발송됩니다.
                </p>
              </div>
              <button
                type="button"
                className="studio-btn studio-btn-sm"
                disabled={busy}
                onClick={loadInquiries}
              >
                새로고침
              </button>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <select
                aria-label="문의 분류 필터"
                className="studio-input"
                style={{ width: "auto", minWidth: 130 }}
                value={inqCategoryFilter}
                onChange={(e) =>
                  setInqCategoryFilter(e.target.value as "all" | "church" | "website")
                }
              >
                <option value="all">분류: 전체</option>
                <option value="church">교회 문의</option>
                <option value="website">홈페이지 개선</option>
              </select>
              <select
                aria-label="문의 상태 필터"
                className="studio-input"
                style={{ width: "auto", minWidth: 130 }}
                value={inqStatusFilter}
                onChange={(e) =>
                  setInqStatusFilter(
                    e.target.value as "all" | "new" | "in_progress" | "done"
                  )
                }
              >
                <option value="all">상태: 전체</option>
                <option value="new">미확인</option>
                <option value="in_progress">확인중</option>
                <option value="done">완료</option>
              </select>
            </div>

            {(() => {
              const filtered = inquiries.filter((row) => {
                if (inqCategoryFilter !== "all" && row.category !== inqCategoryFilter) return false;
                if (inqStatusFilter !== "all" && row.status !== inqStatusFilter) return false;
                return true;
              });
              if (filtered.length === 0) {
                return (
                  <p style={{ margin: 0, fontSize: 13.5, color: "var(--muted)" }}>
                    조건에 해당하는 문의 내역이 없습니다.
                  </p>
                );
              }
              return (
                <div style={{ display: "grid", gap: 12 }}>
                  {filtered.map((row) => (
                    <div
                      key={row.id}
                      className="studio-subcard"
                      style={{ display: "grid", gap: 10 }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          flexWrap: "wrap",
                          gap: 8,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                          <span
                            className={`studio-badge ${
                              row.category === "website"
                                ? "studio-badge-cream"
                                : "studio-badge-green"
                            }`}
                          >
                            {row.category === "website" ? "홈페이지 개선" : "교회 문의"}
                          </span>
                          <span className="studio-badge">
                            {row.status === "done"
                              ? "완료"
                              : row.status === "in_progress"
                              ? "확인중"
                              : "미확인"}
                          </span>
                          <strong style={{ fontSize: 14 }}>{row.name}</strong>
                          {row.contact && (
                            <span style={{ fontSize: 12.5, color: "var(--muted)" }}>
                              · {row.contact}
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: 12, color: "var(--muted)" }}>
                          {formatKstTimestamp(row.created_at)}
                        </span>
                      </div>

                      <div
                        style={{
                          whiteSpace: "pre-line",
                          fontSize: 13.5,
                          lineHeight: 1.6,
                          padding: "10px 12px",
                          borderRadius: 8,
                          background: "rgba(255, 255, 255, 0.7)",
                          border: "1px solid var(--line)",
                        }}
                      >
                        {row.message}
                      </div>

                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <select
                          aria-label="처리 상태"
                          className="studio-input"
                          style={{ width: 110 }}
                          value={inqStatusMap[row.id] ?? row.status}
                          onChange={(e) =>
                            setInqStatusMap((p) => ({
                              ...p,
                              [row.id]: e.target.value as "new" | "in_progress" | "done",
                            }))
                          }
                        >
                          <option value="new">미확인</option>
                          <option value="in_progress">확인중</option>
                          <option value="done">완료</option>
                        </select>
                        <input
                          type="text"
                          className="studio-input"
                          style={{ flex: 1, minWidth: 180 }}
                          placeholder="관리자 메모 (내부용)"
                          value={inqNoteMap[row.id] ?? row.admin_note}
                          onChange={(e) =>
                            setInqNoteMap((p) => ({ ...p, [row.id]: e.target.value }))
                          }
                        />
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm studio-btn-primary"
                          disabled={busy}
                          onClick={() => handleSaveInquiry(row.id)}
                        >
                          저장
                        </button>
                        <button
                          type="button"
                          className="studio-btn studio-btn-sm studio-btn-danger"
                          disabled={busy}
                          onClick={() => handleDeleteInquiry(row.id)}
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </section>
        )}

        {tab === "utility" && <UtilityDownloadContent embedded />}

        {tab === "backup" && allowBackup && (
          <section className="studio-card" style={{ display: "grid", gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>사이트 설정 백업 · 복원</h2>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button type="button" className="studio-btn" onClick={handleExportJson}>
                JSON 백업 다운로드
              </button>
              <label className="studio-btn" style={{ cursor: "pointer" }}>
                JSON 파일 불러오기
                <input
                  type="file"
                  accept="application/json"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleImportJson(f);
                  }}
                />
              </label>
              <button
                type="button"
                className="studio-btn studio-btn-danger"
                onClick={() => {
                  if (window.confirm("사이트 설정을 기본값으로 되돌릴까요?")) {
                    updateSite(
                      () => core.normalizeChurchData(core.DEFAULT_CHURCH_DATA) as ChurchSiteData
                    );
                    setMsg("기본값으로 복원했습니다. '사이트 설정 저장'을 눌러 적용하세요.");
                  }
                }}
              >
                기본값 초기화
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
