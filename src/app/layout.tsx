import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "@/components/PwaRegister";

export const metadata: Metadata = {
  metadataBase: new URL("https://kasrasport.ir"),
  title: {
    default: "آکادمی بسکتبال کسری نیشابور | آموزش حرفه‌ای بسکتبال پایه تا پیشرفته",
    template: "%s | آکادمی بسکتبال کسری",
  },
  description:
    "آکادمی بسکتبال کسری نیشابور (تأسیس ۱۳۹۳) — سامانه هوشمند آموزش، حضور و غیاب، ارزیابی مهارتی و کارنامه ورزشی.",
  keywords: [
    "آکادمی بسکتبال کسری",
    "باشگاه بسکتبال کسری نیشابور",
    "آموزش بسکتبال نیشابور",
    "کلاس بسکتبال نیشابور",
    "مجتبی اتحادی نیا",
    "استعدادیابی بسکتبال",
  ],
  alternates: {
    canonical: "https://kasrasport.ir",
  },
  openGraph: {
    type: "website",
    locale: "fa_IR",
    url: "https://kasrasport.ir",
    siteName: "آکادمی بسکتبال کسری",
    title: "آکادمی بسکتبال کسری نیشابور | آموزش، ارزیابی و کارنامه ورزشی",
    description:
      "آموزش استاندارد بسکتبال زیر نظر کادر فنی رسمی آکادمی کسری در نیشابور همراه با کارنامه مهارتی و پایش رشد.",
  },
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/manifest.json",
  icons: {
    icon: "/icon-192.png",
    shortcut: "/icon-192.png",
    apple: "/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#881337",
};

const sportsClubJsonLd = {
  "@context": "https://schema.org",
  "@type": "SportsActivityLocation",
  name: "آکادمی بسکتبال کسری",
  sport: "Basketball",
  foundingDate: "2014",
  url: "https://kasrasport.ir",
  logo: "https://kasrasport.ir/icon-192.png",
  image: "https://kasrasport.ir/icon-192.png",
  telephone: "+989150100935",
  address: {
    "@type": "PostalAddress",
    addressLocality: "نیشابور",
    streetAddress: "سالن ورزشی وکیلی ۹۹",
    addressCountry: "IR",
  },
  sameAs: [
    "https://www.instagram.com/kasra_basketball",
    "https://t.me/kasraclub1_bot",
  ],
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
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(sportsClubJsonLd) }}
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
