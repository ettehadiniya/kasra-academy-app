import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "آکادمی بسکتبال کسری | سامانه هوشمند آموزش و ارزیابی",
  description:
    "اپلیکیشن رسمی آکادمی بسکتبال کسری (سالن وکیلی ۹۹) - برنامه کلاس‌ها، حضور و غیاب، ارزیابی مهارتی و کارنامه ورزشی",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.svg",
    apple: "/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#0a1628",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-slate-100 text-slate-900 antialiased">
        <div className="mx-auto min-h-screen max-w-md bg-slate-50 shadow-2xl sm:max-w-lg">
          {children}
        </div>
      </body>
    </html>
  );
}
