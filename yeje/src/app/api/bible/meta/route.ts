import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserProfile } from "@/lib/auth";
import { BIBLE_BOOKS_META, type BibleBookMeta } from "@/lib/bible-meta";

export async function GET() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }

  // Clone standard 66-book chapter/verse map and sync any higher max_verse observed in DB bible_verses
  const books: BibleBookMeta[] = BIBLE_BOOKS_META.map((b) => ({
    ...b,
    chapters: [...b.chapters],
  }));

  try {
    const supabase = await createClient();
    const { data } = await supabase
      .from("bible_verses")
      .select("book_name, chapter, verse");

    if (Array.isArray(data) && data.length > 0) {
      const byName = new Map(books.map((b) => [b.name, b]));
      for (const row of data) {
        const book = byName.get(row.book_name);
        if (!book) continue;
        const chIdx = Number(row.chapter) - 1;
        const vNum = Number(row.verse);
        if (chIdx >= 0 && chIdx < book.chapters.length && vNum > book.chapters[chIdx]) {
          book.chapters[chIdx] = vNum;
        }
      }
    }
  } catch {
    // Non-fatal: fall back to standard 66-book metadata
  }

  return NextResponse.json(
    { books },
    {
      headers: {
        "Cache-Control": "private, max-age=3600",
      },
    }
  );
}
