import { isDevEnvironment } from "../../utils/misc";
import { devGet, devSet } from "../../utils/dev-store";
import { TypeUZResponse } from "../../utils/typeuz-response";
import { TypeUZRequest } from "../types";
import * as PublicDAL from "../../dal/public";
import * as UserDAL from "../../dal/user";
import * as db from "../../init/db";
import TypeUZError from "../../utils/error";
import {
  type CertificateInfo,
  GetTypingStatsResponse,
} from "@typeuz/contracts/public";
import Logger from "../../utils/logger";
import {
  escapeTelegramMarkdown,
  getTelegramBotToken,
  getTelegramChatIds,
} from "../../utils/telegram";

export async function getSpeedHistogram(
  _req: any,
): Promise<TypeUZResponse<{ [key: string]: number }>> {
  const { language, mode, mode2 } = _req.query;
  const data = await PublicDAL.getSpeedHistogram(language, mode, mode2);
  return new TypeUZResponse("Speed histogram retrieved", data as never);
}

export async function getTypingStats(
  _req: any,
): Promise<GetTypingStatsResponse> {
  const data = await PublicDAL.getTypingStats();
  return new TypeUZResponse("Public typing stats retrieved", data as never);
}

function normalizeAdTargetUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function buildPublicAdSlots(ads: {
  enabled?: boolean;
  slots?: Array<Record<string, unknown>>;
  creatives?: Array<Record<string, unknown>>;
}): Array<{
  slotId: string;
  mediaType?: "image" | "video" | "link";
  title?: string;
  description?: string;
  buttonText?: string;
  imageUrl?: string;
  videoUrl?: string;
  targetUrl?: string;
  size?: string;
  creativeId?: string;
}> {
  const creatives = Array.isArray(ads.creatives) ? ads.creatives : [];
  const slots = Array.isArray(ads.slots) ? ads.slots : [];

  return slots
    .filter((s) => s["enabled"] === true)
    .map((s) => {
      const cr =
        typeof s["creativeId"] === "string" && s["creativeId"] !== ""
          ? creatives.find((c) => c["id"] === s["creativeId"])
          : undefined;
      if (cr && cr["enabled"] === false) {
        return null;
      }
      const imageUrl =
        ((cr?.["imageUrl"] as string | undefined) ||
          (s["imageUrl"] as string | undefined) ||
          "")?.trim() ?? "";
      const videoUrl =
        ((cr?.["videoUrl"] as string | undefined) ||
          (s["videoUrl"] as string | undefined) ||
          "")?.trim() ?? "";
      const targetUrl = normalizeAdTargetUrl(
        cr?.["targetUrl"] ?? s["targetUrl"] ?? "",
      );
      const title =
        ((cr?.["title"] as string | undefined) ??
          (s["title"] as string | undefined))?.trim() || undefined;
      const description =
        ((cr?.["description"] as string | undefined) ??
          (s["description"] as string | undefined))?.trim() || undefined;
      const buttonText =
        ((cr?.["buttonText"] as string | undefined) ??
          (s["buttonText"] as string | undefined))?.trim() || undefined;

      const rawMediaType =
        (cr?.["mediaType"] as "image" | "video" | "link" | undefined) ??
        (s["mediaType"] as "image" | "video" | "link" | undefined);
      const mediaType: "image" | "video" | "link" =
        rawMediaType ??
        (videoUrl !== "" ? "video" : imageUrl !== "" ? "image" : "link");

      if (mediaType === "image" && imageUrl === "") return null;
      if (mediaType === "video" && videoUrl === "") return null;
      if (mediaType === "link" && targetUrl === "" && !title) return null;

      return {
        slotId: String(s["slotId"] ?? ""),
        mediaType,
        title,
        description,
        buttonText,
        imageUrl: imageUrl || undefined,
        videoUrl: videoUrl || undefined,
        targetUrl,
        size:
          (cr?.["size"] as string | undefined) ??
          (s["size"] as string | undefined),
        creativeId:
          (cr?.["id"] as string | undefined) ??
          (s["creativeId"] as string | undefined),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

export async function getPublicAdConfig(
  _req: any,
): Promise<
  TypeUZResponse<{
    enabled: boolean;
    slots: Array<{
      slotId: string;
      mediaType?: "image" | "video" | "link";
      title?: string;
      description?: string;
      buttonText?: string;
      imageUrl?: string;
      videoUrl?: string;
      targetUrl?: string;
      size?: string;
      creativeId?: string;
    }>;
  }>
> {
  const defaultEmpty = { enabled: false, slots: [] };

  if (isDevEnvironment()) {
    const ads = devGet<any>("ad_config");
    if (!ads || !ads.enabled) {
      return new TypeUZResponse("OK", defaultEmpty);
    }
    return new TypeUZResponse("OK", {
      enabled: true,
      slots: buildPublicAdSlots(ads),
    });
  }

  const pool = db.getDb();
  if (!pool) {
    return new TypeUZResponse("OK", defaultEmpty);
  }

  try {
    const res = await pool.query(
      "SELECT data FROM configuration WHERE _id = 'ad_config'",
    );
    if (res.rows.length === 0) {
      return new TypeUZResponse("OK", defaultEmpty);
    }

    const ads = res.rows[0]?.data;
    if (!ads || !ads.enabled) {
      return new TypeUZResponse("OK", defaultEmpty);
    }

    return new TypeUZResponse("OK", {
      enabled: true,
      slots: buildPublicAdSlots(ads),
    });
  } catch (e) {
    Logger.error(`Failed to load public ad config: ${String(e)}`);
    return new TypeUZResponse("OK", defaultEmpty);
  }
}

// --- Shared site content loader (also used by admin controller) ---
const SITE_CONTENT_KEY = "site_content";
const LEGAL_CONTENT_KEY = "legal_content";

type LegalSectionData = { title: string; content: string };
type LegalDocData = {
  privacy: LegalSectionData;
  terms: LegalSectionData;
  security: LegalSectionData;
};

type SiteContentData = {
  hero: { title: string; subtitle: string; description: string };
  features: Array<{ icon: string; title: string; description: string }>;
  aboutCards: Array<{ icon: string; title: string; description: string }>;
  footer: { brandName: string; tagline: string; telegram: string };
  legal?: LegalDocData;
};

const defaultSiteContent: SiteContentData = {
  hero: {
    title: "TypeX.uz",
    subtitle: "Tez yozishni o'rganing",
    description:
      "O'zbekistonning birinchi yozuv tezligini o'lchash platformasi. Klaviaturada tez va aniq yozishni o'rganing, do'stlar bilan bellashing va reytingda ko'tariling.",
  },
  features: [
    {
      icon: "fa-robot",
      title: "AI Tahlil",
      description:
        "Sun'iy intellekt orqali xatolaringizni tahlil qiling va haftalik hisobotlar oling",
    },
    {
      icon: "fa-tachometer-alt",
      title: "Tezlikni o'lchash",
      description:
        "WPM, aniqlik va vaqtni real vaqtda yuqori aniqlikda kuzating",
    },
    {
      icon: "fa-chart-bar",
      title: "Chuqur Statistika",
      description:
        "Barcha natijalaringizni bulutda saqlang va professional grafiklarda tahlil qiling",
    },
    {
      icon: "fa-trophy",
      title: "Global Reyting",
      description:
        "Jahon miqyosidagi yetakchilar bilan bellashing va Top 100 likka kiring",
    },
    {
      icon: "fa-palette",
      title: "O'zingizga moslash",
      description:
        "Yuzlab mavzular va shriftlar yordamida interfeysni to'liq shaxsiylashtiring",
    },
    {
      icon: "fa-user-friends",
      title: "Do'stlar bilan",
      description:
        "Do'stlaringizni qo'shing va birgalikda yozish tezligida musobaqalashing",
    },
  ],
  aboutCards: [
    {
      icon: "fa-language",
      title: "Ko'p tilli",
      description: "O'zbek, Rus va Ingliz tillarida yozing",
    },
    {
      icon: "fa-bolt",
      title: "Real vaqt",
      description: "Real vaqt rejimida natijalarni kuzating",
    },
    {
      icon: "fa-mobile-alt",
      title: "Moslashuvchan",
      description: "Barcha qurilmalarda ishlaydi",
    },
  ],
  footer: {
    brandName: "TypeX.uz",
    tagline: "O'zbekistonning birinchi yozuv tezligi platformasi",
    telegram: "https://t.me/typex_uz",
  },
};

async function loadSiteContent(): Promise<SiteContentData> {
  if (isDevEnvironment()) {
    const saved = devGet<SiteContentData>(SITE_CONTENT_KEY);
    const legalSaved = devGet<LegalDocData>(LEGAL_CONTENT_KEY);
    return { ...(saved ?? defaultSiteContent), ...(legalSaved ? { legal: legalSaved } : {}) };
  }
  let merged: SiteContentData = defaultSiteContent;
  try {
    const row = await db.queryOne<{ data: SiteContentData }>(
      "SELECT data FROM configuration WHERE _id = $1",
      [SITE_CONTENT_KEY],
    );
    if (row?.data !== undefined && row.data !== null) {
      merged = { ...defaultSiteContent, ...row.data };
    }
    const legalRow = await db.queryOne<{ data: LegalDocData }>(
      "SELECT data FROM configuration WHERE _id = $1",
      [LEGAL_CONTENT_KEY],
    );
    if (legalRow?.data !== undefined && legalRow.data !== null) {
      merged = { ...merged, legal: legalRow.data };
    }
  } catch (e) {
    Logger.error(`Failed to load site content from DB: ${String(e)}`);
  }
  return merged;
}

export async function getSiteContent(_req: any) {
  try {
    const data = await loadSiteContent();
    return new TypeUZResponse("OK", data as never);
  } catch (e) {
    Logger.error(`Failed to get site content: ${e}`);
    return new TypeUZResponse("Error", defaultSiteContent as never);
  }
}

export async function submitFeedback(req: any) {
  if (isDevEnvironment()) {
    return new TypeUZResponse("Fikr yuborildi (Dev Mode)", {});
  }

  const { title, description, imageBase64 } = req.body;

  const token = getTelegramBotToken();
  const chatIds = getTelegramChatIds();

  if (token !== "" && chatIds.length > 0) {
    let userDisplay = "Mehmon";
    const uid = req.ctx?.decodedToken?.uid;
    if (uid && uid !== "" && !uid.startsWith("guest_")) {
      try {
        const reporter = await UserDAL.getUser(uid, "submitFeedback");
        userDisplay = `${reporter.name} (${reporter.email ?? "Noma'lum"})`;
      } catch {
        userDisplay = `UID: ${uid}`;
      }
    }
    const safeUser = escapeTelegramMarkdown(userDisplay);
    const safeTitle = escapeTelegramMarkdown(String(title ?? ""));
    const safeDesc = escapeTelegramMarkdown(String(description ?? ""));
    const uidStr =
      uid && !uid.startsWith("guest_") ? `*UID:* \`${uid}\`\n` : "";
    const msg = `📩 *Yangi Fikr / Shikoyat*\n\n*Kimdan:* ${safeUser}\n${uidStr}*Mavzu:* ${safeTitle}\n*Tafsilot:* ${safeDesc}`;

    for (const chatId of chatIds) {
      try {
        if (imageBase64 && imageBase64.startsWith("data:image")) {
          const b64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");
          const buffer = Buffer.from(b64Data, "base64");

          const formData = new FormData();
          formData.append("chat_id", chatId);
          formData.append("caption", msg.slice(0, 1024));
          formData.append("parse_mode", "Markdown");

          const blob = new Blob([buffer], { type: "image/png" });
          formData.append("photo", blob, "screenshot.png");

          await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
            method: "POST",
            body: formData,
          });
        } else {
          await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text: msg,
              parse_mode: "Markdown",
            }),
          });
        }
      } catch (e) {
        Logger.error(`Error sending feedback to TG: ${e}`);
      }
    }
  }

  return new TypeUZResponse("Fikr muvaffaqiyatli yuborildi. Rahmat!", {});
}









export async function logAdView(
  req: TypeUZRequest<
    undefined,
    { slotId?: string; creativeId?: string; event?: "view" | "click" }
  >,
): Promise<TypeUZResponse<null>> {
  const { slotId, creativeId, event = "view" } = req.body ?? {};
  const counterField = event === "click" ? "clicks" : "views";

  if (isDevEnvironment()) {
    const ads = devGet<any>("ad_config");
    if (ads) {
      if (slotId && Array.isArray(ads.slots)) {
        const slot = ads.slots.find((s: any) => s.slotId === slotId);
        if (slot) slot[counterField] = Number(slot[counterField] ?? 0) + 1;
      }
      if (creativeId && Array.isArray(ads.creatives)) {
        const cr = ads.creatives.find((c: any) => c.id === creativeId);
        if (cr) cr[counterField] = Number(cr[counterField] ?? 0) + 1;
      }
      devSet("ad_config", ads);
    }
    return new TypeUZResponse("Logged", null);
  }

  const { getDb } = await import("../../init/db.js");
  const pool = getDb();
  if (!pool) return new TypeUZResponse("No DB", null);

  if (
    event !== "click" &&
    req.ctx?.decodedToken?.uid &&
    !req.ctx.decodedToken.uid.startsWith("guest_")
  ) {
    await pool
      .query(
        "UPDATE users SET ad_views = COALESCE(ad_views, 0) + 1 WHERE uid = $1",
        [req.ctx.decodedToken.uid],
      )
      .catch(() => undefined);
  }

  if (slotId || creativeId) {
    try {
      const row = await pool.query(
        "SELECT data FROM configuration WHERE _id = 'ad_config'",
      );
      const ads = row.rows[0]?.data as any;
      if (ads) {
        let changed = false;
        if (slotId && Array.isArray(ads.slots)) {
          const slot = ads.slots.find((s: any) => s.slotId === slotId);
          if (slot) {
            slot[counterField] = Number(slot[counterField] ?? 0) + 1;
            changed = true;
          }
        }
        if (creativeId && Array.isArray(ads.creatives)) {
          const cr = ads.creatives.find((c: any) => c.id === creativeId);
          if (cr) {
            cr[counterField] = Number(cr[counterField] ?? 0) + 1;
            changed = true;
          }
        }
        if (changed) {
          await pool.query(
            "UPDATE configuration SET data = $1::jsonb WHERE _id = 'ad_config'",
            [JSON.stringify(ads)],
          );
        }
      }
    } catch {
      // ignore non-critical telemetry error
    }
  }

  return new TypeUZResponse("Logged", null);
}

type CertificateDbRow = {
  id: string;
  uid: string;
  recipient_name: string;
  wpm: string | number;
  raw_wpm: string | number;
  acc: string | number;
  consistency: string | number | null;
  score: number | null;
  tier: string | null;
  mode: string;
  mode2: string;
  language: string;
  issued_at: string | number;
};

function computeCertificateTier(wpm: number): string {
  if (wpm >= 110) return "Grandmaster";
  if (wpm >= 85) return "Professional";
  if (wpm >= 60) return "Advanced";
  if (wpm >= 40) return "Intermediate";
  return "Standard";
}

export async function verifyCertificate(req: {
  params: { id: string };
}): Promise<TypeUZResponse<CertificateInfo>> {
  const id = (req.params?.id ?? "").trim();
  if (!id) {
    throw new TypeUZError(404, "Sertifikat ID ko'rsatilmagan");
  }

  if (isDevEnvironment()) {
    const store = devGet<Record<string, CertificateInfo>>("certificates") ?? {};
    const found = Object.values(store).find(
      (c) => c.id.toUpperCase() === id.toUpperCase(),
    );
    if (!found) {
      throw new TypeUZError(404, "Bunday sertifikat topilmadi");
    }
    return new TypeUZResponse("Certificate verified", found);
  }

  const row = await db.queryOne<CertificateDbRow>(
    `SELECT id, uid, recipient_name, wpm, raw_wpm, acc, consistency, score, tier, mode, mode2, language, issued_at
     FROM certificates
     WHERE UPPER(id) = UPPER($1)
     LIMIT 1`,
    [id],
  );
  if (!row) {
    throw new TypeUZError(404, "Bunday sertifikat topilmadi");
  }

  const wpmNum = Number(row.wpm);
  const accNum = Number(row.acc);

  return new TypeUZResponse("Certificate verified", {
    id: row.id,
    uid: row.uid,
    recipientName: row.recipient_name,
    wpm: wpmNum,
    rawWpm: Number(row.raw_wpm),
    acc: accNum,
    consistency:
      row.consistency !== null && row.consistency !== undefined
        ? Number(row.consistency)
        : null,
    score:
      row.score !== null && row.score !== undefined
        ? Number(row.score)
        : Math.round(accNum * 10),
    tier: row.tier ?? computeCertificateTier(wpmNum),
    mode: row.mode,
    mode2: row.mode2,
    language: row.language,
    issuedAt: Number(row.issued_at),
  });
}

type GameConfigDbRow = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  badge: string;
  is_enabled: boolean;
  sort_order: number;
  updated_at: string | number;
};

export async function getGames(): Promise<
  TypeUZResponse<
    Array<{
      id: string;
      slug: string;
      title: string;
      subtitle: string;
      badge: string;
      isEnabled: boolean;
      sortOrder: number;
      updatedAt: number;
    }>
  >
> {
  if (isDevEnvironment()) {
    const devGames = devGet<Array<Record<string, unknown>>>("games_config");
    if (devGames && devGames.length > 0) {
      return new TypeUZResponse(
        "Games loaded",
        devGames
          .filter((g) => g["isEnabled"] !== false)
          .map((g, i) => ({
            id: String(g["id"] ?? `game-${i}`),
            slug: String(g["slug"] ?? g["id"] ?? `game-${i}`),
            title: String(g["title"] ?? "Game"),
            subtitle: String(g["subtitle"] ?? ""),
            badge: String(g["badge"] ?? "3D"),
            isEnabled: Boolean(g["isEnabled"] ?? true),
            sortOrder: Number(g["sortOrder"] ?? i + 1),
            updatedAt: Number(g["updatedAt"] ?? Date.now()),
          })),
      );
    }
  }

  const rows = await db.queryAll<GameConfigDbRow>(
    `SELECT id, slug, title, subtitle, badge, is_enabled, sort_order, updated_at
     FROM games_config
     WHERE is_enabled = true
     ORDER BY sort_order ASC, id ASC`,
  );

  return new TypeUZResponse(
    "Games loaded",
    rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      subtitle: r.subtitle,
      badge: r.badge,
      isEnabled: r.is_enabled,
      sortOrder: Number(r.sort_order),
      updatedAt: Number(r.updated_at),
    })),
  );
}

export async function submitGameScore(req: {
  body: {
    gameId: string;
    playerName: string;
    wpm: number;
    score: number;
    won: boolean;
    rankOrStage?: string;
    language?: string;
  };
}): Promise<TypeUZResponse<null>> {
  const b = req.body;
  const id = `gs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = Date.now();
  const safeName = (b.playerName ?? "Mehmon").trim().slice(0, 80) || "Mehmon";

  if (!isDevEnvironment()) {
    await db.query(
      `INSERT INTO game_scores (id, game_id, player_name, wpm, score, rank_or_stage, won, language, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        b.gameId,
        safeName,
        Number(b.wpm ?? 0),
        Math.floor(Number(b.score ?? 0)),
        b.rankOrStage ?? null,
        Boolean(b.won),
        b.language ?? "uzbek",
        now,
      ],
    );
  }

  return new TypeUZResponse("Game score saved", null);
}

export async function getCodeConfig(): Promise<
  TypeUZResponse<{
    disabledLanguages: string[];
    customSnippets: Array<{
      id: string;
      language: string;
      title: string;
      filename: string;
      difficulty: "beginner" | "intermediate" | "advanced";
      description: string;
      code: string;
      isEnabled: boolean;
      updatedAt: number;
    }>;
  }>
> {
  const { getCodeConfigDoc } = await import("../../utils/code-store.js");
  const doc = await getCodeConfigDoc();
  return new TypeUZResponse("Code config loaded", {
    disabledLanguages: doc.disabledLanguages,
    customSnippets: doc.customSnippets.filter((s) => s.isEnabled !== false),
  });
}

export async function submitCodeScore(req: {
  body: {
    language: string;
    snippetId: string;
    snippetTitle: string;
    playerName: string;
    wpm: number;
    cpm: number;
    acc: number;
    timeMs: number;
  };
}): Promise<TypeUZResponse<null>> {
  const b = req.body;
  const { appendCodeScore } = await import("../../utils/code-store.js");
  const safeName = (b.playerName ?? "Mehmon").trim().slice(0, 80) || "Mehmon";
  await appendCodeScore({
    id: `cs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    language: String(b.language).trim().slice(0, 30),
    snippetId: String(b.snippetId).trim().slice(0, 80),
    snippetTitle: String(b.snippetTitle).trim().slice(0, 120),
    playerName: safeName,
    wpm: Math.round(Number(b.wpm ?? 0)),
    cpm: Math.round(Number(b.cpm ?? 0)),
    acc: Math.round(Number(b.acc ?? 0) * 10) / 10,
    timeMs: Math.max(0, Math.floor(Number(b.timeMs ?? 0))),
    createdAt: Date.now(),
  });
  return new TypeUZResponse("Code score saved", null);
}

