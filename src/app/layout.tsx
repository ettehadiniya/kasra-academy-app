import type { Metadata, Viewport } from "next";
import "./globals.css";
import PwaRegister from "@/components/PwaRegister";

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://kasrasport.ir"
).replace(/\/+$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default:
      "آکادمی بسکتبال کسری نیشابور | آموزش حرفه‌ای بسکتبال پایه تا پیشرفته",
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
  openGraph: {
    type: "website",
    locale: "fa_IR",
    url: SITE_URL,
    siteName: "آکادمی بسکتبال کسری",
    title: "آکادمی بسکتبال کسری نیشابور | آموزش، ارزیابی و کارنامه ورزشی",
    description:
      "آموزش استاندارد بسکتبال زیر نظر کادر فنی رسمی آکادمی کسری در نیشابور همراه با کارنامه مهارتی و پایش رشد.",
    images: [
      {
        url: "/icon-192.png",
        width: 192,
        height: 192,
        alt: "لوگوی آکادمی بسکتبال کسری نیشابور",
      },
    ],
  },
  twitter: {
    card: "summary",
    title: "آکادمی بسکتبال کسری نیشابور | آموزش، ارزیابی و کارنامه ورزشی",
    description:
      "آموزش استاندارد بسکتبال زیر نظر کادر فنی رسمی آکادمی کسری در نیشابور همراه با کارنامه مهارتی و پایش رشد.",
    images: ["/icon-192.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "آکادمی کسری",
    statusBarStyle: "default",
  },
  icons: {
    icon: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
    shortcut: "/icon-192.png",
    apple: [{ url: "/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
};

export const viewport: Viewport = {
  themeColor: "#881337",
};

const structuredData = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SportsActivityLocation",
      "@id": `${SITE_URL}/#organization`,
      name: "آکادمی بسکتبال کسری",
      description:
        "آکادمی بسکتبال کسری نیشابور (تأسیس ۱۳۹۳) — آموزش استاندارد بسکتبال پایه تا پیشرفته همراه با سامانه هوشمند حضور و غیاب، ارزیابی مهارتی و کارنامه ورزشی.",
      sport: "Basketball",
      foundingDate: "2014",
      url: SITE_URL,
      logo: `${SITE_URL}/icon-192.png`,
      image: `${SITE_URL}/icon-192.png`,
      telephone: "+989150100935",
      address: {
        "@type": "PostalAddress",
        addressLocality: "نیشابور",
        addressRegion: "خراسان رضوی",
        streetAddress: "سالن ورزشی وکیلی ۹۹",
        addressCountry: "IR",
      },
      areaServed: {
        "@type": "City",
        name: "نیشابور",
      },
      sameAs: [
        "https://www.instagram.com/kasra_basketball",
        "https://t.me/kasraclub1_bot",
      ],
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      url: SITE_URL,
      name: "آکادمی بسکتبال کسری",
      inLanguage: "fa-IR",
      publisher: {
        "@id": `${SITE_URL}/#organization`,
      },
    },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("kasra_dashboard_theme")==="dark"){document.documentElement.classList.add("dark");}}catch(e){}`,
          }}
        />
        <link
          rel="preconnect"
          href="https://cdn.jsdelivr.net"
          crossOrigin="anonymous"
        />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(structuredData).replace(/</g, "\\u003c"),
          }}
        />
      </head>
      <body
        style={{
          fontFamily: "'Vazirmatn', system-ui, -apple-system, sans-serif",
        }}
        className="antialiased bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 transition-colors"
      >
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
