import fs from "node:fs";
import path from "node:path";
import type { Plugin } from "vite";

type RouteMeta = {
  file: string;
  url: string;
  title: string;
  description: string;
  keywords: string;
  noscriptHtml: string;
  jsonLd: Record<string, unknown>;
};

const ROUTES: RouteMeta[] = [
  {
    file: "landing.html",
    url: "https://www.typex.uz/landing",
    title: "TypeX.uz — Yozuv tezligi testi, 10 barmoq darslari, 3D o'yinlar va sertifikatlar",
    description:
      "O'zbek tilidagi eng zamonaviy yozuv tezligi platformasi: bepul WPM testi, 10 barmoq akademiyasi, 3D o'yinlar, 12 tilda kod yozish va QR-kodli WPM sertifikatlar.",
    keywords: "typex, yozuv tezligi testi, typing test uzbek, 10 barmoq darslari, 3d o'yinlar, wpm sertifikat",
    noscriptHtml: `<h1>TypeX.uz — O'zbek tilidagi yozuv tezligi va klaviatura platformasi</h1><p>Yozish tezligi testi (WPM), 10 barmoq darslari, 3D yozuv o'yinlari, HTML/CSS/Python kod yozish studiyasi va QR-kodli rasmiy sertifikatlar.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "TypeX.uz",
      url: "https://www.typex.uz/",
    },
  },
  {
    file: "test.html",
    url: "https://www.typex.uz/test",
    title: "TypeX — Yozuv Tezligi Testi (WPM va Aniqlik)",
    description:
      "Bepul onlayn yozuv tezligi testi. O'zbek, ingliz va rus tillarida WPM va aniqlikni o'lchang, reytingga qo'shiling.",
    keywords: "wpm test, yozuv tezligini o'lchash, tez yozish testi, typing speed uzbek",
    noscriptHtml: `<h1>Yozuv tezligi testi — TypeX</h1><p>O'zbek, ingliz va rus tillarida WPM tezligini real vaqtda o'lchang va umumiy reytingda qatnashing.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "WebApplication",
      name: "TypeX Yozuv Tezligi Testi",
      url: "https://www.typex.uz/test",
      applicationCategory: "EducationalApplication",
      operatingSystem: "All",
    },
  },
  {
    file: "academy.html",
    url: "https://www.typex.uz/academy",
    title: "TypeX — 10 Barmoq Darslari va Ko'r-Ko'rona Yozish Akademiyasi",
    description:
      "O'zbek, ingliz va rus tillarida bepul 10 barmoqda tez yozish darslari. Vizual klaviatura va barmoq rang ko'rsatkichlari bilan ko'r-ko'rona yozishni o'rganing.",
    keywords: "10 barmoq darslari, klaviatura darsi, ko'r-ko'rona yozish, tez yozishni o'rganish, слепая печать",
    noscriptHtml: `<h1>10 Barmoq Yozish Akademiyasi — TypeX</h1><p>Asosiy qatordan boshlab barcha 10 barmoqda klaviaturaga qaramasdan tez va xatosiz yozishni bepul o'rganing.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Course",
      name: "TypeX 10 Barmoq Yozish Akademiyasi",
      description: "Bepul 10 barmoq ko'r-ko'rona yozish kursi (O'zbek, Ingliz, Rus).",
      provider: { "@type": "Organization", name: "TypeX.uz", url: "https://www.typex.uz" },
      isAccessibleForFree: true,
    },
  },
  {
    file: "games.html",
    url: "https://www.typex.uz/games",
    title: "TypeX — 3D Yozuv O'yinlari: Cyber Drift Poyga, Yovuz Matn va Meteorit 3D",
    description:
      "Three.js asosidagi 3D superkarlar poygasi, Yovuz Matn kosmik Boss jangi va Meteorit Yomg'iri 3D o'yinlari bilan yozish tezligingizni oshiring.",
    keywords: "yozuv o'yinlari, 3d typing games, poyga o'yini klaviatura, tez yozish o'yinlari",
    noscriptHtml: `<h1>3D Yozuv O'yinlari — TypeX</h1><p>Cyber Drift 3D Poyga, Yovuz Matn 3D Qamal va Meteorit Yomg'iri 3D o'yinlari orqali tez yozishni mashq qiling.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "VideoGame",
      name: "TypeX 3D Yozuv O'yinlari",
      url: "https://www.typex.uz/games",
      genre: ["Educational", "Racing", "Arcade"],
      gamePlatform: "Web Browser",
    },
  },
  {
    file: "certificates.html",
    url: "https://www.typex.uz/certificates",
    title: "TypeX — Rasmiy QR-kodli WPM Sertifikat Imtihoni",
    description:
      "2 bosqichli rasmiy typing imtihonini topshiring (55+ WPM, 940+ ball) va HR hamda ish beruvchilar tekshira oladigan QR-kodli rasmiy WPM sertifikatini yuklab oling.",
    keywords: "wpm sertifikat, tez yozish sertifikati, typing certificate uzbek, qr sertifikat",
    noscriptHtml: `<h1>Rasmiy QR-kodli WPM Sertifikatlar — TypeX</h1><p>2 bosqichli imtihondan o'ting va typex.uz/verify orqali haqiqiyligi tekshiriladigan rasmiy WPM sertifikatiga ega bo'ling.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "EducationalOccupationalCredential",
      name: "TypeX Rasmiy WPM Tezlik Sertifikati",
      credentialCategory: "certificate",
      recognizedBy: { "@type": "Organization", name: "TypeX.uz", url: "https://www.typex.uz" },
    },
  },
  {
    file: "code.html",
    url: "https://www.typex.uz/code",
    title: "TypeX — Code Typing Studio (HTML, CSS, JS, TS, Python, SQL... 12 ta til)",
    description:
      "Dasturchilar uchun kod yozish trenajori: HTML5 va CSS3 (jonli natija bilan), JavaScript, TypeScript, Python, SQL, C++, C#, Java, Go, Rust va PHP.",
    keywords: "code typing, kod yozish testi, html css tez yozish, python javascript typing",
    noscriptHtml: `<h1>Code Typing Studio (12 ta dasturlash tili) — TypeX</h1><p>HTML, CSS, JavaScript, TypeScript, Python, SQL, C++, C#, Java, Go, Rust va PHP tillarida tez kod yozishni mashq qiling.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "TypeX Code Typing Studio",
      url: "https://www.typex.uz/code",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "All",
    },
  },
  {
    file: "leaderboards.html",
    url: "https://www.typex.uz/leaderboards",
    title: "TypeX — O'zbekiston Umumiy WPM Reytingi (Leaderboard)",
    description:
      "O'zbekiston bo'ylab eng tez yozuvchilar jadvali. Natijangizni solishtiring va TOP-10 talikka kiring.",
    keywords: "typing reyting, eng tez yozuvchilar o'zbekiston, wpm leaderboard",
    noscriptHtml: `<h1>TypeX Umumiy Reyting Jadvali</h1><p>Kunlik va barcha davrlardagi eng yuqori WPM ko'rsatkichlar.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: "TypeX WPM Reytingi",
      url: "https://www.typex.uz/leaderboards",
    },
  },
  {
    file: "about.html",
    url: "https://www.typex.uz/about",
    title: "TypeX — Loyiha Haqida va Imkoniyatlar",
    description:
      "TypeX.uz — O'zbekistondagi birinchi raqamli yozuv tezligi, 10 barmoq darslari, 3D o'yinlar va sertifikat platformasi haqida.",
    keywords: "typex haqida, zuxriddin hasanov, it o'quv markazi, o'zbek typing platforma",
    noscriptHtml: `<h1>TypeX.uz Loyihasi Haqida</h1><p>O'zbek tilidagi yozuv tezligi testi, 10 barmoq akademiyasi, 3D o'yinlar va WPM sertifikatlar platformasi.</p>`,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "AboutPage",
      name: "TypeX.uz Haqida",
      url: "https://www.typex.uz/about",
    },
  },
];

function escapeAttr(val: string): string {
  return val
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

export function seoPrerender(): Plugin {
  let distDir = "";
  return {
    name: "typeuz-seo-prerender",
    apply: "build",
    configResolved(cfg) {
      distDir = path.resolve(cfg.root, cfg.build.outDir);
    },
    closeBundle() {
      const indexPath = path.join(distDir, "index.html");
      if (!fs.existsSync(indexPath)) return;
      const template = fs.readFileSync(indexPath, "utf-8");

      for (const route of ROUTES) {
        let html = template;
        html = html.replace(
          /<title>[\s\S]*?<\/title>/i,
          `<title>${escapeAttr(route.title)}</title>`,
        );
        html = html.replace(
          /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
          `<link rel="canonical" href="${route.url}" />`,
        );
        html = html.replace(
          /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="description" content="${escapeAttr(route.description)}" />`,
        );
        html = html.replace(
          /<meta\s+name="keywords"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="keywords" content="${escapeAttr(route.keywords)}" />`,
        );
        html = html.replace(
          /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:url" content="${route.url}" />`,
        );
        html = html.replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:title" content="${escapeAttr(route.title)}" />`,
        );
        html = html.replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:description" content="${escapeAttr(route.description)}" />`,
        );
        html = html.replace(
          /<meta\s+property="twitter:url"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="twitter:url" content="${route.url}" />`,
        );
        html = html.replace(
          /<meta\s+property="twitter:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="twitter:title" content="${escapeAttr(route.title)}" />`,
        );
        html = html.replace(
          /<meta\s+property="twitter:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="twitter:description" content="${escapeAttr(route.description)}" />`,
        );

        const routeLd = `<script type="application/ld+json">${JSON.stringify(route.jsonLd)}</script>\n</head>`;
        html = html.replace(/<\/head>/i, routeLd);

        const noscriptBlock = `<body>\n<noscript><main style="max-width:760px;margin:40px auto;font-family:sans-serif;padding:0 16px">${route.noscriptHtml}</main></noscript>`;
        html = html.replace(/<body[^>]*>/i, noscriptBlock);

        fs.writeFileSync(path.join(distDir, route.file), html, "utf-8");
      }
    },
  };
}
