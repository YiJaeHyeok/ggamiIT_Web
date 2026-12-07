"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function WorshipSubTabs() {
  const pathname = usePathname();
  const isBulletin = pathname.startsWith("/bulletin");
  const isPpt = pathname.startsWith("/ppt");

  return (
    <div className="yeje-worship-subtabs-wrap">
      <div className="yeje-worship-subtabs" role="tablist" aria-label="PPT 및 주보 작업 전환">
        <Link
          href="/bulletin"
          role="tab"
          aria-selected={isBulletin}
          className={`yeje-worship-subtab ${isBulletin ? "active" : ""}`}
        >
          주보 만들기
        </Link>
        <Link
          href="/ppt"
          role="tab"
          aria-selected={isPpt}
          className={`yeje-worship-subtab ${isPpt ? "active" : ""}`}
        >
          예배 PPT 만들기
        </Link>
      </div>
    </div>
  );
}
