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

  const scoreVal = cert.score ?? Math.round(cert.acc * 10);
  const tierVal = cert.tier ?? computeTierLabel(cert.wpm);

  // Cream diplomatic parchment background
  ctx.fillStyle = "#fdfbf6";
  ctx.fillRect(0, 0, width, height);

  // Subtle gold/orange radial vignette
  const grad = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    80,
    width * 0.5,
    height * 0.5,
    width * 0.65,
  );
  grad.addColorStop(0, "rgba(217, 119, 6, 0.04)");
  grad.addColorStop(1, "rgba(15, 23, 42, 0.04)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Watermark crest
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.03)";
  ctx.font = "900 170px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("TYPEX.UZ", width / 2, height * 0.53);
  ctx.restore();

  // Outer Navy Frame
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 10;
  ctx.strokeRect(48, 48, width - 96, height - 96);

  // Middle Gold Frame
  ctx.strokeStyle = "#b45309";
  ctx.lineWidth = 3;
  ctx.strokeRect(68, 68, width - 136, height - 136);

  // Fine Inner Guilloche hairline
  ctx.strokeStyle = "rgba(180, 83, 9, 0.4)";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(82, 82, width - 164, height - 164);

  // Top Header Text
  ctx.textAlign = "center";
  ctx.fillStyle = "#b45309";
  ctx.font = "800 22px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "O'ZBEKISTON RESPUBLIKASI  ·  TYPEX.UZ AKADEMIYASI",
    width / 2,
    160,
  );

  // Main Title
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 72px Georgia, serif";
  ctx.fillText("RASMIY MALAKA SERTIFIKATI", width / 2, 260);

  ctx.fillStyle = "#475569";
  ctx.font = "600 26px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    "Klaviaturada tez va aniq yozish ko'nikmasini tasdiqlovchi rasmiy hujjat",
    width / 2,
    315,
  );

  // Ornamental Divider
  ctx.strokeStyle = "#d97706";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 340, 356);
  ctx.lineTo(width / 2 + 340, 356);
  ctx.stroke();

  // Recipient
  ctx.fillStyle = "#64748b";
  ctx.font = "700 22px system-ui, -apple-system, sans-serif";
  ctx.fillText("USHBU SERTIFIKAT MUVAFFAQIYATLI TOPSHIRGANLIGI UCHUN BERILADI:", width / 2, 428);

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 84px Georgia, serif";
  ctx.fillText(cert.recipientName, width / 2, 535);

  ctx.strokeStyle = "#ff5a1f";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 440, 566);
  ctx.lineTo(width / 2 + 440, 566);
  ctx.stroke();

  // 4-Box Official Metrics Grid
  const boxY = 635;
  const boxH = 220;
  const boxW = 390;
  const gap = 32;
  const startX = width / 2 - (boxW * 4 + gap * 3) / 2;

  const metrics = [
    {
      label: "YOZISH TEZLIGI",
      val: `${Math.round(cert.wpm)} WPM`,
      sub: `Raw: ${Math.round(cert.rawWpm)} WPM`,
      highlight: true,
    },
    {
      label: "IMTIHON BALI",
      val: `${scoreVal} / 1000`,
      sub: `Aniqlik: ${cert.acc.toFixed(1)}%`,
      highlight: false,
    },
    {
      label: "MALAKA DARAJASI",
      val: tierVal,
      sub:
        cert.consistency !== null
          ? `Barqarorlik: ${cert.consistency.toFixed(1)}%`
          : "Tasdiqlangan daraja",
      highlight: false,
    },
    {
      label: "TIL VA FORMAT",
      val: formatLanguageLabel(cert.language),
      sub: formatModeLabel(cert.mode, cert.mode2),
      highlight: false,
    },
  ];

  metrics.forEach((m, i) => {
    const x = startX + i * (boxW + gap);
    ctx.fillStyle = m.highlight ? "#fff4ed" : "#ffffff";
    ctx.strokeStyle = m.highlight ? "#ff5a1f" : "#cbd5e1";
    ctx.lineWidth = m.highlight ? 3.5 : 2;
    ctx.beginPath();
    ctx.roundRect(x, boxY, boxW, boxH, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#64748b";
    ctx.font = "700 18px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(m.label, x + boxW / 2, boxY + 52);

    ctx.fillStyle = m.highlight ? "#ea580c" : "#0f172a";
    ctx.font =
      i >= 2
        ? "800 34px system-ui, -apple-system, sans-serif"
        : "900 50px system-ui, -apple-system, sans-serif";
    ctx.fillText(m.val, x + boxW / 2, boxY + 128);

    ctx.fillStyle = "#475569";
    ctx.font = "600 19px system-ui, -apple-system, sans-serif";
    ctx.fillText(m.sub, x + boxW / 2, boxY + 176);
  });

  // Bottom Left Metadata & Signature
  ctx.textAlign = "left";
  ctx.fillStyle = "#64748b";
  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  ctx.fillText("BERILGAN SANA:", 140, 1020);
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 28px system-ui, -apple-system, sans-serif";
  ctx.fillText(formatIssuedDate(cert.issuedAt), 140, 1062);

  ctx.fillStyle = "#64748b";
  ctx.font = "700 18px system-ui, -apple-system, sans-serif";
  ctx.fillText("SERIYA VA RAQAMI:", 140, 1135);
  ctx.fillStyle = "#b45309";
  ctx.font = "800 28px monospace";
  ctx.fillText(cert.id, 140, 1178);

  ctx.fillStyle = "#64748b";
  ctx.font = "600 18px system-ui, -apple-system, sans-serif";
  ctx.fillText(`Tekshirish: typex.uz/verify/${cert.id}`, 140, 1235);

  // Center Official Diplomatic Seal
  const sealX = width / 2;
  const sealY = 1110;
  ctx.strokeStyle = "#b45309";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 96, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(sealX, sealY, 80, 0, Math.PI * 2);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 26px Georgia, serif";
  ctx.fillText("TYPEX.UZ", sealX, sealY - 8);
  ctx.fillStyle = "#ff5a1f";
  ctx.font = "800 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("OFFICIAL VERIFIED", sealX, sealY + 22);
  ctx.fillStyle = "#b45309";
  ctx.font = "700 14px system-ui, -apple-system, sans-serif";
  ctx.fillText("★ 900+ PASSED ★", sealX, sealY + 46);

  // Right QR Verification Box
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, getVerifyUrl(cert.id), {
    width: 210,
    margin: 1,
    color: { dark: "#0f172a", light: "#ffffff" },
  });
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(width - 370, 975, 236, 236, 18);
  ctx.fill();
  ctx.stroke();
  ctx.drawImage(qrCanvas, width - 357, 988, 210, 210);

  ctx.fillStyle = "#475569";
  ctx.font = "700 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("QR kodni skanerlang", width - 252, 1242);

  const link = document.createElement("a");
  link.download = `typex-rasmiy-sertifikat-${cert.id}.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

export function CertificateCard(props: { cert: CertificateInfo }): JSXElement {
  const [qrDataUrl, setQrDataUrl] = createSignal("");

  createEffect(() => {
    const id = props.cert.id;
    void QRCode.toDataURL(getVerifyUrl(id), {
      width: 200,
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
      class="relative mx-auto w-full max-w-5xl overflow-hidden rounded-3xl border-[6px] p-4 shadow-2xl sm:p-8"
      style={{
        "border-color": "#0f172a",
        "background-color": "#fdfbf6",
        color: "#0f172a",
      }}
    >
      {/* Middle Bronze/Gold Frame */}
      <div
        class="relative rounded-2xl border-2 px-5 py-8 sm:px-12 sm:py-12"
        style={{ "border-color": "#b45309" }}
      >
        {/* Subtle Watermark */}
        <div
          class="pointer-events-none absolute inset-0 flex items-center justify-center font-serif text-6xl font-black tracking-widest select-none sm:text-8xl"
          style={{ color: "rgba(15, 23, 42, 0.035)" }}
        >
          TYPEX.UZ
        </div>

        {/* Header */}
        <div class="relative z-10 flex flex-col items-center text-center">
          <div
            class="text-[11px] font-black tracking-[0.22em] uppercase sm:text-xs"
            style={{ color: "#b45309" }}
          >
            O&apos;zbekiston Respublikasi · TypeX.uz Akademiyasi
          </div>

          <h2
            class="mt-3 font-serif text-3xl font-black tracking-wide sm:text-5xl"
            style={{ color: "#0f172a" }}
          >
            RASMIY MALAKA SERTIFIKATI
          </h2>
          <p
            class="mt-2 max-w-xl text-xs font-semibold sm:text-sm"
            style={{ color: "#475569" }}
          >
            Klaviaturada ko&apos;r-ko&apos;rona tez va aniq yozish bo&apos;yicha
            rasmiy attestatsiyadan muvaffaqiyatli o&apos;tganligini tasdiqlaydi
          </p>

          <div
            class="my-6 h-[2px] w-64"
            style={{ "background-color": "#d97706" }}
          ></div>

          <div
            class="text-[11px] font-bold tracking-widest uppercase"
            style={{ color: "#64748b" }}
          >
            Ushbu sertifikat egasiga beriladi:
          </div>
          <div
            class="mt-2 border-b-[3px] px-8 pb-2 font-serif text-3xl font-black sm:text-5xl"
            style={{
              color: "#0f172a",
              "border-color": "#ff5a1f",
            }}
          >
            {props.cert.recipientName}
          </div>
        </div>

        {/* 4 Metrics Cards */}
        <div class="relative z-10 mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div
            class="rounded-2xl border-2 p-4 text-center"
            style={{
              "border-color": "#ff5a1f",
              "background-color": "#fff4ed",
            }}
          >
            <div
              class="text-[11px] font-bold tracking-wider uppercase"
              style={{ color: "#64748b" }}
            >
              Yozish tezligi
            </div>
            <div
              class="mt-1.5 text-3xl font-black tabular-nums sm:text-4xl"
              style={{ color: "#ea580c" }}
            >
              {Math.round(props.cert.wpm)} WPM
            </div>
            <div
              class="mt-1 text-xs font-semibold"
              style={{ color: "#475569" }}
            >
              Raw: {Math.round(props.cert.rawWpm)} WPM
            </div>
          </div>

          <div
            class="rounded-2xl border p-4 text-center"
            style={{
              "border-color": "#cbd5e1",
              "background-color": "#ffffff",
            }}
          >
            <div
              class="text-[11px] font-bold tracking-wider uppercase"
              style={{ color: "#64748b" }}
            >
              Imtihon bali
            </div>
            <div
              class="mt-1.5 text-3xl font-black tabular-nums"
              style={{ color: "#0f172a" }}
            >
              {scoreVal()}{" "}
              <span class="text-base font-bold" style={{ color: "#64748b" }}>
                / 1000
              </span>
            </div>
            <div
              class="mt-1 text-xs font-semibold"
              style={{ color: "#059669" }}
            >
              Aniqlik: {props.cert.acc.toFixed(1)}%
            </div>
          </div>

          <div
            class="rounded-2xl border p-4 text-center"
            style={{
              "border-color": "#cbd5e1",
              "background-color": "#ffffff",
            }}
          >
            <div
              class="text-[11px] font-bold tracking-wider uppercase"
              style={{ color: "#64748b" }}
            >
              Malaka darajasi
            </div>
            <div
              class="mt-2 text-2xl font-black"
              style={{ color: "#b45309" }}
            >
              {tierVal()}
            </div>
            <div
              class="mt-1 text-xs font-semibold"
              style={{ color: "#64748b" }}
            >
              {props.cert.consistency !== null
                ? `Barqarorlik: ${props.cert.consistency.toFixed(1)}%`
                : "Tasdiqlangan daraja"}
            </div>
          </div>

          <div
            class="rounded-2xl border p-4 text-center"
            style={{
              "border-color": "#cbd5e1",
              "background-color": "#ffffff",
            }}
          >
            <div
              class="text-[11px] font-bold tracking-wider uppercase"
              style={{ color: "#64748b" }}
            >
              Til va Format
            </div>
            <div
              class="mt-2 text-lg font-black"
              style={{ color: "#0f172a" }}
            >
              {formatLanguageLabel(props.cert.language)}
            </div>
            <div
              class="mt-1 text-xs font-semibold"
              style={{ color: "#64748b" }}
            >
              {formatModeLabel(props.cert.mode, props.cert.mode2)}
            </div>
          </div>
        </div>

        {/* Footer Metadata + Embossed Seal + QR */}
        <div
          class="relative z-10 mt-9 flex flex-col items-center justify-between gap-6 border-t pt-7 sm:flex-row"
          style={{ "border-color": "#cbd5e1" }}
        >
          <div class="space-y-2 text-center sm:text-left">
            <div>
              <div
                class="text-[10px] font-bold tracking-wider uppercase"
                style={{ color: "#64748b" }}
              >
                Berilgan sana
              </div>
              <div class="text-sm font-extrabold" style={{ color: "#0f172a" }}>
                {formatIssuedDate(props.cert.issuedAt)}
              </div>
            </div>
            <div>
              <div
                class="text-[10px] font-bold tracking-wider uppercase"
                style={{ color: "#64748b" }}
              >
                Seriya va raqami
              </div>
              <div
                class="font-mono text-sm font-black"
                style={{ color: "#b45309" }}
              >
                {props.cert.id}
              </div>
            </div>
          </div>

          {/* Official Diplomatic Seal */}
          <div
            class="flex h-28 w-28 shrink-0 flex-col items-center justify-center rounded-full border-4 p-1 shadow-md"
            style={{
              "border-color": "#b45309",
              "background-color": "#ffffff",
            }}
          >
            <div
              class="flex h-full w-full flex-col items-center justify-center rounded-full border-2 text-center"
              style={{ "border-color": "#0f172a" }}
            >
              <span
                class="font-serif text-xs font-black"
                style={{ color: "#0f172a" }}
              >
                TYPEX.UZ
              </span>
              <span
                class="text-[9px] font-extrabold"
                style={{ color: "#ff5a1f" }}
              >
                VERIFIED ✓
              </span>
              <span
                class="mt-0.5 text-[8px] font-bold"
                style={{ color: "#b45309" }}
              >
                900+ PASSED
              </span>
            </div>
          </div>

          {/* QR Code */}
          <div class="flex flex-col items-center gap-1.5">
            <div
              class="rounded-xl border p-2 shadow-sm"
              style={{
                "border-color": "#cbd5e1",
                "background-color": "#ffffff",
              }}
            >
              <Show
                when={qrDataUrl()}
                fallback={
                  <div
                    class="h-24 w-24 animate-pulse rounded"
                    style={{ "background-color": "#f1f5f9" }}
                  ></div>
                }
              >
                <img
                  src={qrDataUrl()}
                  alt={`QR ${props.cert.id}`}
                  class="h-24 w-24"
                />
              </Show>
            </div>
            <span class="text-[10px] font-bold" style={{ color: "#64748b" }}>
              QR orqali tekshirish
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
