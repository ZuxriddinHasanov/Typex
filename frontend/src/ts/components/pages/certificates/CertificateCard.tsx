// oxlint-disable react/no-unknown-property, solid/self-closing-comp
import type { CertificateInfo } from "@typeuz/contracts/public";
import QRCode from "qrcode";
import { JSXElement, Show, createEffect, createSignal } from "solid-js";

const UZ_MONTHS = [
  "yanvar",
  "fevral",
  "mart",
  "aprel",
  "may",
  "iyun",
  "iyul",
  "avgust",
  "sentabr",
  "oktabr",
  "noyabr",
  "dekabr",
];

function formatLanguageLabel(lang: string): string {
  const map: Record<string, string> = {
    uzbek: "O'zbekcha (Lotin)",
    english: "English",
    russian: "Русский",
  };
  return map[lang.toLowerCase()] ?? lang;
}

function formatModeLabel(mode: string, mode2: string): string {
  if (mode === "exam") return `Rasmiy Imtihon (${mode2}s)`;
  if (mode === "time") return `Vaqt rejimi (${mode2}s)`;
  if (mode === "words") return `So'zlar rejimi (${mode2})`;
  if (mode === "quote") return `Iqtibos (${mode2})`;
  return `${mode} ${mode2}`;
}

export function computeTierLabel(wpm: number): string {
  if (wpm >= 110) return "Grandmaster";
  if (wpm >= 85) return "Professional";
  if (wpm >= 60) return "Advanced";
  if (wpm >= 40) return "Intermediate";
  return "Standard";
}

function formatIssuedDate(ts: number): string {
  const d = new Date(ts);
  const monthName = UZ_MONTHS[d.getMonth()] ?? "";
  return `${d.getDate()} ${monthName} ${d.getFullYear()}`;
}

export function getVerifyUrl(certId: string): string {
  const origin =
    typeof window !== "undefined" && window.location.origin
      ? window.location.origin
      : "https://typex.uz";
  return `${origin}/verify/${encodeURIComponent(certId)}`;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawScallopedSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  darkLogo: HTMLImageElement | null,
): void {
  const teeth = 28;
  const outerR = 116;
  const innerR = 104;

  // Drop shadow
  ctx.save();
  ctx.shadowColor = "rgba(15, 23, 42, 0.22)";
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;

  // Gold scalloped star polygon
  ctx.beginPath();
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / teeth - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const goldGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
  goldGrad.addColorStop(0, "#fbbf24");
  goldGrad.addColorStop(0.5, "#f97316");
  goldGrad.addColorStop(1, "#d97706");
  ctx.fillStyle = goldGrad;
  ctx.fill();
  ctx.restore();

  // Inner scalloped gold rim
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.strokeStyle = "#fde68a";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Dark slate circle center
  ctx.beginPath();
  ctx.arc(cx, cy, 86, 0, Math.PI * 2);
  ctx.fillStyle = "#111827";
  ctx.fill();

  // Fine gold ring inside dark disc
  ctx.beginPath();
  ctx.arc(cx, cy, 78, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(245, 158, 11, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Cheetah dark emblem inside seal
  if (darkLogo) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(cx - 21, cy - 62, 42, 42, 10);
    ctx.clip();
    ctx.drawImage(darkLogo, cx - 21, cy - 62, 42, 42);
    ctx.restore();
  }

  // Laurel leaves left & right
  ctx.save();
  ctx.fillStyle = "#f59e0b";
  for (let side of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const t = k / 5;
      const a = side === -1 ? Math.PI * (0.72 + t * 0.44) : Math.PI * (0.28 - t * 0.44);
      const lx = cx + Math.cos(a) * 58;
      const ly = cy + 6 + Math.sin(a) * 58;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + Math.PI / 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 3.2, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();

  // Seal text
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("TypeX", cx, cy + 8);

  ctx.fillStyle = "#fde68a";
  ctx.font = "800 11px system-ui, -apple-system, sans-serif";
  ctx.fillText("C E R T I F I E D", cx, cy + 28);

  // Star bottom
  ctx.fillStyle = "#f59e0b";
  ctx.font = "900 18px system-ui, sans-serif";
  ctx.fillText("★", cx, cy + 56);
}

export async function downloadCertificatePng(
  cert: CertificateInfo,
): Promise<void> {
  const width = 2000;
  const height = 1414;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const [lightLogo, darkLogo] = await Promise.all([
    loadImage("/images/favicon-light.png"),
    loadImage("/images/favicon-dark.png"),
  ]);

  const scoreVal = cert.score ?? Math.round(cert.acc * 10);
  const tierVal = cert.tier ?? computeTierLabel(cert.wpm);

  // Pure white surface
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  // Subtle flowing silver guilloche waves across paper
  ctx.save();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const offset = i * 16;
    ctx.beginPath();
    ctx.moveTo(-100, height * 0.72 + offset);
    ctx.bezierCurveTo(
      width * 0.32,
      height * 0.42 + offset * 0.7,
      width * 0.64,
      height * 0.94 - offset * 0.6,
      width + 100,
      height * 0.18 + offset,
    );
    ctx.stroke();
  }
  ctx.restore();

  // Right-edge faint Cheetah Watermark
  if (lightLogo) {
    ctx.save();
    ctx.globalAlpha = 0.065;
    ctx.drawImage(lightLogo, width - 560, 120, 620, 620);
    ctx.restore();
  }

  // Top-Left Geometric Black + Slate + Orange Corner Ribbons
  ctx.save();
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(420, 0);
  ctx.lineTo(0, 310);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#334155";
  ctx.beginPath();
  ctx.moveTo(220, 0);
  ctx.lineTo(395, 0);
  ctx.lineTo(0, 290);
  ctx.lineTo(0, 210);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.moveTo(280, 0);
  ctx.lineTo(410, 0);
  ctx.lineTo(0, 305);
  ctx.lineTo(0, 225);
  ctx.closePath();
  ctx.fill();

  // Floating angled orange ribbon left edge
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.moveTo(0, 355);
  ctx.lineTo(75, 295);
  ctx.lineTo(75, 365);
  ctx.lineTo(0, 425);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Bottom-Right Geometric Black + Slate + Orange Corner Ribbons
  ctx.save();
  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.moveTo(width, height);
  ctx.lineTo(width - 440, height);
  ctx.lineTo(width, height - 300);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.moveTo(width - 170, height);
  ctx.lineTo(width - 395, height);
  ctx.lineTo(width, height - 270);
  ctx.lineTo(width, height - 125);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.moveTo(width, height - 335);
  ctx.lineTo(width - 78, height - 275);
  ctx.lineTo(width - 78, height - 345);
  ctx.lineTo(width, height - 405);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp Inner Hairline Border
  ctx.strokeStyle = "#e2e8f0";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(42, 42, width - 84, height - 84, 18);
  ctx.stroke();

  // Top Header Line + Brand Lockup
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(390, 128);
  ctx.lineTo(640, 128);
  ctx.moveTo(1360, 128);
  ctx.lineTo(1610, 128);
  ctx.stroke();

  if (lightLogo) {
    ctx.drawImage(lightLogo, 680, 74, 108, 108);
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#111827";
  ctx.font = "900 58px system-ui, -apple-system, sans-serif";
  ctx.fillText("Type", 808, 146);
  const typeW = ctx.measureText("Type").width;
  ctx.fillStyle = "#f97316";
  ctx.fillText("X", 808 + typeW, 146);

  // Vertical divider
  ctx.strokeStyle = "#94a3b8";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1002, 86);
  ctx.lineTo(1002, 168);
  ctx.stroke();

  ctx.fillStyle = "#64748b";
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("AI powered", 1026, 118);
  ctx.fillText("for a better future", 1026, 148);

  // SERTIFIKAT Title
  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 112px system-ui, -apple-system, sans-serif";
  ctx.fillText("SERTIFIKAT", width / 2, 315);

  // Subtitle
  ctx.fillStyle = "#475569";
  ctx.font = "500 32px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "Ushbu sertifikat TypeX akademiyasi tomonidan",
    width / 2,
    385,
  );
  ctx.fillText(
    "Rasmiy malaka sertifikati sifatida taqdim etiladi",
    width / 2,
    430,
  );

  // Top Orange Diamond Divider
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 260, 468);
  ctx.lineTo(width / 2 + 260, 468);
  ctx.stroke();
  ctx.fillStyle = "#f97316";
  ctx.save();
  ctx.translate(width / 2, 468);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();

  // Recipient Name
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 94px system-ui, -apple-system, sans-serif";
  ctx.fillText(cert.recipientName, width / 2, 578);

  // Bottom Wide Orange Diamond Underline
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 580, 614);
  ctx.lineTo(width / 2 + 580, 614);
  ctx.stroke();
  ctx.fillStyle = "#f97316";
  ctx.save();
  ctx.translate(width / 2, 614);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-7, -7, 14, 14);
  ctx.restore();

  // 4 Light-Gray Metric Cards
  const boxY = 675;
  const boxH = 260;
  const boxW = 395;
  const gap = 28;
  const startX = width / 2 - (boxW * 4 + gap * 3) / 2;

  const cards = [
    {
      label: "Yozish tezligi",
      main: `${Math.round(cert.wpm)} WPM`,
      mainColor: "#0f172a",
      sub: `Raw: ${Math.round(cert.rawWpm)} WPM`,
      subColor: "#64748b",
      icon: "speed",
    },
    {
      label: "Imtihon bali",
      main: `${scoreVal} / 1000`,
      mainColor: "#0f172a",
      sub: `Aniqlik: ${cert.acc.toFixed(1)}%`,
      subColor: "#16a34a",
      icon: "bars",
    },
    {
      label: "Malaka darajasi",
      main: tierVal,
      mainColor: "#f97316",
      sub: "Tasdiqlangan daraja",
      subColor: "#64748b",
      icon: "bolt",
    },
    {
      label: "Til va format",
      main: formatLanguageLabel(cert.language),
      mainColor: "#0f172a",
      sub: formatModeLabel(cert.mode, cert.mode2),
      subColor: "#64748b",
      icon: "clock",
    },
  ];

  cards.forEach((c, idx) => {
    const x = startX + idx * (boxW + gap);
    ctx.save();
    ctx.shadowColor = "rgba(15, 23, 42, 0.05)";
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.roundRect(x, boxY, boxW, boxH, 22);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, boxY, boxW, boxH, 22);
    ctx.stroke();

    // Small Orange Vector Icon + Label
    ctx.fillStyle = "#f97316";
    if (c.icon === "speed") {
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x + 76, boxY + 62, 18, Math.PI, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 76, boxY + 62);
      ctx.lineTo(x + 86, boxY + 48);
      ctx.stroke();
    } else if (c.icon === "bars") {
      ctx.fillRect(x + 62, boxY + 60, 8, 12);
      ctx.fillRect(x + 74, boxY + 50, 8, 22);
      ctx.fillRect(x + 86, boxY + 38, 8, 34);
    } else if (c.icon === "bolt") {
      ctx.beginPath();
      ctx.moveTo(x + 78, boxY + 34);
      ctx.lineTo(x + 63, boxY + 58);
      ctx.lineTo(x + 75, boxY + 58);
      ctx.lineTo(x + 71, boxY + 76);
      ctx.lineTo(x + 88, boxY + 52);
      ctx.lineTo(x + 76, boxY + 52);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(x + 74, boxY + 55, 17, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 74, boxY + 44);
      ctx.lineTo(x + 74, boxY + 55);
      ctx.lineTo(x + 82, boxY + 62);
      ctx.stroke();
    }

    ctx.textAlign = "left";
    ctx.fillStyle = "#475569";
    ctx.font = "600 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.label, x + 106, boxY + 63);

    // Value
    ctx.textAlign = "center";
    ctx.fillStyle = c.mainColor;
    ctx.font =
      idx === 3
        ? "900 32px system-ui, -apple-system, sans-serif"
        : idx === 2
          ? "900 42px system-ui, -apple-system, sans-serif"
          : "900 54px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.main, x + boxW / 2, boxY + 148);

    // Subtext
    ctx.fillStyle = c.subColor;
    ctx.font = "700 22px system-ui, -apple-system, sans-serif";
    ctx.fillText(c.sub, x + boxW / 2, boxY + 210);
  });

  // Bottom Left Metadata (Calendar + Shield Icons)
  ctx.textAlign = "left";
  // Calendar box
  ctx.strokeStyle = "#fed7aa";
  ctx.lineWidth = 2;
  ctx.fillStyle = "#fff7ed";
  ctx.beginPath();
  ctx.roundRect(140, 1028, 58, 58, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f97316";
  ctx.fillRect(154, 1044, 30, 26);

  ctx.fillStyle = "#64748b";
  ctx.font = "600 21px system-ui, -apple-system, sans-serif";
  ctx.fillText("Berilgan sana", 218, 1048);
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 32px system-ui, -apple-system, sans-serif";
  ctx.fillText(formatIssuedDate(cert.issuedAt), 218, 1086);

  // Shield box
  ctx.strokeStyle = "#fed7aa";
  ctx.fillStyle = "#fff7ed";
  ctx.beginPath();
  ctx.roundRect(140, 1142, 58, 58, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#f97316";
  ctx.beginPath();
  ctx.arc(169, 1171, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#64748b";
  ctx.font = "600 21px system-ui, -apple-system, sans-serif";
  ctx.fillText("Sertifikat ID", 218, 1162);
  ctx.fillStyle = "#f97316";
  ctx.font = "900 30px system-ui, -apple-system, sans-serif";
  ctx.fillText(cert.id, 218, 1200);

  // Center Gold Scalloped Seal
  drawScallopedSeal(ctx, width / 2 - 40, 1142, darkLogo);

  // Right: Cursive Handwritten Signature + Vertical Divider + Orange Framed QR
  ctx.save();
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(1235, 1120);
  ctx.bezierCurveTo(1250, 1040, 1345, 1020, 1320, 1090);
  ctx.bezierCurveTo(1295, 1150, 1245, 1125, 1315, 1080);
  ctx.bezierCurveTo(1360, 1055, 1365, 1095, 1345, 1110);
  ctx.bezierCurveTo(1375, 1070, 1405, 1085, 1390, 1110);
  ctx.bezierCurveTo(1415, 1060, 1445, 1025, 1430, 1120);
  ctx.bezierCurveTo(1405, 1160, 1465, 1080, 1490, 1085);
  ctx.stroke();

  ctx.strokeStyle = "#475569";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(1210, 1138);
  ctx.lineTo(1505, 1138);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 24px system-ui, -apple-system, sans-serif";
  ctx.fillText("TypeX Akademiyasi", 1358, 1176);
  ctx.fillStyle = "#64748b";
  ctx.font = "600 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("Bosh menejer", 1358, 1208);

  // Orange vertical separator
  ctx.strokeStyle = "rgba(249, 115, 22, 0.45)";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(1556, 1030);
  ctx.lineTo(1556, 1240);
  ctx.stroke();

  // Orange-Bordered QR Card
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, getVerifyUrl(cert.id), {
    width: 174,
    margin: 1,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#f97316";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(1600, 1018, 200, 200, 18);
  ctx.fill();
  ctx.stroke();
  ctx.drawImage(qrCanvas, 1613, 1031, 174, 174);

  ctx.fillStyle = "#334155";
  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  ctx.fillText("QR orqali tekshirish", 1700, 1248);

  const link = document.createElement("a");
  link.download = `TypeX Akademiyasi Sertifikati-${cert.id}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function CertificateCard(props: { cert: CertificateInfo }): JSXElement {
  const [qrDataUrl, setQrDataUrl] = createSignal("");

  createEffect(() => {
    const id = props.cert.id;
    void QRCode.toDataURL(getVerifyUrl(id), {
      width: 190,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    }).then((url) => setQrDataUrl(url));
  });

  const scoreVal = () => props.cert.score ?? Math.round(props.cert.acc * 10);
  const tierVal = () =>
    props.cert.tier ?? computeTierLabel(props.cert.wpm);

  return (
    <div
      id="typex-certificate-print-area"
      class="relative mx-auto w-full max-w-5xl overflow-hidden rounded-2xl border shadow-2xl select-none"
      style={{
        "border-color": "#cbd5e1",
        "background-color": "#ffffff",
        color: "#0f172a",
      }}
    >
      {/* Background Guilloche Waves + Cheetah Watermark + Corner Geometric Ribbons */}
      <svg
        viewBox="0 0 1000 707"
        class="pointer-events-none absolute inset-0 h-full w-full"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {/* Subtle Flowing Curves */}
        <g fill="none" stroke="rgba(148, 163, 184, 0.16)" stroke-width="1.2">
          <path d="M -50 510 C 320 290 640 660 1050 120" />
          <path d="M -50 524 C 320 304 640 652 1050 134" />
          <path d="M -50 538 C 320 318 640 644 1050 148" />
          <path d="M -50 552 C 320 332 640 636 1050 162" />
          <path d="M -50 566 C 320 346 640 628 1050 176" />
          <path d="M -50 580 C 320 360 640 620 1050 190" />
        </g>

        {/* Top-Left Geometric Ribbon */}
        <polygon points="0,0 215,0 0,160" fill="#111827" />
        <polygon points="105,0 198,0 0,148 0,104" fill="#334155" />
        <polygon points="140,0 206,0 0,154 0,114" fill="#f97316" />
        <polygon points="0,178 38,148 38,184 0,214" fill="#f97316" />

        {/* Bottom-Right Geometric Ribbon */}
        <polygon points="1000,707 780,707 1000,555" fill="#111827" />
        <polygon points="915,707 802,707 1000,572 1000,645" fill="#f97316" />
        <polygon points="1000,538 960,568 960,533 1000,503" fill="#f97316" />

        {/* Hairline Frame */}
        <rect
          x="18"
          y="18"
          width="964"
          height="671"
          rx="10"
          fill="none"
          stroke="#e2e8f0"
          stroke-width="1.5"
        />
      </svg>

      {/* Right-Edge Soft Cheetah Watermark */}
      <img
        src="/images/favicon-light.png"
        alt=""
        aria-hidden="true"
        class="pointer-events-none absolute top-14 -right-12 h-72 w-72 opacity-[0.06] sm:h-96 sm:w-96"
      />

      {/* Main Content Container */}
      <div class="relative z-10 flex flex-col px-6 py-8 sm:px-14 sm:py-10">
        {/* Top Brand Row with Wing Lines */}
        <div class="mx-auto flex w-full max-w-2xl items-center justify-center gap-4">
          <div class="hidden h-[1px] flex-1 bg-slate-400 sm:block"></div>
          <div class="flex items-center gap-3">
            <img
              src="/images/favicon-light.png"
              alt="TypeX"
              class="h-11 w-11 rounded-xl shadow-xs sm:h-12 sm:w-12"
            />
            <span class="text-2xl font-black tracking-tight sm:text-3xl">
              <span style={{ color: "#111827" }}>Type</span>
              <span style={{ color: "#f97316" }}>X</span>
            </span>
            <div class="h-8 w-[1.5px] bg-slate-300"></div>
            <div class="text-left text-[11px] leading-tight font-semibold text-slate-500">
              <div>AI powered</div>
              <div>for a better future</div>
            </div>
          </div>
          <div class="hidden h-[1px] flex-1 bg-slate-400 sm:block"></div>
        </div>

        {/* SERTIFIKAT Title & Subtitle */}
        <div class="mt-5 text-center">
          <h2
            class="text-4xl font-black tracking-[0.08em] uppercase sm:text-6xl"
            style={{ color: "#0f172a" }}
          >
            SERTIFIKAT
          </h2>
          <p class="mt-2.5 text-sm leading-snug text-slate-600 sm:text-base">
            Ushbu sertifikat <strong class="text-slate-900">TypeX</strong>{" "}
            akademiyasi tomonidan
            <br />
            <strong class="text-slate-900">Rasmiy malaka sertifikati</strong>{" "}
            sifatida taqdim etiladi
          </p>

          {/* Top Orange Diamond Line */}
          <div class="mx-auto mt-3 flex max-w-md items-center justify-center">
            <div class="h-[2px] flex-1 bg-[#f97316]"></div>
            <span class="mx-1 h-2.5 w-2.5 rotate-45 bg-[#f97316]"></span>
            <div class="h-[2px] flex-1 bg-[#f97316]"></div>
          </div>

          {/* Recipient Name */}
          <div
            class="mt-3 text-3xl font-black tracking-tight sm:text-5xl"
            style={{ color: "#0f172a" }}
          >
            {props.cert.recipientName}
          </div>

          {/* Wide Bottom Orange Diamond Underline */}
          <div class="mx-auto mt-2.5 flex max-w-3xl items-center justify-center">
            <div class="h-[2px] flex-1 bg-[#f97316]"></div>
            <span class="mx-1 h-2.5 w-2.5 rotate-45 bg-[#f97316]"></span>
            <div class="h-[2px] flex-1 bg-[#f97316]"></div>
          </div>
        </div>

        {/* 4 Metric Cards */}
        <div class="mt-7 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div
            class="flex flex-col items-center justify-center rounded-2xl border px-4 py-4 text-center shadow-xs"
            style={{
              "border-color": "#cbd5e1",
              "background-color": "#f8fafc",
            }}
          >
            <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <span class="text-[#f97316]">◔</span>
              <span>Yozish tezligi</span>
            </div>
            <div class="mt-2 text-2xl font-black text-slate-900 tabular-nums sm:text-3xl">
              {Math.round(props.cert.wpm)} WPM
            </div>
            <div class="mt-1 text-xs font-semibold text-slate-500">
              Raw: {Math.round(props.cert.rawWpm)} WPM
            </div>
          </div>

          <div
            class="flex flex-col items-center justify-center rounded-2xl border px-4 py-4 text-center shadow-xs"
            style={{
              "border-color": "#cbd5e1",
              "background-color": "#f8fafc",
            }}
          >
            <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <span class="text-[#f97316]">▮▮</span>
              <span>Imtihon bali</span>
            </div>
            <div class="mt-2 text-2xl font-black text-slate-900 tabular-nums sm:text-3xl">
              {scoreVal()}{" "}
              <span class="text-sm font-bold text-slate-500">/ 1000</span>
            </div>
            <div class="mt-1 text-xs font-bold text-emerald-600">
              Aniqlik: {props.cert.acc.toFixed(1)}%
            </div>
          </div>

          <div
            class="flex flex-col items-center justify-center rounded-2xl border px-4 py-4 text-center shadow-xs"
            style={{
              "border-color": "#cbd5e1",
              "background-color": "#f8fafc",
            }}
          >
            <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <span class="text-[#f97316]">⚡</span>
              <span>Malaka darajasi</span>
            </div>
            <div class="mt-2 text-xl font-black text-[#f97316] sm:text-2xl">
              {tierVal()}
            </div>
            <div class="mt-1 text-xs font-semibold text-slate-500">
              Tasdiqlangan daraja
            </div>
          </div>

          <div
            class="flex flex-col items-center justify-center rounded-2xl border px-4 py-4 text-center shadow-xs"
            style={{
              "border-color": "#cbd5e1",
              "background-color": "#f8fafc",
            }}
          >
            <div class="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
              <span class="text-[#f97316]">◷</span>
              <span>Til va format</span>
            </div>
            <div class="mt-2 text-base font-black text-slate-900 sm:text-lg">
              {formatLanguageLabel(props.cert.language)}
            </div>
            <div class="mt-1 text-xs font-semibold text-slate-500">
              {formatModeLabel(props.cert.mode, props.cert.mode2)}
            </div>
          </div>
        </div>

        {/* Footer: Left Metadata · Center Gold Scalloped Seal · Right Signature + QR */}
        <div class="mt-8 flex flex-col items-center justify-between gap-6 sm:flex-row">
          {/* Left: Date & Certificate ID */}
          <div class="flex flex-col gap-3.5">
            <div class="flex items-center gap-3">
              <div class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-orange-200 bg-orange-50 text-xs text-[#f97316]">
                📅
              </div>
              <div>
                <div class="text-[11px] font-semibold text-slate-500">
                  Berilgan sana
                </div>
                <div class="text-sm font-black text-slate-900">
                  {formatIssuedDate(props.cert.issuedAt)}
                </div>
              </div>
            </div>

            <div class="flex items-center gap-3">
              <div class="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-orange-200 bg-orange-50 text-xs text-[#f97316]">
                ✔
              </div>
              <div>
                <div class="text-[11px] font-semibold text-slate-500">
                  Sertifikat ID
                </div>
                <div class="font-mono text-sm font-black text-[#f97316]">
                  {props.cert.id}
                </div>
              </div>
            </div>
          </div>

          {/* Center: Scalloped Gold Seal SVG */}
          <div class="relative grid h-32 w-32 shrink-0 place-items-center">
            <svg viewBox="0 0 200 200" class="h-full w-full drop-shadow-md">
              <defs>
                <linearGradient id="sealGold" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stop-color="#fbbf24" />
                  <stop offset="50%" stop-color="#f97316" />
                  <stop offset="100%" stop-color="#d97706" />
                </linearGradient>
              </defs>
              {/* Scalloped 24-point starburst seal */}
              <polygon
                fill="url(#sealGold)"
                points={Array.from({ length: 48 })
                  .map((_, i) => {
                    const r = i % 2 === 0 ? 96 : 86;
                    const a = (i * Math.PI) / 24 - Math.PI / 2;
                    return `${(100 + Math.cos(a) * r).toFixed(1)},${(100 + Math.sin(a) * r).toFixed(1)}`;
                  })
                  .join(" ")}
              />
              <circle
                cx="100"
                cy="100"
                r="78"
                fill="none"
                stroke="#fde68a"
                stroke-width="2"
              />
              <circle cx="100" cy="100" r="72" fill="#111827" />
              <circle
                cx="100"
                cy="100"
                r="65"
                fill="none"
                stroke="rgba(245,158,11,0.5)"
                stroke-width="1.2"
              />
            </svg>
            <div class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
              <img
                src="/images/favicon-dark.png"
                alt=""
                class="h-7 w-7 rounded-md"
              />
              <span class="mt-0.5 text-sm leading-none font-black text-white">
                TypeX
              </span>
              <span class="mt-0.5 text-[7px] font-bold tracking-[0.22em] text-amber-200 uppercase">
                CERTIFIED
              </span>
              <span class="mt-0.5 text-[10px] text-amber-400">★</span>
            </div>
          </div>

          {/* Right: Signature + Orange Divider + QR */}
          <div class="flex items-center gap-5">
            <div class="flex flex-col items-center text-center">
              <svg viewBox="0 0 180 56" class="h-11 w-36 text-slate-900">
                <path
                  d="M 16 44 C 24 12 68 8 56 34 C 44 54 22 46 58 28 C 82 18 82 36 70 42 C 88 24 102 30 94 42 C 108 20 124 8 118 46 C 110 56 138 24 156 26"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.4"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
              <div class="w-36 border-t border-slate-500 pt-1.5 text-xs font-black text-slate-900">
                TypeX Akademiyasi
              </div>
              <div class="text-[11px] font-semibold text-slate-500">
                Bosh menejer
              </div>
            </div>

            <div class="hidden h-20 w-[1.5px] bg-[#f97316]/45 sm:block"></div>

            <div class="flex flex-col items-center gap-1.5">
              <div
                class="rounded-xl border-2 p-1.5 shadow-xs"
                style={{
                  "border-color": "#f97316",
                  "background-color": "#ffffff",
                }}
              >
                <Show
                  when={qrDataUrl()}
                  fallback={
                    <div class="h-20 w-20 animate-pulse rounded bg-slate-100"></div>
                  }
                >
                  <img
                    src={qrDataUrl()}
                    alt={`QR ${props.cert.id}`}
                    class="h-20 w-20"
                  />
                </Show>
              </div>
              <span class="text-[10px] font-bold text-slate-700">
                QR orqali tekshirish
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
