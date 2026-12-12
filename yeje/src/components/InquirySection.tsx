"use client";

import { useState } from "react";

type InquiryCategory = "church" | "website";

export function InquirySection() {
  const [category, setCategory] = useState<InquiryCategory>("church");
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [thankYou, setThankYou] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    setThankYou("");

    if (!name.trim()) {
      setErrorMsg("성함 또는 닉네임을 입력해 주세요.");
      return;
    }
    if (message.trim().length < 2) {
      setErrorMsg("문의 내용을 2자 이상 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          name: name.trim(),
          contact: contact.trim(),
          message: message.trim(),
          website_hp: honeypot,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErrorMsg(json.error || "문의 접수에 실패했습니다. 잠시 후 다시 시도해 주세요.");
        return;
      }
      setThankYou(
        json.thankYouMessage ||
          (category === "website"
            ? "감사합니다. 전달해주신 개선사항 확인후 참고하여 업데이트 하겠습니다."
            : "문의내용 확인후 업데이트 드리겠습니다.")
      );
      setName("");
      setContact("");
      setMessage("");
    } catch {
      setErrorMsg("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="inquiry"
      aria-labelledby="yeje-inquiry-title"
      style={{
        background: "#faf8f4",
        borderTop: "1px solid rgba(22, 27, 32, 0.08)",
        padding: "64px 20px",
        color: "#161b20",
      }}
    >
      <div style={{ maxWidth: 680, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <span
            style={{
              display: "inline-block",
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.18em",
              color: "#7c6244",
              marginBottom: 8,
            }}
          >
            INQUIRY · FEEDBACK
          </span>
          <h2
            id="yeje-inquiry-title"
            style={{
              margin: 0,
              fontSize: "clamp(22px, 3vw, 28px)",
              fontWeight: 700,
              color: "#161b20",
              letterSpacing: "-0.02em",
            }}
          >
            문의 및 개선 의견
          </h2>
          <p
            style={{
              margin: "10px auto 0",
              maxWidth: 480,
              fontSize: 14,
              lineHeight: 1.65,
              color: "#5b6269",
            }}
          >
            예배·방문·목회 문의나 홈페이지 개선 제안을 남겨주시면 확인 후 정성껏 반영하겠습니다.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            background: "#ffffff",
            border: "1px solid rgba(22, 27, 32, 0.1)",
            borderRadius: 16,
            padding: "24px 22px",
            boxShadow: "0 8px 28px rgba(15, 23, 30, 0.04)",
            display: "grid",
            gap: 16,
          }}
        >
          {/* Category segmented toggle */}
          <div
            role="radiogroup"
            aria-label="문의 분류 선택"
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 8,
            }}
          >
            {(
              [
                {
                  id: "church" as const,
                  title: "교회 문의",
                  desc: "예배 · 방문 · 목회 · 모임",
                },
                {
                  id: "website" as const,
                  title: "홈페이지 개선",
                  desc: "오류 제보 · 기능 제안",
                },
              ] as const
            ).map((opt) => {
              const active = category === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    setCategory(opt.id);
                    setThankYou("");
                  }}
                  style={{
                    padding: "12px 14px",
                    borderRadius: 12,
                    border: active
                      ? "1.5px solid #161b20"
                      : "1px solid rgba(22, 27, 32, 0.14)",
                    background: active ? "#161b20" : "#ffffff",
                    color: active ? "#ffffff" : "#161b20",
                    cursor: "pointer",
                    textAlign: "left",
                    display: "grid",
                    gap: 3,
                    transition: "all 0.15s ease",
                  }}
                >
                  <strong style={{ fontSize: 14 }}>{opt.title}</strong>
                  <span
                    style={{
                      fontSize: 11.5,
                      color: active ? "rgba(255,255,255,0.78)" : "#6b727a",
                    }}
                  >
                    {opt.desc}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Hidden honeypot for spam prevention */}
          <div style={{ position: "absolute", left: "-9999px", opacity: 0 }} aria-hidden="true">
            <label htmlFor="yeje-inquiry-hp">Website</label>
            <input
              id="yeje-inquiry-hp"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: 12,
            }}
          >
            <div style={{ display: "grid", gap: 6 }}>
              <label
                htmlFor="yeje-inquiry-name"
                style={{ fontSize: 12.5, fontWeight: 600, color: "#2b3137" }}
              >
                성함 / 닉네임 <span style={{ color: "#9c4221" }}>*</span>
              </label>
              <input
                id="yeje-inquiry-name"
                type="text"
                required
                maxLength={60}
                placeholder="예: 홍길동"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: "1px solid rgba(22, 27, 32, 0.18)",
                  fontSize: 14,
                  color: "#161b20",
                  background: "#ffffff",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div style={{ display: "grid", gap: 6 }}>
              <label
                htmlFor="yeje-inquiry-contact"
                style={{ fontSize: 12.5, fontWeight: 600, color: "#2b3137" }}
              >
                연락처 또는 이메일{" "}
                <span style={{ fontWeight: 400, color: "#767e86" }}>(선택)</span>
              </label>
              <input
                id="yeje-inquiry-contact"
                type="text"
                maxLength={120}
                placeholder="답변이 필요한 경우 입력해 주세요"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: 10,
                  border: "1px solid rgba(22, 27, 32, 0.18)",
                  fontSize: 14,
                  color: "#161b20",
                  background: "#ffffff",
                  boxSizing: "border-box",
                }}
              />
            </div>
          </div>

          <div style={{ display: "grid", gap: 6 }}>
            <label
              htmlFor="yeje-inquiry-message"
              style={{ fontSize: 12.5, fontWeight: 600, color: "#2b3137" }}
            >
              문의 내용 <span style={{ color: "#9c4221" }}>*</span>
            </label>
            <textarea
              id="yeje-inquiry-message"
              required
              rows={4}
              maxLength={2000}
              placeholder={
                category === "website"
                  ? "개선이 필요한 화면이나 제안하고 싶은 기능을 편하게 적어주세요."
                  : "예배, 새가족 방문, 목회 등 궁금하신 내용을 편하게 남겨주세요."
              }
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: 10,
                border: "1px solid rgba(22, 27, 32, 0.18)",
                fontSize: 14,
                lineHeight: 1.6,
                color: "#161b20",
                background: "#ffffff",
                resize: "vertical",
                boxSizing: "border-box",
                fontFamily: "inherit",
              }}
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              style={{
                padding: "10px 14px",
                borderRadius: 10,
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                fontSize: 13.5,
              }}
            >
              {errorMsg}
            </div>
          )}

          {thankYou && (
            <div
              role="status"
              aria-live="polite"
              style={{
                padding: "12px 14px",
                borderRadius: 10,
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                color: "#166534",
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              {thankYou}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: "11px 24px",
                borderRadius: 10,
                border: "none",
                background: submitting ? "#7c848c" : "#161b20",
                color: "#ffffff",
                fontSize: 14,
                fontWeight: 600,
                cursor: submitting ? "wait" : "pointer",
              }}
            >
              {submitting ? "전송 중..." : "문의 보내기"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
