"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import "@/styles/studio-theme.css";
import type { UserProfile } from "@/lib/auth";
import { canEditPrayerRoster, canManagePrayerSnapshots } from "@/lib/roles";
import {
  computeRollingRosterSchedule,
  formatKoreanDate,
  formatKstTimestamp,
  getAnchorForType,
  normalizeRosterType,
  upcomingSunday,
  type RosterType,
} from "@/lib/prayer-schedule";

interface RosterMember {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  note: string;
  roster_type?: RosterType;
}

interface RosterSnapshot {
  id: string;
  roster_type?: RosterType;
  action: string;
  summary: string;
  created_by_name: string;
  roster_snapshot: Array<{
    id?: string;
    name: string;
    sort_order: number;
    is_active?: boolean;
    note?: string;
  }>;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  move: "수동 순서 변경",
  swap: "1:1 교체",
  add: "명단 추가",
  delete: "명단 삭제",
  restore: "복구",
  manual: "수동 백업",
};

const SUBTAB_META: Record<
  RosterType,
  { label: string; title: string; placeholder: string; filePrefix: string }
> = {
  prayer: {
    label: "대표기도",
    title: "대표기도 로테이션",
    placeholder: "이름 (예: 홍길동 집사)",
    filePrefix: "yeje-prayer-roster",
  },
  offering: {
    label: "헌금위원",
    title: "헌금위원 로테이션",
    placeholder: "이름 (예: 유경미집사)",
    filePrefix: "yeje-offering-roster",
  },
};

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function buildCsvContent(
  rows: Array<{ num: number; name: string; date?: string; note?: string }>
): string {
  const escapeCsv = (v: string) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const header = ["순번", "이름", "예정 주일", "메모"].map(escapeCsv).join(",");
  const lines = rows.map((r) =>
    [String(r.num), r.name, r.date || "", r.note || ""].map(escapeCsv).join(",")
  );
  // UTF-8 BOM so Microsoft Excel opens Korean characters cleanly
  return "\uFEFF" + [header, ...lines].join("\r\n");
}

function buildTextContent(
  title: string,
  rows: Array<{ num: number; name: string; date?: string; note?: string }>
): string {
  const lines = [
    `[${title}]`,
    `생성 시각: ${formatKstTimestamp(new Date().toISOString())}`,
    `총 인원: ${rows.length}명`,
    "----------------------------------------",
    ...rows.map(
      (r) =>
        `${String(r.num).padStart(2, " ")}. ${r.name}${r.date ? `  |  ${r.date}` : ""}${
          r.note ? `  (${r.note})` : ""
        }`
    ),
  ];
  return lines.join("\r\n");
}

export function PrayerManager({ profile }: { profile: UserProfile }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const canEdit = canEditPrayerRoster(profile.role);
  const canSnapshots = canManagePrayerSnapshots(profile.role);

  const initialSub = normalizeRosterType(searchParams.get("sub"));
  const [subTab, setSubTab] = useState<RosterType>(initialSub);

  const [roster, setRoster] = useState<RosterMember[]>([]);
  const [snapshots, setSnapshots] = useState<RosterSnapshot[]>([]);
  const [showSnapshots, setShowSnapshots] = useState(false);

  const [newName, setNewName] = useState("");
  const [newPosition, setNewPosition] = useState("");
  const [newNote, setNewNote] = useState("");

  const [swapSource, setSwapSource] = useState<RosterMember | null>(null);
  const [swapTargetId, setSwapTargetId] = useState<string>("");

  const [moveSource, setMoveSource] = useState<{
    member: RosterMember;
    currentNum: number;
  } | null>(null);
  const [moveTargetPos, setMoveTargetPos] = useState<string>("");

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const paramSub = normalizeRosterType(searchParams.get("sub"));
    setSubTab(paramSub);
  }, [searchParams]);

  const meta = SUBTAB_META[subTab];
  const anchorSunday = getAnchorForType(subTab);

  function handleSelectSubTab(nextTab: RosterType) {
    if (nextTab === subTab) return;
    setSubTab(nextTab);
    setMsg("");
    setErr("");
    setSwapSource(null);
    setMoveSource(null);
    const params = new URLSearchParams(searchParams.toString());
    params.set("sub", nextTab);
    router.replace(`/prayer?${params.toString()}`, { scroll: false });
  }

  const loadRoster = useCallback(async (type: RosterType) => {
    try {
      const res = await fetch(`/api/prayer/roster?type=${encodeURIComponent(type)}`);
      if (res.ok) {
        const j = await res.json();
        setRoster(j.roster ?? []);
      }
    } catch {
      setErr(`${SUBTAB_META[type].label} 명단을 불러오지 못했습니다.`);
    }
  }, []);

  const loadSnapshots = useCallback(
    async (type: RosterType) => {
      if (!canSnapshots) return;
      try {
        const res = await fetch(`/api/prayer/snapshots?type=${encodeURIComponent(type)}`);
        if (res.ok) {
          const j = await res.json();
          setSnapshots(j.snapshots ?? []);
        }
      } catch {
        // ignore
      }
    },
    [canSnapshots]
  );

  useEffect(() => {
    loadRoster(subTab);
    if (canSnapshots) loadSnapshots(subTab);
  }, [subTab, loadRoster, loadSnapshots, canSnapshots]);

  const rollingRows = useMemo(
    () => computeRollingRosterSchedule(roster.length, undefined, subTab),
    [roster.length, subTab]
  );

  function handleExportCurrent(format: "csv" | "txt") {
    const todayTag = new Date().toISOString().slice(0, 10);
    const rows = rollingRows.map((r) => {
      const m = roster[r.rosterIdx];
      return {
        num: r.originalNumber,
        name: m?.name ?? "",
        date: r.label,
        note: m?.note ?? "",
      };
    });
    if (format === "csv") {
      downloadFile(
        `${meta.filePrefix}-${todayTag}.csv`,
        buildCsvContent(rows),
        "text/csv;charset=utf-8;"
      );
    } else {
      downloadFile(
        `${meta.filePrefix}-${todayTag}.txt`,
        buildTextContent(`YEJE 교회 ${meta.title} 명단`, rows),
        "text/plain;charset=utf-8;"
      );
    }
  }

  function handleExportSnapshot(snap: RosterSnapshot, format: "csv" | "txt") {
    const dateTag = snap.created_at.slice(0, 10);
    const rows = (snap.roster_snapshot ?? []).map((m, idx) => ({
      num: m.sort_order || idx + 1,
      name: m.name,
      note: m.note || "",
    }));
    if (format === "csv") {
      downloadFile(
        `${meta.filePrefix}-snapshot-${dateTag}-${snap.id.slice(0, 6)}.csv`,
        buildCsvContent(rows),
        "text/csv;charset=utf-8;"
      );
    } else {
      downloadFile(
        `${meta.filePrefix}-snapshot-${dateTag}-${snap.id.slice(0, 6)}.txt`,
        buildTextContent(
          `스냅샷(${meta.label}): ${snap.summary || ACTION_LABELS[snap.action] || snap.action}`,
          rows
        ),
        "text/plain;charset=utf-8;"
      );
    }
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || !newName.trim()) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const payload: {
        roster_type: RosterType;
        name: string;
        note: string;
        position?: number;
      } = {
        roster_type: subTab,
        name: newName.trim(),
        note: newNote.trim(),
      };
      if (newPosition.trim() !== "") {
        const parsedPos = Number(newPosition.trim());
        if (!Number.isInteger(parsedPos) || parsedPos < 1) {
          setErr("순번은 1 이상의 숫자로 입력해주세요.");
          return;
        }
        payload.position = parsedPos;
      }

      const res = await fetch("/api/prayer/roster", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "명단 추가에 실패했습니다.");
      } else {
        setNewName("");
        setNewPosition("");
        setNewNote("");
        if (Array.isArray(j.roster)) {
          setRoster(j.roster);
        } else {
          await loadRoster(subTab);
        }
        await loadSnapshots(subTab);
        setMsg(
          `[${meta.label}] '${j.member.name}' 님이 ${j.member.sort_order}번 순번으로 추가되었습니다. (변경 전 스냅샷 자동 백업 완료)`
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmMove() {
    if (!canEdit || !moveSource) return;
    const toPos = Number(moveTargetPos.trim());
    if (!Number.isInteger(toPos) || toPos < 1 || toPos > roster.length) {
      setErr(`이동할 순번은 1~${roster.length} 사이 숫자로 입력해주세요.`);
      return;
    }
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/prayer/roster", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roster_type: subTab,
          move: { id: moveSource.member.id, toPosition: toPos },
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "순서 변경에 실패했습니다.");
      } else {
        setRoster(j.roster ?? []);
        await loadSnapshots(subTab);
        setMsg(
          `[${meta.label}] '${moveSource.member.name}' 님이 ${j.fromPosition}번 → ${j.toPosition}번으로 이동되었습니다. (변경 전 스냅샷 자동 백업 완료)`
        );
        setMoveSource(null);
        setMoveTargetPos("");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmSwap() {
    if (!canEdit || !swapSource || !swapTargetId) return;
    const targetMember = roster.find((m) => m.id === swapTargetId);
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/prayer/roster", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roster_type: subTab,
          swap: [swapSource.id, swapTargetId],
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "순번 교체에 실패했습니다.");
      } else {
        setRoster(j.roster ?? []);
        await loadSnapshots(subTab);
        setMsg(
          `[${meta.label}] '${swapSource.name}' ↔ '${targetMember?.name ?? ""}' 순번과 예정 날짜가 교체되었습니다. (변경 전 스냅샷 자동 백업 완료)`
        );
        setSwapSource(null);
        setSwapTargetId("");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteMember(member: RosterMember) {
    if (!canEdit) return;
    if (!window.confirm(`[${meta.label}] '${member.name}' 님을 명단에서 삭제할까요?`)) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch(
        `/api/prayer/roster?id=${encodeURIComponent(member.id)}&type=${encodeURIComponent(subTab)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setErr("삭제에 실패했습니다.");
      } else {
        setMsg(
          `[${meta.label}] '${member.name}' 님이 명단에서 삭제되었습니다. (변경 전 스냅샷 자동 백업 완료)`
        );
        await loadRoster(subTab);
        await loadSnapshots(subTab);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateManualSnapshot() {
    if (!canSnapshots) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/prayer/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "manual", roster_type: subTab }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "스냅샷 저장 실패");
      } else {
        setMsg(`현재 ${meta.label} 명단 스냅샷이 DB에 저장되었습니다.`);
        await loadSnapshots(subTab);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRestoreSnapshot(snap: RosterSnapshot) {
    if (!canSnapshots) return;
    if (
      !window.confirm(
        `[${formatKstTimestamp(snap.created_at)}] ${meta.label} 스냅샷(${snap.roster_snapshot.length}명)으로 현재 명단을 복구할까요?\n(복구 직전 현재 명단도 자동 백업됩니다)`
      )
    ) {
      return;
    }
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/prayer/snapshots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "restore",
          roster_type: subTab,
          snapshotId: snap.id,
        }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "스냅샷 복구 실패");
      } else {
        setRoster(j.roster ?? []);
        await loadSnapshots(subTab);
        setMsg(
          `${meta.label} 스냅샷(${formatKstTimestamp(snap.created_at)})으로 명단이 복구되었습니다.`
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="yeje-studio-theme">
      <div className="studio-container-narrow" style={{ display: "grid", gap: 18 }}>
        <section className="studio-card" style={{ display: "grid", gap: 18 }}>
          {/* Sub-tabs: 대표기도 / 헌금위원 */}
          <div
            className="studio-tabs"
            role="tablist"
            aria-label="대표기도 및 헌금위원 서브탭"
            style={{ width: "fit-content" }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "prayer"}
              className={`studio-tab ${subTab === "prayer" ? "active" : ""}`}
              onClick={() => handleSelectSubTab("prayer")}
            >
              대표기도
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "offering"}
              className={`studio-tab ${subTab === "offering" ? "active" : ""}`}
              onClick={() => handleSelectSubTab("offering")}
            >
              헌금위원
            </button>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <h1 className="studio-title">{meta.title}</h1>
                {!canEdit && (
                  <span className="studio-badge studio-badge-muted">조회 전용 (방문자)</span>
                )}
              </div>
              <p className="studio-subtitle">
                총 {roster.length}명 ·{" "}
                {subTab === "offering"
                  ? "기준 주일 2026년 12월 13일 (3번 시작)"
                  : `기준 주일 ${formatKoreanDate(anchorSunday)}`}{" "}
                · 다가오는 주일{" "}
                <strong style={{ color: "var(--accent)" }}>
                  {formatKoreanDate(upcomingSunday())}
                </strong>
              </p>
            </div>

            {canEdit && !canSnapshots && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                <button
                  type="button"
                  className="studio-btn studio-btn-sm"
                  disabled={roster.length === 0}
                  onClick={() => handleExportCurrent("csv")}
                >
                  Excel(.csv) 백업
                </button>
                <button
                  type="button"
                  className="studio-btn studio-btn-sm"
                  disabled={roster.length === 0}
                  onClick={() => handleExportCurrent("txt")}
                >
                  텍스트(.txt) 백업
                </button>
              </div>
            )}
          </div>

          {msg && <div className="studio-alert-ok">{msg}</div>}
          {err && <div className="studio-alert-err">{err}</div>}

          {canEdit && (
            <form
              onSubmit={handleAddMember}
              style={{
                display: "grid",
                gridTemplateColumns: "92px minmax(0, 1.2fr) minmax(0, 1fr) auto",
                gap: 8,
                alignItems: "center",
              }}
            >
              <input
                className="studio-input"
                type="number"
                min={1}
                max={roster.length + 1}
                value={newPosition}
                onChange={(e) => setNewPosition(e.target.value)}
                placeholder={`순번 (${roster.length + 1})`}
                aria-label="삽입할 순번 (선택)"
                title="원하는 순번을 넣으면 기존 해당 순번부터 한 칸씩 뒤로 밀립니다"
              />
              <input
                className="studio-input"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={meta.placeholder}
                maxLength={60}
                required
              />
              <input
                className="studio-input"
                type="text"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder="메모 (선택)"
                maxLength={200}
              />
              <button
                type="submit"
                className="studio-btn studio-btn-primary"
                disabled={busy}
              >
                + 명단에 추가
              </button>
            </form>
          )}

          {canSnapshots && (
            <div className="studio-subcard" style={{ padding: 0, overflow: "hidden" }}>
              <div
                role="button"
                tabIndex={0}
                aria-expanded={showSnapshots}
                onClick={() => setShowSnapshots((v) => !v)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setShowSnapshots((v) => !v);
                  }
                }}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 8,
                  padding: "11px 14px",
                  cursor: "pointer",
                  userSelect: "none",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                  <span
                    aria-hidden="true"
                    style={{
                      fontSize: 13,
                      color: "var(--accent, #f1dab3)",
                      width: 14,
                      display: "inline-block",
                      textAlign: "center",
                    }}
                  >
                    {showSnapshots ? "▾" : "▸"}
                  </span>
                  <strong style={{ fontSize: 13.5, color: "var(--ink)" }}>
                    백업 · 스냅샷 이력 ({snapshots.length}건)
                  </strong>
                  {!showSnapshots && (
                    <span style={{ fontSize: 12, color: "var(--muted)" }}>
                      — 클릭하여 펼치기
                    </span>
                  )}
                </div>

                <div
                  style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="studio-btn studio-btn-sm studio-btn-primary"
                    disabled={busy}
                    onClick={handleCreateManualSnapshot}
                  >
                    + 수동 백업
                  </button>
                  <button
                    type="button"
                    className="studio-btn studio-btn-sm"
                    disabled={roster.length === 0}
                    onClick={() => handleExportCurrent("csv")}
                  >
                    CSV
                  </button>
                  <button
                    type="button"
                    className="studio-btn studio-btn-sm"
                    disabled={roster.length === 0}
                    onClick={() => handleExportCurrent("txt")}
                  >
                    TXT
                  </button>
                </div>
              </div>

              {showSnapshots && (
                <div
                  style={{
                    borderTop: "1px solid var(--line)",
                    padding: "12px 14px",
                    display: "grid",
                    gap: 10,
                  }}
                >
                  <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>
                    {meta.label} 순번을 수동 변경·교체·추가·삭제할 때마다 변경 직전 명단이 자동 백업됩니다.
                  </p>

                  {snapshots.length === 0 ? (
                    <p style={{ margin: 0, fontSize: 12.5, color: "var(--muted)" }}>
                      아직 저장된 {meta.label} 스냅샷이 없습니다. 수동 변경 시 자동으로 기록되거나 위 버튼으로 저장할 수 있습니다.
                    </p>
                  ) : (
                    <div style={{ display: "grid", gap: 8, maxHeight: 280, overflowY: "auto" }}>
                      {snapshots.map((snap) => (
                        <div
                          key={snap.id}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 8,
                            padding: "10px 12px",
                            borderRadius: 10,
                            border: "1px solid var(--line)",
                            background: "rgba(22, 20, 19, 0.55)",
                          }}
                        >
                          <div style={{ minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                              <span className="studio-badge studio-badge-cream">
                                {ACTION_LABELS[snap.action] ?? snap.action}
                              </span>
                              <strong style={{ fontSize: 13, color: "var(--ink)" }}>
                                {snap.summary || "스냅샷"}
                              </strong>
                            </div>
                            <div style={{ fontSize: 11.5, color: "var(--muted)", marginTop: 3 }}>
                              {formatKstTimestamp(snap.created_at)} · 작업자: {snap.created_by_name || "-"} ·{" "}
                              {(snap.roster_snapshot ?? []).length}명
                            </div>
                          </div>
                          <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                            <button
                              type="button"
                              className="studio-btn studio-btn-sm"
                              onClick={() => handleExportSnapshot(snap, "csv")}
                            >
                              CSV
                            </button>
                            <button
                              type="button"
                              className="studio-btn studio-btn-sm"
                              onClick={() => handleExportSnapshot(snap, "txt")}
                            >
                              TXT
                            </button>
                            <button
                              type="button"
                              className="studio-btn studio-btn-sm studio-btn-primary"
                              disabled={busy}
                              onClick={() => handleRestoreSnapshot(snap)}
                            >
                              복구
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {roster.length === 0 ? (
            <div
              className="studio-subcard"
              style={{ textAlign: "center", padding: "32px 18px", display: "grid", gap: 6 }}
            >
              <strong style={{ fontSize: 15, color: "var(--ink)" }}>
                등록된 {meta.label} 명단이 없습니다
              </strong>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
                {canEdit
                  ? `위 입력란에 이름과 직분을 입력해 첫 번째 ${meta.label} 순번을 추가해 주세요.`
                  : "관리자 또는 예배관리 담당자가 명단을 등록하면 여기에 표시됩니다."}
              </p>
            </div>
          ) : (
            <ol
              style={{
                listStyle: "none",
                margin: 0,
                padding: 0,
                display: "grid",
                gap: 8,
              }}
            >
              {rollingRows.map((row) => {
                const member = roster[row.rosterIdx];
                if (!member) return null;
                return (
                  <li
                    key={member.id}
                    className={`prayer-row ${row.badge === "next" ? "is-next" : ""}`}
                  >
                    <div className="prayer-row-left">
                      <span className="prayer-num">{row.originalNumber}</span>
                      <div>
                        <strong style={{ fontSize: 14.5, color: "var(--ink)" }}>
                          {member.name}
                        </strong>
                        {member.note && (
                          <div style={{ fontSize: 12, color: "var(--muted)", marginTop: 2 }}>
                            {member.note}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="prayer-row-right">
                      <span className="prayer-date">{row.label}</span>
                      {row.badge === "today" && (
                        <span className="studio-badge studio-badge-green">이번 주</span>
                      )}
                      {row.badge === "next" && (
                        <span className="studio-badge studio-badge-cream">다음 주일</span>
                      )}
                      {canEdit && (
                        <>
                          <button
                            type="button"
                            className="studio-btn studio-btn-sm"
                            disabled={busy || roster.length < 2}
                            onClick={() => {
                              setMoveSource({ member, currentNum: row.originalNumber });
                              setMoveTargetPos(String(row.originalNumber));
                            }}
                          >
                            순서 변경
                          </button>
                          <button
                            type="button"
                            className="studio-btn studio-btn-sm"
                            disabled={busy || roster.length < 2}
                            onClick={() => {
                              setSwapSource(member);
                              const firstOther = rollingRows
                                .map((r) => roster[r.rosterIdx])
                                .find((m) => m && m.id !== member.id);
                              setSwapTargetId(firstOther?.id ?? "");
                            }}
                          >
                            교체
                          </button>
                          <button
                            type="button"
                            className="studio-btn studio-btn-sm studio-btn-danger"
                            disabled={busy}
                            onClick={() => handleDeleteMember(member)}
                          >
                            삭제
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {/* Manual Move Modal */}
      {moveSource && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="move-modal-title"
          onClick={() => setMoveSource(null)}
        >
          <div className="studio-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 id="move-modal-title">{meta.label} 수동 순서 변경</h3>
            <p>
              <strong style={{ color: "#f1dab3" }}>
                {moveSource.currentNum}. {moveSource.member.name}
              </strong>{" "}
              님을 몇 번 순번으로 이동할까요? 사이 인원은 자동으로 한 칸씩 밀립니다.
              <br />
              <span style={{ fontSize: 12, color: "var(--muted)" }}>
                변경 직전 명단이 스냅샷으로 자동 백업됩니다.
              </span>
            </p>
            <div className="studio-field">
              <label htmlFor="move-target-pos">이동할 순번 (1 ~ {roster.length})</label>
              <input
                id="move-target-pos"
                className="studio-input"
                type="number"
                min={1}
                max={roster.length}
                value={moveTargetPos}
                onChange={(e) => setMoveTargetPos(e.target.value)}
                autoFocus
              />
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              <button
                type="button"
                className="studio-btn studio-btn-sm"
                onClick={() => handleExportCurrent("csv")}
              >
                변경 전 CSV 백업
              </button>
              <button
                type="button"
                className="studio-btn studio-btn-sm"
                onClick={() => handleExportCurrent("txt")}
              >
                변경 전 TXT 백업
              </button>
            </div>
            <div className="studio-modal-actions">
              <button
                type="button"
                className="studio-btn studio-btn-sm"
                onClick={() => setMoveSource(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="studio-btn studio-btn-sm studio-btn-primary"
                disabled={busy || !moveTargetPos}
                onClick={handleConfirmMove}
              >
                순서 변경 확정
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1:1 Swap Modal */}
      {swapSource && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-modal-title"
          onClick={() => setSwapSource(null)}
        >
          <div className="studio-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 id="swap-modal-title">{meta.label} 순번 교체</h3>
            <p>
              <strong style={{ color: "#f1dab3" }}>{swapSource.name}</strong> 님과 순번 및
              예정 주일 날짜를 맞바꿀 분을 선택하세요.
            </p>
            <div className="studio-field">
              <label htmlFor="swap-target-select">교체 대상</label>
              <select
                id="swap-target-select"
                className="studio-select"
                value={swapTargetId}
                onChange={(e) => setSwapTargetId(e.target.value)}
              >
                {rollingRows.map((row) => {
                  const m = roster[row.rosterIdx];
                  if (!m || m.id === swapSource.id) return null;
                  return (
                    <option key={m.id} value={m.id}>
                      {row.originalNumber}. {m.name} ({row.label})
                    </option>
                  );
                })}
              </select>
            </div>
            <div className="studio-modal-actions">
              <button
                type="button"
                className="studio-btn studio-btn-sm"
                onClick={() => setSwapSource(null)}
              >
                취소
              </button>
              <button
                type="button"
                className="studio-btn studio-btn-sm studio-btn-primary"
                disabled={busy || !swapTargetId}
                onClick={handleConfirmSwap}
              >
                순번 교체 확정
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
