import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

const THANK_YOU_MESSAGES: Record<"church" | "website", string> = {
  church: "문의내용 확인후 업데이트 드리겠습니다.",
  website:
    "감사합니다. 전달해주신 개선사항 확인후 참고하여 업데이트 하겠습니다.",
};

const CATEGORY_LABELS: Record<"church" | "website", string> = {
  church: "교회 문의",
  website: "홈페이지 개선",
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const category = body?.category === "website" ? "website" : body?.category === "church" ? "church" : null;
    if (!category) {
      return NextResponse.json(
        { error: "문의 분류(교회 문의 또는 홈페이지 개선)를 선택해 주세요." },
        { status: 400 }
      );
    }

    // Hidden honeypot field: silently succeed without saving spam bots
    const honeypot = typeof body?.website_hp === "string" ? body.website_hp.trim() : "";
    if (honeypot) {
      return NextResponse.json({
        ok: true,
        id: null,
        category,
        thankYouMessage: THANK_YOU_MESSAGES[category],
      });
    }

    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : "";
    const contact = typeof body?.contact === "string" ? body.contact.trim().slice(0, 120) : "";
    const message = typeof body?.message === "string" ? body.message.trim().slice(0, 2000) : "";

    if (!name) {
      return NextResponse.json({ error: "성함 또는 닉네임을 입력해 주세요." }, { status: 400 });
    }
    if (message.length < 2) {
      return NextResponse.json({ error: "문의 내용을 2자 이상 입력해 주세요." }, { status: 400 });
    }

    const inquiryId = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    const supabase = await createClient();
    const { error } = await supabase.from("inquiries").insert({
      id: inquiryId,
      category,
      name,
      contact,
      message,
      status: "new",
      admin_note: "",
      created_at: createdAt,
      updated_at: createdAt,
    });

    if (error) {
      return NextResponse.json(
        { error: "문의 접수 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." },
        { status: 500 }
      );
    }

    // Optional async webhook hook for future Google Apps Script email notifications
    const webhookUrl = process.env.INQUIRY_WEBHOOK_URL?.trim();
    if (webhookUrl) {
      try {
        await fetch(webhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: inquiryId,
            category,
            categoryLabel: CATEGORY_LABELS[category],
            name,
            contact,
            message,
            created_at: createdAt,
          }),
          signal: AbortSignal.timeout(4000),
        });
      } catch {
        // Non-fatal: inquiry is already saved in Supabase
      }
    }

    return NextResponse.json({
      ok: true,
      id: inquiryId,
      category,
      thankYouMessage: THANK_YOU_MESSAGES[category],
    });
  } catch {
    return NextResponse.json({ error: "잘못된 요청 형식입니다." }, { status: 400 });
  }
}
