import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "آکادمی بسکتبال کسری",
  description:
    "سامانه هوشمند آموزش، حضور و غیاب، ارزیابی مهارتی و کارنامه ورزشی آکادمی بسکتبال کسری",
  manifest: "/manifest.json",
  icons: {
    icon: "/kasra-icon.jpg",
    shortcut: "/kasra-icon.jpg",
    apple: "/kasra-icon.jpg",
  },
};

export const viewport: Viewport = {
  themeColor: "#881337",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css"
        />
      </head>
      <body
        style={{ fontFamily: "'Vazirmatn', system-ui, -apple-system, sans-serif" }}
        className="antialiased bg-slate-50 text-slate-900"
      >
        {children}
      </body>
    </html>
  );
}
