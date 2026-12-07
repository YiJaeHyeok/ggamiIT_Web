import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { canManageSite } from "@/lib/roles";

interface VerseRow {
  translation: string;
  book_name: string;
  chapter: number;
  verse: number;
  content: string;
}

function parseCsv(csvText: string, defaultTranslation: string): VerseRow[] {
  const rows: VerseRow[] = [];
  const lines = csvText.replace(/\r\n/g, "\n").split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (i === 0 && line.toLowerCase().includes("book_name")) continue;
    // Simple CSV split supporting quoted last column (content)
    const m = line.match(/^([^,]+),(\d+),(\d+),(.+)$/);
    if (!m) continue;
    const book_name = m[1].trim().replace(/^"|"$/g, "");
    const chapter = Number(m[2]);
    const verse = Number(m[3]);
    const content = m[4].trim().replace(/^"|"$/g, "").replace(/""/g, '"');
    if (book_name && chapter > 0 && verse > 0 && content) {
      rows.push({ translation: defaultTranslation, book_name, chapter, verse, content });
    }
  }
  return rows;
}

export async function GET() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("bible_verses")
    .select("id", { count: "exact", head: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ count: count ?? 0 });
}

export async function POST(request: Request) {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  if (!canManageSite(profile.role)) {
    return NextResponse.json({ error: "관리자 또는 운영팀만 성경 DB를 임포트할 수 있습니다." }, { status: 403 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let rows: VerseRow[] = [];

    if (contentType.includes("application/json")) {
      const body = await request.json();
      const translation =
        typeof body?.translation === "string" && body.translation.trim()
          ? body.translation.trim()
          : "KRV_REV";
      const list = Array.isArray(body) ? body : Array.isArray(body?.verses) ? body.verses : [];
      for (const item of list) {
        if (
          item &&
          typeof item.book_name === "string" &&
          Number(item.chapter) > 0 &&
          Number(item.verse) > 0 &&
          typeof item.content === "string" &&
          item.content.trim()
        ) {
          rows.push({
            translation:
              typeof item.translation === "string" && item.translation.trim()
                ? item.translation.trim()
                : translation,
            book_name: item.book_name.trim(),
            chapter: Number(item.chapter),
            verse: Number(item.verse),
            content: item.content.trim(),
          });
        }
      }
    } else {
      const text = await request.text();
      rows = parseCsv(text, "KRV_REV");
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "유효한 성경 구절 데이터를 찾을 수 없습니다. (book_name, chapter, verse, content)" },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const CHUNK = 500;
    let imported = 0;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      const { error } = await supabase
        .from("bible_verses")
        .upsert(slice, { onConflict: "translation,book_name,chapter,verse" });
      if (error) {
        return NextResponse.json(
          { error: `임포트 중 오류(${imported}건 완료): ${error.message}` },
          { status: 400 }
        );
      }
      imported += slice.length;
    }

    return NextResponse.json({ ok: true, imported });
  } catch {
    return NextResponse.json({ error: "임포트 요청 처리 중 오류가 발생했습니다." }, { status: 400 });
  }
}
