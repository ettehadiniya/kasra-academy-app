import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "@/components/PwaRegister";

export const metadata: Metadata = {
  title: "آکادمی بسکتبال کسری",
  description:
    "سامانه هوشمند آموزش، حضور و غیاب، ارزیابی مهارتی و کارنامه ورزشی آکادمی بسکتبال کسری",
  manifest: "/manifest.json",
  icons: {
    icon: "/kasra-icon.jpg?v=2",
    shortcut: "/kasra-icon.jpg?v=2",
    apple: "/kasra-icon.jpg?v=2",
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
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
