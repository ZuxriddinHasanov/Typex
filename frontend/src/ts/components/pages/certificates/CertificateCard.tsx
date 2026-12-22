import type { CertificateInfo } from "@typeuz/contracts/public";
import QRCode from "qrcode";
import { JSXElement, Show, createEffect, createSignal } from "solid-js";

import { Fa } from "../../common/Fa";

function formatLanguageLabel(lang: string): string {
  const map: Record<string, string> = {
    uzbek: "O'zbekcha (Lotin)",
    english: "English",
    russian: "Русский",
  };
  return map[lang.toLowerCase()] ?? lang;
}

function formatModeLabel(mode: string, mode2: string): string {
  if (mode === "time") return `Vaqt rejimi (${mode2}s)`;
  if (mode === "words") return `So'zlar rejimi (${mode2})`;
  if (mode === "quote") return `Iqtibos (${mode2})`;
  return `${mode} ${mode2}`;
}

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

export async function downloadCertificatePng(
  cert: CertificateInfo,
): Promise<void> {
  const width = 1600;
  const height = 1120;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  // Ivory parchment background
  ctx.fillStyle = "#fcfaf5";
  ctx.fillRect(0, 0, width, height);

  // Subtle corner radial accents
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.12,
    40,
    width * 0.5,
    height * 0.5,
    width * 0.75,
  );
  grad.addColorStop(0, "rgba(255, 90, 31, 0.08)");
  grad.addColorStop(1, "rgba(255, 255, 255, 0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Outer & Inner diplomatic borders
  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 6;
  ctx.strokeRect(42, 42, width - 84, height - 84);

  ctx.strokeStyle = "#ff5a1f";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(58, 58, width - 116, height - 116);

  // Top Header Badge
  ctx.fillStyle = "#ff5a1f";
  ctx.beginPath();
  ctx.roundRect(width / 2 - 190, 95, 380, 44, 22);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 18px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("TYPEX.UZ · TASDIQLANGAN NATIJA", width / 2, 124);

  // Main Title
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 54px Georgia, serif";
  ctx.fillText("RASMIY SERTIFIKAT", width / 2, 225);

  ctx.fillStyle = "#64748b";
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "Klaviatura yozish tezligi va aniqligini tasdiqlovchi hujjat",
    width / 2,
    268,
  );

  // Divider line
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 260, 305);
  ctx.lineTo(width / 2 + 260, 305);
  ctx.stroke();

  // Recipient label & name
  ctx.fillStyle = "#64748b";
  ctx.font = "700 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("USHBU SERTIFIKAT BERILADI:", width / 2, 365);

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 62px Georgia, serif";
  ctx.fillText(cert.recipientName, width / 2, 445);

  // Name underline
  ctx.strokeStyle = "#ff5a1f";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 340, 472);
  ctx.lineTo(width / 2 + 340, 472);
  ctx.stroke();

  // Metrics boxes
  const boxY = 535;
  const boxH = 190;
  const boxW = 320;
  const gap = 36;
  const startX = width / 2 - (boxW * 3 + gap * 2) / 2;

  const metrics = [
    {
      label: "YOZISH TEZLIGI",
      val: `${Math.round(cert.wpm)} WPM`,
      sub: `Raw: ${Math.round(cert.rawWpm)} WPM`,
      highlight: true,
    },
    {
      label: "ANIQLIK DARAJASI",
      val: `${cert.acc.toFixed(1)}%`,
      sub:
        cert.consistency !== null
          ? `Barqarorlik: ${cert.consistency.toFixed(1)}%`
          : "Tasdiqlangan",
      highlight: false,
    },
    {
      label: "TEST REJIMI VA TIL",
      val: formatLanguageLabel(cert.language),
      sub: formatModeLabel(cert.mode, cert.mode2),
      highlight: false,
    },
  ];

  metrics.forEach((m, i) => {
    const x = startX + i * (boxW + gap);
    ctx.fillStyle = m.highlight ? "#fff4ed" : "#f8fafc";
    ctx.strokeStyle = m.highlight ? "#ff5a1f" : "#cbd5e1";
    ctx.lineWidth = m.highlight ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(x, boxY, boxW, boxH, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#64748b";
    ctx.font = "700 16px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(m.label, x + boxW / 2, boxY + 46);

    ctx.fillStyle = m.highlight ? "#ea580c" : "#0f172a";
    ctx.font =
      i === 2
        ? "800 28px system-ui, -apple-system, sans-serif"
        : "900 46px system-ui, -apple-system, sans-serif";
    ctx.fillText(m.val, x + boxW / 2, boxY + 112);

    ctx.fillStyle = "#475569";
    ctx.font = "600 17px system-ui, -apple-system, sans-serif";
    ctx.fillText(m.sub, x + boxW / 2, boxY + 154);
  });

  // Footer left: signature & date
  ctx.textAlign = "left";
  ctx.fillStyle = "#475569";
  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.fillText("BERILGAN SANA:", 120, 860);
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 24px system-ui, -apple-system, sans-serif";
  ctx.fillText(formatIssuedDate(cert.issuedAt), 120, 898);

  ctx.fillStyle = "#475569";
  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.fillText("SERTIFIKAT ID:", 120, 955);
  ctx.fillStyle = "#ea580c";
  ctx.font = "800 24px monospace";
  ctx.fillText(cert.id, 120, 992);

  // Center Official Seal
  const sealX = width / 2;
  const sealY = 925;
  ctx.strokeStyle = "#ff5a1f";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#1e293b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 60, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 20px system-ui, -apple-system, sans-serif";
  ctx.fillText("TYPEX.UZ", sealX, sealY - 4);
  ctx.fillStyle = "#ff5a1f";
  ctx.font = "800 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("VERIFIED ✓", sealX, sealY + 22);

  // Right QR Code
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, getVerifyUrl(cert.id), {
    width: 170,
    margin: 1,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(width - 310, 815, 195, 195, 16);
  ctx.fill();
  ctx.stroke();
  ctx.drawImage(qrCanvas, width - 297, 828, 170, 170);

  ctx.fillStyle = "#475569";
  ctx.font = "600 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("QR kodni skanerlang", width - 212, 1034);

  const link = document.createElement("a");
  link.download = `typex-sertifikat-${cert.id}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function CertificateCard(props: { cert: CertificateInfo }): JSXElement {
  const [qrDataUrl, setQrDataUrl] = createSignal("");

  createEffect(() => {
    const id = props.cert.id;
    void QRCode.toDataURL(getVerifyUrl(id), {
      width: 180,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    }).then((url) => setQrDataUrl(url));
  });

  return (
    <div class="relative mx-auto w-full max-w-4xl overflow-hidden rounded-3xl border-4 border-slate-800 bg-[#fcfaf5] p-4 text-slate-900 shadow-2xl sm:p-8">
      {/* Inner Accent Frame */}
      <div class="relative rounded-2xl border-2 border-[#ff5a1f]/75 px-5 py-8 sm:px-10 sm:py-10">
        {/* Top Badge */}
        <div class="flex flex-col items-center text-center">
          <span
            class="inline-flex items-center gap-2 rounded-full bg-[#ff5a1f] px-4 py-1.5 text-[11px] font-black tracking-widest uppercase shadow-sm"
            style={{ color: "#ffffff" }}
          >
            <Fa icon="fa-award" />
            <span>TypeX.uz · Tasdiqlangan natija</span>
          </span>

          <h2 class="mt-5 font-serif text-3xl font-black tracking-wide text-slate-900 sm:text-5xl">
            RASMIY SERTIFIKAT
          </h2>
          <p class="mt-2 text-xs font-semibold text-slate-500 sm:text-sm">
            Klaviatura yozish tezligi va aniqligini rasman tasdiqlovchi hujjat
          </p>

          <div class="my-5 h-[2px] w-48 bg-slate-200"></div>

          <div class="text-[11px] font-bold tracking-widest text-slate-500 uppercase">
            Ushbu sertifikat egasiga beriladi:
          </div>
          <div class="mt-2 border-b-2 border-[#ff5a1f] px-6 pb-2 font-serif text-3xl font-black text-slate-950 sm:text-5xl">
            {props.cert.recipientName}
          </div>
        </div>

        {/* 3 Metrics */}
        <div class="mt-8 grid gap-4 sm:grid-cols-3">
          <div class="rounded-2xl border-2 border-[#ff5a1f] bg-[#fff4ed] p-4 text-center">
            <div class="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Yozish tezligi
            </div>
            <div class="mt-1 text-4xl font-black text-[#ea580c] tabular-nums">
              {Math.round(props.cert.wpm)} WPM
            </div>
            <div class="mt-1 text-xs font-semibold text-slate-600">
              Raw: {Math.round(props.cert.rawWpm)} WPM
            </div>
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <div class="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Aniqlik darajasi
            </div>
            <div class="mt-1 text-4xl font-black text-slate-900 tabular-nums">
              {props.cert.acc.toFixed(1)}%
            </div>
            <div class="mt-1 text-xs font-semibold text-slate-500">
              {props.cert.consistency !== null
                ? `Barqarorlik: ${props.cert.consistency.toFixed(1)}%`
                : "Tasdiqlangan"}
            </div>
          </div>

          <div class="rounded-2xl border border-slate-200 bg-white p-4 text-center">
            <div class="text-[11px] font-bold tracking-wider text-slate-500 uppercase">
              Rejim va Til
            </div>
            <div class="mt-2 text-lg font-black text-slate-900">
              {formatLanguageLabel(props.cert.language)}
            </div>
            <div class="mt-1 text-xs font-semibold text-slate-500">
              {formatModeLabel(props.cert.mode, props.cert.mode2)}
            </div>
          </div>
        </div>

        {/* Footer Metadata + Seal + QR */}
        <div class="mt-8 flex flex-col items-center justify-between gap-6 border-t border-slate-200 pt-6 sm:flex-row">
          <div class="space-y-2 text-center sm:text-left">
            <div>
              <div class="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Berilgan sana
              </div>
              <div class="text-sm font-extrabold text-slate-800">
                {formatIssuedDate(props.cert.issuedAt)}
              </div>
            </div>
            <div>
              <div class="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Sertifikat ID
              </div>
              <div class="font-mono text-sm font-black text-[#ea580c]">
                {props.cert.id}
              </div>
            </div>
          </div>

          {/* Official Seal */}
          <div class="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 border-[#ff5a1f] bg-white p-1 shadow-md">
            <div class="flex h-full w-full flex-col items-center justify-center rounded-full border border-slate-800 text-center">
              <span class="text-[11px] font-black text-slate-900">TYPEX.UZ</span>
              <span class="text-[9px] font-extrabold text-[#ff5a1f]">
                VERIFIED ✓
              </span>
            </div>
          </div>

          {/* Scannable QR Code */}
          <div class="flex flex-col items-center gap-1.5">
            <div class="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
              <Show
                when={qrDataUrl()}
                fallback={<div class="h-24 w-24 animate-pulse rounded bg-slate-100"></div>}
              >
                <img
                  src={qrDataUrl()}
                  alt={`QR ${props.cert.id}`}
                  class="h-24 w-24"
                />
              </Show>
            </div>
            <span class="text-[10px] font-semibold text-slate-500">
              QR orqali tekshirish
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
