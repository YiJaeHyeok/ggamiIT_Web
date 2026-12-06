import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://yeje-church.vercel.app"),
  title: "YEJE 교회 · 쿠알라룸푸르 M-AVENUE 1층",
  description:
    "말레이시아 쿠알라룸푸르 M-AVENUE 1층 C-1-1(7-Eleven 왼쪽 1층)에 자리한 따뜻하고 가족 같은 YEJE 교회입니다.",
  icons: {
    icon: "/assets/yeje-logo.png",
  },
  openGraph: {
    type: "website",
    locale: "ko_KR",
    url: "https://yeje-church.vercel.app",
    siteName: "YEJE 교회",
    title: "YEJE 교회 · 쿠알라룸푸르 M-AVENUE 1층",
    description:
      "말레이시아 쿠알라룸푸르 M-AVENUE 1층 C-1-1에 자리한 따뜻하고 가족 같은 YEJE 교회입니다. 주일예배 오전 11:00.",
    images: [
      {
        url: "/assets/chapel-hero-real.jpg",
        width: 768,
        height: 1024,
        alt: "YEJE 교회 예배당",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=Noto+Sans+KR:wght@300;400;500;600;700&family=Noto+Serif+KR:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body data-theme="c">{children}</body>
    </html>
  );
}
