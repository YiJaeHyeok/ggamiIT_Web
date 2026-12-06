"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import "@/styles/studio-theme.css";
import {
  ANCHOR_SUNDAY,
  computeRollingRosterSchedule,
  formatKoreanDate,
  upcomingSunday,
} from "@/lib/prayer-schedule";

interface RosterMember {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
  note: string;
}

export function PrayerManager() {
  const [roster, setRoster] = useState<RosterMember[]>([]);
  const [newName, setNewName] = useState("");
  const [newPosition, setNewPosition] = useState("");
  const [newNote, setNewNote] = useState("");
  const [swapSource, setSwapSource] = useState<RosterMember | null>(null);
  const [swapTargetId, setSwapTargetId] = useState<string>("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const loadRoster = useCallback(async () => {
    try {
      const res = await fetch("/api/prayer/roster");
      if (res.ok) {
        const j = await res.json();
        setRoster(j.roster ?? []);
      }
    } catch {
      setErr("대표기도 명단을 불러오지 못했습니다.");
    }
  }, []);

  useEffect(() => {
    loadRoster();
  }, [loadRoster]);

  const rollingRows = useMemo(
    () => computeRollingRosterSchedule(roster.length),
    [roster.length]
  );

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const payload: { name: string; note: string; position?: number } = {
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
          await loadRoster();
        }
        setMsg(
          `'${j.member.name}' 님이 ${j.member.sort_order}번 순번으로 추가되었습니다.`
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleConfirmSwap() {
    if (!swapSource || !swapTargetId) return;
    const targetMember = roster.find((m) => m.id === swapTargetId);
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/prayer/roster", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ swap: [swapSource.id, swapTargetId] }),
      });
      const j = await res.json();
      if (!res.ok) {
        setErr(j.error || "순번 교체에 실패했습니다.");
      } else {
        setRoster(j.roster ?? []);
        setMsg(
          `'${swapSource.name}' ↔ '${targetMember?.name ?? ""}' 순번과 예정 날짜가 교체되었습니다.`
        );
        setSwapSource(null);
        setSwapTargetId("");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteMember(member: RosterMember) {
    if (!window.confirm(`'${member.name}' 님을 명단에서 삭제할까요?`)) return;
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch(
        `/api/prayer/roster?id=${encodeURIComponent(member.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setErr("삭제에 실패했습니다.");
      } else {
        setMsg(`'${member.name}' 님이 명단에서 삭제되었습니다.`);
        await loadRoster();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="yeje-studio-theme">
      <div className="studio-container-narrow" style={{ display: "grid", gap: 18 }}>
        <section className="studio-card" style={{ display: "grid", gap: 18 }}>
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
              <h1 className="studio-title">대표기도 로테이션</h1>
              <p className="studio-subtitle">
                총 {roster.length}명 · 기준 주일 {formatKoreanDate(ANCHOR_SUNDAY)} · 다가오는 주일{" "}
                <strong style={{ color: "var(--accent)" }}>
                  {formatKoreanDate(upcomingSunday())}
                </strong>
              </p>
            </div>
          </div>

          {msg && <div className="studio-alert-ok">{msg}</div>}
          {err && <div className="studio-alert-err">{err}</div>}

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
              placeholder="이름 (예: 홍길동 집사)"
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

          {roster.length === 0 ? (
            <div
              className="studio-subcard"
              style={{ textAlign: "center", padding: "32px 18px", display: "grid", gap: 6 }}
            >
              <strong style={{ fontSize: 15, color: "var(--ink)" }}>
                등록된 대표기도 명단이 없습니다
              </strong>
              <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>
                위 입력란에 이름과 직분(예: 이종성 장로)을 입력해 첫 번째 순번을 추가해 주세요.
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
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>

      {swapSource && (
        <div
          className="studio-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="swap-modal-title"
          onClick={() => setSwapSource(null)}
        >
          <div className="studio-modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 id="swap-modal-title">대표기도 순번 교체</h3>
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
