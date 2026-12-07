"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  BIBLE_BOOKS_META,
  searchBibleBooks,
  type BibleBookMeta,
} from "@/lib/bible-meta";

let cachedBooks: BibleBookMeta[] | null = null;

interface ScripturePickerProps {
  onApply: (reference: string, mode: "replace" | "append") => void;
}

export function ScripturePicker({ onApply }: ScripturePickerProps) {
  const [books, setBooks] = useState<BibleBookMeta[]>(() => cachedBooks ?? BIBLE_BOOKS_META);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [selectedBook, setSelectedBook] = useState<BibleBookMeta>(
    () => (cachedBooks ?? BIBLE_BOOKS_META)[4] // 신명기 default
  );
  const [chapter, setChapter] = useState(1);
  const [fromVerse, setFromVerse] = useState(1);
  const [toVerse, setToVerse] = useState(1);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (cachedBooks) return;
    let active = true;
    fetch("/api/bible/meta")
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (active && Array.isArray(json?.books) && json.books.length > 0) {
          cachedBooks = json.books;
          setBooks(json.books);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const matches = useMemo(() => searchBibleBooks(query, books).slice(0, 10), [query, books]);
  const maxChapter = selectedBook.chapters.length;
  const maxVerse = selectedBook.chapters[Math.min(chapter, maxChapter) - 1] ?? 1;

  function chooseBook(book: BibleBookMeta) {
    setSelectedBook(book);
    setQuery(book.name);
    setOpen(false);
    setHighlightIdx(0);
    const nextCh = 1;
    const nextMaxV = book.chapters[0] ?? 1;
    setChapter(nextCh);
    setFromVerse(1);
    setToVerse(Math.min(1, nextMaxV));
  }

  function handleChapterChange(nextCh: number) {
    const clampedCh = Math.max(1, Math.min(nextCh, maxChapter));
    const nextMaxV = selectedBook.chapters[clampedCh - 1] ?? 1;
    setChapter(clampedCh);
    setFromVerse(1);
    setToVerse(Math.min(1, nextMaxV));
  }

  function handleFromVerseChange(nextFrom: number) {
    const clampedFrom = Math.max(1, Math.min(nextFrom, maxVerse));
    setFromVerse(clampedFrom);
    if (toVerse < clampedFrom) {
      setToVerse(clampedFrom);
    }
  }

  function handleToVerseChange(nextTo: number) {
    const clampedTo = Math.max(fromVerse, Math.min(nextTo, maxVerse));
    setToVerse(clampedTo);
  }

  const formattedRef =
    fromVerse === toVerse
      ? `${selectedBook.name} ${chapter}:${fromVerse}`
      : `${selectedBook.name} ${chapter}:${fromVerse}-${toVerse}`;

  return (
    <div
      ref={wrapRef}
      className="studio-subcard"
      style={{
        marginTop: 6,
        padding: "9px 10px",
        display: "grid",
        gap: 7,
        background: "rgba(18, 16, 15, 0.52)",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontSize: 11.5, fontWeight: 700, color: "var(--accent, #f1dab3)" }}>
          성경 구절 빠른 선택 (/ppt 자동 조회 호환)
        </span>
        <span style={{ fontSize: 11.5, color: "var(--muted)" }}>
          미리보기: <strong style={{ color: "var(--ink)" }}>{formattedRef}</strong>
        </span>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(115px, 1.4fr) 72px 72px 72px",
          gap: 6,
          alignItems: "center",
        }}
      >
        {/* Book partial-match autocomplete */}
        <div style={{ position: "relative" }}>
          <input
            type="text"
            aria-label="성경 책 이름 검색"
            className="studio-input"
            style={{ padding: "6px 9px", fontSize: 12.5, height: 34 }}
            value={query}
            placeholder="책 검색 (창, 신, 명기...)"
            onFocus={() => {
              setOpen(true);
              setHighlightIdx(0);
            }}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
              setHighlightIdx(0);
            }}
            onKeyDown={(e) => {
              if (!open && (e.key === "ArrowDown" || e.key === "Enter")) {
                setOpen(true);
                return;
              }
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setHighlightIdx((i) => Math.min(i + 1, Math.max(0, matches.length - 1)));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setHighlightIdx((i) => Math.max(0, i - 1));
              } else if (e.key === "Enter") {
                if (open && matches.length > 0) {
                  e.preventDefault();
                  chooseBook(matches[Math.min(highlightIdx, matches.length - 1)]);
                }
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          />
          {open && (
            <ul
              role="listbox"
              aria-label="성경 책 검색 결과"
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                top: "calc(100% + 4px)",
                zIndex: 40,
                listStyle: "none",
                margin: 0,
                padding: 4,
                maxHeight: 210,
                overflowY: "auto",
                borderRadius: 10,
                background: "#1c1917",
                border: "1px solid rgba(244, 233, 214, 0.28)",
                boxShadow: "0 14px 32px rgba(0, 0, 0, 0.55)",
              }}
            >
              {matches.length === 0 ? (
                <li style={{ padding: "6px 8px", fontSize: 12, color: "var(--muted)" }}>
                  일치하는 책이 없습니다
                </li>
              ) : (
                matches.map((b, idx) => (
                  <li
                    key={b.name}
                    role="option"
                    aria-selected={idx === highlightIdx}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      chooseBook(b);
                    }}
                    onMouseEnter={() => setHighlightIdx(idx)}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "6px 9px",
                      borderRadius: 7,
                      cursor: "pointer",
                      fontSize: 12.5,
                      background:
                        idx === highlightIdx ? "rgba(235, 221, 199, 0.2)" : "transparent",
                      color: idx === highlightIdx ? "#fff6e8" : "var(--ink)",
                    }}
                  >
                    <span>
                      <strong>{b.name}</strong>{" "}
                      <small style={{ color: "var(--muted)" }}>({b.abbr})</small>
                    </span>
                    <small style={{ color: "var(--muted)" }}>{b.chapters.length}장</small>
                  </li>
                ))
              )}
            </ul>
          )}
        </div>

        {/* Chapter select */}
        <select
          aria-label="성경 장 선택"
          className="studio-select"
          style={{ height: 34, padding: "0 6px", fontSize: 12.5 }}
          value={chapter}
          onChange={(e) => handleChapterChange(Number(e.target.value))}
        >
          {Array.from({ length: maxChapter }, (_, i) => i + 1).map((ch) => (
            <option key={ch} value={ch}>
              {ch}장
            </option>
          ))}
        </select>

        {/* Start verse select */}
        <select
          aria-label="시작 절 선택"
          className="studio-select"
          style={{ height: 34, padding: "0 6px", fontSize: 12.5 }}
          value={fromVerse}
          onChange={(e) => handleFromVerseChange(Number(e.target.value))}
        >
          {Array.from({ length: maxVerse }, (_, i) => i + 1).map((v) => (
            <option key={v} value={v}>
              {v}절~
            </option>
          ))}
        </select>

        {/* End verse select */}
        <select
          aria-label="끝 절 선택"
          className="studio-select"
          style={{ height: 34, padding: "0 6px", fontSize: 12.5 }}
          value={toVerse}
          onChange={(e) => handleToVerseChange(Number(e.target.value))}
        >
          {Array.from({ length: maxVerse - fromVerse + 1 }, (_, i) => fromVerse + i).map(
            (v) => (
              <option key={v} value={v}>
                ~{v}절
              </option>
            )
          )}
        </select>
      </div>

      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end", flexWrap: "wrap" }}>
        <button
          type="button"
          className="studio-btn studio-btn-sm studio-btn-primary"
          onClick={() => onApply(formattedRef, "replace")}
        >
          본문 적용
        </button>
        <button
          type="button"
          className="studio-btn studio-btn-sm"
          onClick={() => onApply(formattedRef, "append")}
          title="기존 본문 뒤에 쉼표(,)로 복수 구절을 이어붙입니다"
        >
          + 본문 추가
        </button>
      </div>
    </div>
  );
}
