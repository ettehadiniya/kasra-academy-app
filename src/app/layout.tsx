import type { Metadata, Viewport } from "next";
import { Vazirmatn } from "next/font/google";
import "./globals.css";

const vazirmatn = Vazirmatn({
  subsets: ["arabic", "latin"],
  weight: ["300", "400", "500", "700", "900"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "آکادمی بسکتبال کسری | سامانه هوشمند آموزش و ارزیابی",
  description:
    "اپلیکیشن رسمی آکادمی بسکتبال کسری - برنامه کلاس‌ها، حضور و غیاب، ارزیابی مهارتی و کارنامه ورزشی",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "بسکتبال کسری",
  },
  icons: {
    icon: "/kasra-icon.jpg",
    shortcut: "/kasra-icon.jpg",
    apple: "/kasra-icon.jpg",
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
    <html lang="fa" dir="rtl" className={vazirmatn.className}>
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
