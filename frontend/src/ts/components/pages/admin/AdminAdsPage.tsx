import { createQuery } from "@tanstack/solid-query";
import { JSXElement, Show, For, createSignal } from "solid-js";

import Ape from "../../../ape";
import { queryClient } from "../../../queries";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import {
  AdContentRenderer,
  type AdRenderItem,
  type SlotId,
} from "../../common/AdContentRenderer";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

type MediaType = "image" | "video" | "link";

type AdSlot = {
  slotId: string;
  enabled: boolean;
  creativeId?: string;
  mediaType?: MediaType;
  title?: string;
  description?: string;
  buttonText?: string;
  imageUrl?: string;
  videoUrl?: string;
  targetUrl?: string;
  size?: string;
  views?: number;
  clicks?: number;
};

type AdCreative = {
  id: string;
  mediaType?: MediaType;
  title?: string;
  description?: string;
  buttonText?: string;
  imageUrl?: string;
  videoUrl?: string;
  targetUrl: string;
  size?: string;
  enabled?: boolean;
  views?: number;
  clicks?: number;
};

type SlotDefinition = {
  id: SlotId;
  label: string;
  pageName: string;
  pagePath: string;
  screenshotUrl: string;
  positionDesc: string;
  recommendedSize: string;
};

const PREDEFINED_SLOTS: SlotDefinition[] = [
  {
    id: "ad-landing-hero",
    label: "Bosh sahifa (Hero osti)",
    pageName: "Bosh sahifa",
    pagePath: "/landing",
    screenshotUrl: "/images/ad-slots/ad-landing-hero.jpg",
    positionDesc: "Hero sarlavhasi va demo klaviatura oynasining ostida",
    recommendedSize: "Asl o'lchami / Leaderboard / Video",
  },
  {
    id: "ad-test-bottom",
    label: "Yozish testi (Asosiy)",
    pageName: "Test sahifasi",
    pagePath: "/test",
    screenshotUrl: "/images/ad-slots/ad-test-bottom.jpg",
    positionDesc: "Yozish maydoni ostida (yozish paytida avtomatik yashirinadi)",
    recommendedSize: "Asl o'lchami / Leaderboard / Link",
  },
  {
    id: "ad-result",
    label: "Test natijasi (WPM grafik osti)",
    pageName: "Test natijasi",
    pagePath: "/test",
    screenshotUrl: "/images/ad-slots/ad-result.jpg",
    positionDesc: "WPM grafik va AI tahlil tugmalari ostida, test tugaganda chiqadi",
    recommendedSize: "Asl o'lchami / Video / Promo",
  },
  {
    id: "ad-leaderboard",
    label: "Reyting sahifasi (O'rta qism)",
    pageName: "Reytinglar",
    pagePath: "/leaderboards",
    screenshotUrl: "/images/ad-slots/ad-leaderboard.jpg",
    positionDesc: "Reyting filtrlari ostida, Top 3 peshqadamlar tepasida",
    recommendedSize: "Asl o'lchami / Leaderboard / Link",
  },
  {
    id: "ad-account-1",
    label: "Profil sahifasi (Statistika tepasi)",
    pageName: "Profil / Kabinet",
    pagePath: "/account",
    screenshotUrl: "/images/ad-slots/ad-account-1.jpg",
    positionDesc: "Profil kartasi va statistika tepasida ko'rinadi",
    recommendedSize: "Asl o'lchami / Leaderboard / Banner",
  },
  {
    id: "ad-about-1",
    label: "Loyiha haqida (Asosiy)",
    pageName: "Loyiha haqida",
    pagePath: "/about",
    screenshotUrl: "/images/ad-slots/ad-about-1.jpg",
    positionDesc: "Kirish statistika kartochkalari ostida ko'rinadi",
    recommendedSize: "Asl o'lchami / Banner / Medium",
  },
  {
    id: "ad-academy",
    label: "Darslar sahifasi (Akademiya)",
    pageName: "10 Barmoq Darslari",
    pagePath: "/academy",
    screenshotUrl: "/images/ad-slots/ad-academy.jpg",
    positionDesc: "Darslar va noutbuk klaviaturasi ostida ko'rinadi (mashq paytida yashirin)",
    recommendedSize: "Asl o'lchami / Leaderboard / Video",
  },
  {
    id: "ad-games",
    label: "3D O'yinlar sahifasi",
    pageName: "3D Yozuv O'yinlari",
    pagePath: "/games",
    screenshotUrl: "/images/ad-slots/ad-games.jpg",
    positionDesc: "3 ta 3D o'yin kartochkalari ostida ko'rinadi (o'yin paytida yashirin)",
    recommendedSize: "Asl o'lchami / Leaderboard / Video",
  },
  {
    id: "ad-certificates",
    label: "Sertifikat imtihoni sahifasi",
    pageName: "Sertifikatlar",
    pagePath: "/certificates",
    screenshotUrl: "/images/ad-slots/ad-certificates.jpg",
    positionDesc: "Imtihonni boshlash formasi ostida ko'rinadi",
    recommendedSize: "Asl o'lchami / Leaderboard / Promo",
  },
  {
    id: "ad-code",
    label: "Code Typing sahifasi (Dasturchilar)",
    pageName: "Kod Yozish Studiyasi",
    pagePath: "/code",
    screenshotUrl: "/images/ad-slots/ad-code.jpg",
    positionDesc: "12 til tanlash va mashqlar bo'limi ostida (kod terish payti yashirin)",
    recommendedSize: "Asl o'lchami / Leaderboard / IT Kurs Promo",
  },
  {
    id: "ad-footer",
    label: "Sayt pastki qismi (Footer)",
    pageName: "Footer (Barcha sahifalar)",
    pagePath: "/about",
    screenshotUrl: "/images/ad-slots/ad-footer.jpg",
    positionDesc: "Footer tepasida (Test sahifasida ketma-ket chiqmasligi uchun yashirinadi)",
    recommendedSize: "Asl o'lchami / Leaderboard / Promo",
  },
];

async function compressAdImage(file: File): Promise<string> {
  if (
    (file.type === "image/gif" ||
      file.type === "image/svg+xml" ||
      file.type === "image/png" ||
      file.type === "image/webp") &&
    file.size <= 700 * 1024
  ) {
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error("Faylni o'qib bo'lmadi"));
      reader.readAsDataURL(file);
    });
  }

  return await new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const maxWidth = 1600;
      const maxHeight = 1200;
      let { width, height } = img;
      if (width > maxWidth || height > maxHeight) {
        const ratio = Math.min(maxWidth / width, maxHeight / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Canvas yaratib bo'lmadi"));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      resolve(canvas.toDataURL("image/webp", 0.92));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Rasm formati qo'llab-quvvatlanmaydi"));
    };
    img.src = objectUrl;
  });
}

async function readVideoAsDataUrl(file: File): Promise<string> {
  const maxBytes = 4 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error(
      "Video fayl 4 MB dan katta. Kattaroq video uchun MP4 yoki YouTube havolasini (URL) kiriting.",
    );
  }
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Video faylni o'qib bo'lmadi"));
    reader.readAsDataURL(file);
  });
}

function invalidateAdsQueries(): void {
  void queryClient.invalidateQueries({ queryKey: ["admin", "adConfig"] });
  void queryClient.invalidateQueries({ queryKey: ["public", "ads"] });
}

export function AdminAdsPage(): JSXElement {
  const [submitting, setSubmitting] = createSignal(false);
  const [mediaType, setMediaType] = createSignal<MediaType>("image");
  const [title, setTitle] = createSignal("");
  const [description, setDescription] = createSignal("");
  const [buttonText, setButtonText] = createSignal("");
  const [imageUrl, setImageUrl] = createSignal("");
  const [videoUrl, setVideoUrl] = createSignal("");
  const [targetUrl, setTargetUrl] = createSignal("");
  const [size, setSize] = createSignal("");
  const [autoAssignAll, setAutoAssignAll] = createSignal(false);
  const [zoomedSlot, setZoomedSlot] = createSignal<SlotDefinition | null>(null);

  const adQuery = createQuery(() => ({
    queryKey: ["admin", "adConfig"],
    queryFn: async () => {
      const r = await Ape.admin.getAdConfig();
      return r.status === 200 ? r.body.data : null;
    },
  }));

  const saveConfig = async (
    nextConfig: {
      enabled: boolean;
      masterToggle: boolean;
      slots: AdSlot[];
      creatives: AdCreative[];
    },
    successMsg: string,
  ) => {
    try {
      const r = await Ape.admin.updateAdConfig({ body: nextConfig as never });
      if (r.status === 200) {
        showSuccessNotification(successMsg);
        invalidateAdsQueries();
        void adQuery.refetch();
      } else {
        showErrorNotification(`Saqlashda xatolik: ${r.status}`);
      }
    } catch {
      showErrorNotification("Server bilan ulanishda xatolik yuz berdi");
    }
  };

  const toggleAd = () => {
    const c = adQuery.data;
    if (!c) return;
    void saveConfig(
      {
        enabled: !c.enabled,
        masterToggle: c.masterToggle,
        slots: c.slots as AdSlot[],
        creatives: c.creatives as AdCreative[],
      },
      !c.enabled ? "Reklamalar yoqildi" : "Reklamalar o'chirildi",
    );
  };

  const resetBuilder = () => {
    setTitle("");
    setDescription("");
    setButtonText("");
    setImageUrl("");
    setVideoUrl("");
    setTargetUrl("");
    setSize("");
  };

  const handleAddCreative = async (e: Event) => {
    e.preventDefault();
    const type = mediaType();
    if (type === "image" && !imageUrl().trim()) {
      showErrorNotification("Rasm yuklang yoki rasm havolasini kiriting");
      return;
    }
    if (type === "video" && !videoUrl().trim()) {
      showErrorNotification(
        "Video yuklang yoki MP4/YouTube havolasini kiriting",
      );
      return;
    }
    if (type === "link" && !targetUrl().trim() && !title().trim()) {
      showErrorNotification("Havola (URL) yoki sarlavha kiriting");
      return;
    }

    setSubmitting(true);
    try {
      const r = await Ape.admin.addCreative({
        body: {
          mediaType: type,
          title: title().trim() || undefined,
          description: description().trim() || undefined,
          buttonText: buttonText().trim() || undefined,
          imageUrl: imageUrl().trim(),
          videoUrl: videoUrl().trim() || undefined,
          targetUrl: targetUrl().trim(),
          size: size() || undefined,
        },
      });
      if (r.status !== 200) {
        const msg =
          (r.body as { message?: string } | undefined)?.message ??
          `Xatolik: ${r.status}`;
        showErrorNotification(msg);
        return;
      }

      const added = r.body.data as AdCreative;
      if (autoAssignAll() && adQuery.data) {
        const current = adQuery.data;
        const byId = new Map<string, AdSlot>(
          (current.slots as AdSlot[]).map((s) => [s.slotId, s]),
        );
        const nextSlots: AdSlot[] = PREDEFINED_SLOTS.map((ps) => {
          const existing = byId.get(ps.id);
          return {
            slotId: ps.id,
            enabled: true,
            creativeId: added.id,
            mediaType: added.mediaType,
            title: added.title,
            description: added.description,
            buttonText: added.buttonText,
            imageUrl: added.imageUrl,
            videoUrl: added.videoUrl,
            targetUrl: added.targetUrl,
            size: added.size,
            views: existing?.views ?? 0,
            clicks: existing?.clicks ?? 0,
          };
        });
        await saveConfig(
          {
            enabled: true,
            masterToggle: current.masterToggle,
            slots: nextSlots,
            creatives: [...(current.creatives as AdCreative[]), added],
          },
          "Kreativ yaratildi va barcha joylarga yoqildi!",
        );
      } else {
        showSuccessNotification("Kreativ muvaffaqiyatli qo'shildi!");
        invalidateAdsQueries();
        void adQuery.refetch();
      }
      resetBuilder();
    } catch {
      showErrorNotification("Kreativ saqlashda xatolik yuz berdi");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteCreative = async (id: string) => {
    try {
      const res = await Ape.admin.deleteCreative({ params: { id } });
      if (res.status === 200) {
        showSuccessNotification("Kreativ o'chirildi");
        invalidateAdsQueries();
        void adQuery.refetch();
      } else {
        showErrorNotification(`Xatolik: ${res.status}`);
      }
    } catch {
      showErrorNotification("O'chirishda xatolik yuz berdi");
    }
  };

  const updateSlot = (slotId: string, updates: Partial<AdSlot>) => {
    const c = adQuery.data;
    if (!c) return;

    const existing = (c.slots as AdSlot[]).find((s) => s.slotId === slotId);
    const merged: AdSlot = {
      slotId,
      enabled: existing?.enabled ?? false,
      creativeId: existing?.creativeId ?? "",
      mediaType: existing?.mediaType,
      title: existing?.title,
      description: existing?.description,
      buttonText: existing?.buttonText,
      imageUrl: existing?.imageUrl ?? "",
      videoUrl: existing?.videoUrl ?? "",
      targetUrl: existing?.targetUrl ?? "",
      size: existing?.size,
      views: existing?.views ?? 0,
      clicks: existing?.clicks ?? 0,
      ...updates,
    };

    if (updates.creativeId !== undefined) {
      if (updates.creativeId !== "") {
        const cr = (c.creatives as AdCreative[]).find(
          (x) => x.id === updates.creativeId,
        );
        if (cr) {
          merged.mediaType = cr.mediaType;
          merged.title = cr.title;
          merged.description = cr.description;
          merged.buttonText = cr.buttonText;
          merged.imageUrl = cr.imageUrl ?? "";
          merged.videoUrl = cr.videoUrl ?? "";
          merged.targetUrl = cr.targetUrl;
          merged.size = cr.size;
          if (updates.enabled === undefined) {
            merged.enabled = true;
          }
        }
      } else {
        merged.creativeId = "";
        merged.mediaType = undefined;
        merged.title = undefined;
        merged.description = undefined;
        merged.buttonText = undefined;
        merged.imageUrl = "";
        merged.videoUrl = "";
        merged.targetUrl = "";
        merged.enabled = false;
      }
    }

    const exists = (c.slots as AdSlot[]).some((s) => s.slotId === slotId);
    const newSlots = exists
      ? (c.slots as AdSlot[]).map((s) => (s.slotId === slotId ? merged : s))
      : [...(c.slots as AdSlot[]), merged];

    void saveConfig(
      {
        enabled: c.enabled,
        masterToggle: c.masterToggle,
        slots: newSlots,
        creatives: c.creatives as AdCreative[],
      },
      "Slot saqlandi",
    );
  };

  const applyCreativeToAllSlots = (creative: AdCreative) => {
    const c = adQuery.data;
    if (!c) return;

    const byId = new Map<string, AdSlot>(
      (c.slots as AdSlot[]).map((s) => [s.slotId, s]),
    );
    const nextSlots: AdSlot[] = PREDEFINED_SLOTS.map((ps) => {
      const existing = byId.get(ps.id);
      return {
        slotId: ps.id,
        enabled: true,
        creativeId: creative.id,
        mediaType: creative.mediaType,
        title: creative.title,
        description: creative.description,
        buttonText: creative.buttonText,
        imageUrl: creative.imageUrl ?? "",
        videoUrl: creative.videoUrl ?? "",
        targetUrl: creative.targetUrl,
        size: creative.size,
        views: existing?.views ?? 0,
        clicks: existing?.clicks ?? 0,
      };
    });

    void saveConfig(
      {
        enabled: true,
        masterToggle: c.masterToggle,
        slots: nextSlots,
        creatives: c.creatives as AdCreative[],
      },
      `Reklama barcha ${PREDEFINED_SLOTS.length} ta joyga yoqildi!`,
    );
  };

  const livePreviewItem = (): AdRenderItem => ({
    mediaType: mediaType(),
    title:
      title().trim() ||
      (mediaType() === "link" ? "Namuna homiy reklama" : undefined),
    description: description().trim() || undefined,
    buttonText: buttonText().trim() || undefined,
    imageUrl: imageUrl().trim() || undefined,
    videoUrl: videoUrl().trim() || undefined,
    targetUrl: targetUrl().trim() || undefined,
    size: size() || undefined,
  });

  const totalViews = () =>
    (adQuery.data?.slots ?? []).reduce(
      (sum, s) => sum + Number((s as AdSlot).views ?? 0),
      0,
    );
  const totalClicks = () =>
    (adQuery.data?.slots ?? []).reduce(
      (sum, s) => sum + Number((s as AdSlot).clicks ?? 0),
      0,
    );
  const ctr = () => {
    const v = totalViews();
    const c = totalClicks();
    if (!v) return "0%";
    return `${((c / v) * 100).toFixed(1)}%`;
  };

  return (
    <AdminLayout active="ads" title="Reklama Studiyasi" wide>
      <div class="flex flex-col gap-6">
        {/* Global KPI + Master Switch Header */}
        <div class="flex flex-col justify-between gap-5 rounded-2xl border border-sub/15 bg-gradient-to-r from-main/10 via-sub-alt/30 to-sub-alt/10 p-6 lg:flex-row lg:items-center">
          <div class="flex flex-col gap-2">
            <div class="flex flex-wrap items-center gap-3">
              <h2 class="text-xl font-black text-text">
                Reklama Tizimi Holati
              </h2>
              <button
                type="button"
                onClick={toggleAd}
                class={cn(
                  "inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-black tracking-wide uppercase transition-all",
                  adQuery.data?.enabled === true
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-600/25"
                    : "border border-error/30 bg-error/15 text-error",
                )}
              >
                <span
                  class={cn(
                    "h-2 w-2 rounded-full",
                    adQuery.data?.enabled === true
                      ? "bg-white animate-pulse"
                      : "bg-error",
                  )}
                ></span>
                {adQuery.data?.enabled === true
                  ? "Saytda yoqilgan"
                  : "O'chirilgan"}
              </button>
            </div>
            <p class="max-w-2xl text-xs text-sub">
              Rasm, Video (MP4 / YouTube) yoki Havola karta qo&apos;shing va
              pastdagi <b>real sayt skrinshotlari</b> orqali reklamangiz aynan
              qayerdan chiqishini ko&apos;rib boshqaring.
            </p>
          </div>

          <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div class="rounded-xl border border-sub/15 bg-bg/70 px-4 py-3">
              <div class="text-[11px] font-bold text-sub uppercase">
                Faol joylar
              </div>
              <div class="mt-1 text-xl font-black text-text tabular-nums">
                {(adQuery.data?.slots ?? []).filter((s) => s.enabled).length} /{" "}
                {PREDEFINED_SLOTS.length}
              </div>
            </div>
            <div class="rounded-xl border border-sub/15 bg-bg/70 px-4 py-3">
              <div class="text-[11px] font-bold text-sub uppercase">
                Kreativlar
              </div>
              <div class="mt-1 text-xl font-black text-text tabular-nums">
                {adQuery.data?.creatives?.length ?? 0}
              </div>
            </div>
            <div class="rounded-xl border border-sub/15 bg-bg/70 px-4 py-3">
              <div class="text-[11px] font-bold text-sub uppercase">
                Ko&apos;rishlar
              </div>
              <div class="mt-1 text-xl font-black text-main tabular-nums">
                {totalViews()}
              </div>
            </div>
            <div class="rounded-xl border border-sub/15 bg-bg/70 px-4 py-3">
              <div class="text-[11px] font-bold text-sub uppercase">
                Bosish · CTR
              </div>
              <div class="mt-1 text-xl font-black text-text tabular-nums">
                {totalClicks()}{" "}
                <span class="text-xs font-bold text-sub">({ctr()})</span>
              </div>
            </div>
          </div>
        </div>

        {/* Creative Builder + Live Preview */}
        <div class="grid gap-6 xl:grid-cols-12">
          <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6 xl:col-span-7">
            <div class="mb-4 flex items-center justify-between">
              <h2 class="text-base font-black text-text">
                Yangi Reklama Yaratish
              </h2>
              <span class="text-[11px] font-semibold text-sub">
                3 xil format
              </span>
            </div>

            <div class="mb-5 grid grid-cols-3 gap-1.5 rounded-xl border border-sub/15 bg-bg/60 p-1">
              <button
                type="button"
                onClick={() => setMediaType("image")}
                class={cn(
                  "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all",
                  mediaType() === "image"
                    ? "bg-main text-bg shadow-sm"
                    : "text-sub hover:text-text",
                )}
              >
                <Fa icon="fa-image" />
                <span>Rasm / GIF</span>
              </button>
              <button
                type="button"
                onClick={() => setMediaType("video")}
                class={cn(
                  "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all",
                  mediaType() === "video"
                    ? "bg-main text-bg shadow-sm"
                    : "text-sub hover:text-text",
                )}
              >
                <Fa icon="fa-video" />
                <span>Video (MP4 / YT)</span>
              </button>
              <button
                type="button"
                onClick={() => setMediaType("link")}
                class={cn(
                  "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all",
                  mediaType() === "link"
                    ? "bg-main text-bg shadow-sm"
                    : "text-sub hover:text-text",
                )}
              >
                <Fa icon="fa-link" />
                <span>Havola Karta</span>
              </button>
            </div>

            <form
              onSubmit={(e) => void handleAddCreative(e)}
              class="flex flex-col gap-4"
            >
              <div class="grid gap-4 sm:grid-cols-2">
                <div>
                  <label class="mb-1.5 block text-[11px] font-bold text-sub uppercase">
                    Reklama nomi / Sarlavha
                  </label>
                  <input
                    aria-label="Reklama nomi"
                    value={title()}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                    placeholder="Masalan: Uzum Market Chegirma"
                    class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                  />
                </div>
                <div>
                  <label class="mb-1.5 block text-[11px] font-bold text-sub uppercase">
                    Yo&apos;naltiruvchi havola (Target URL)
                  </label>
                  <input
                    aria-label="Havola URL"
                    value={targetUrl()}
                    onInput={(e) => setTargetUrl(e.currentTarget.value)}
                    placeholder="https://t.me/kanalingiz yoki https://sayt.uz"
                    class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                  />
                </div>
              </div>

              <Show when={mediaType() === "image"}>
                <div class="grid gap-3 rounded-xl border border-dashed border-main/35 bg-bg/50 p-4">
                  <label class="text-xs font-bold text-text">
                    Rasm yoki GIF fayl tanlang (yoki havola kiriting)
                  </label>
                  <input
                    aria-label="Rasm fayli"
                    type="file"
                    accept="image/*,image/gif"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      if (!file) return;
                      void compressAdImage(file)
                        .then((dataUrl) => setImageUrl(dataUrl))
                        .catch((err: Error) =>
                          showErrorNotification(err.message),
                        );
                    }}
                    class="w-full text-xs text-sub file:mr-4 file:rounded-lg file:border-0 file:bg-main file:px-4 file:py-2 file:text-xs file:font-bold file:text-bg hover:file:opacity-90"
                  />
                  <input
                    aria-label="Rasm URL"
                    value={imageUrl().startsWith("data:") ? "" : imageUrl()}
                    onInput={(e) => setImageUrl(e.currentTarget.value)}
                    placeholder="Yoki rasm URL kiriting (https://.../banner.png)"
                    class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                  />
                </div>
              </Show>

              <Show when={mediaType() === "video"}>
                <div class="grid gap-3 rounded-xl border border-dashed border-main/35 bg-bg/50 p-4">
                  <label class="text-xs font-bold text-text">
                    Video URL (YouTube / MP4 / WebM) yoki video fayl (max 4MB)
                  </label>
                  <input
                    aria-label="Video URL"
                    value={videoUrl().startsWith("data:") ? "" : videoUrl()}
                    onInput={(e) => setVideoUrl(e.currentTarget.value)}
                    placeholder="https://youtube.com/watch?v=... yoki https://.../reklama.mp4"
                    class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                  />
                  <input
                    aria-label="Video fayli"
                    type="file"
                    accept="video/mp4,video/webm,video/ogg"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      if (!file) return;
                      void readVideoAsDataUrl(file)
                        .then((dataUrl) => setVideoUrl(dataUrl))
                        .catch((err: Error) =>
                          showErrorNotification(err.message),
                        );
                    }}
                    class="w-full text-xs text-sub file:mr-4 file:rounded-lg file:border-0 file:bg-main file:px-4 file:py-2 file:text-xs file:font-bold file:text-bg hover:file:opacity-90"
                  />
                </div>
              </Show>

              <Show when={mediaType() === "link" || mediaType() === "video"}>
                <div class="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label class="mb-1.5 block text-[11px] font-bold text-sub uppercase">
                      Qisqa matn / Tavsif (Ixtiyoriy)
                    </label>
                    <input
                      aria-label="Qisqa matn"
                      value={description()}
                      onInput={(e) => setDescription(e.currentTarget.value)}
                      placeholder="Masalan: Barcha foydalanuvchilar uchun 20% chegirma"
                      class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                    />
                  </div>
                  <div>
                    <label class="mb-1.5 block text-[11px] font-bold text-sub uppercase">
                      Tugma matni (Ixtiyoriy)
                    </label>
                    <input
                      aria-label="Tugma matni"
                      value={buttonText()}
                      onInput={(e) => setButtonText(e.currentTarget.value)}
                      placeholder="Masalan: Batafsil →"
                      class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                    />
                  </div>
                </div>
              </Show>

              <Show when={mediaType() === "link"}>
                <div>
                  <label class="mb-1.5 block text-[11px] font-bold text-sub uppercase">
                    Kichik ikonka/rasm URL (Ixtiyoriy)
                  </label>
                  <input
                    aria-label="Kichik rasm URL"
                    value={imageUrl().startsWith("data:") ? "" : imageUrl()}
                    onInput={(e) => setImageUrl(e.currentTarget.value)}
                    placeholder="https://.../logo.png (ixtiyoriy)"
                    class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                  />
                </div>
              </Show>

              <div class="grid items-end gap-4 sm:grid-cols-2">
                <div>
                  <label class="mb-1.5 block text-[11px] font-bold text-sub uppercase">
                    Banner o&apos;lchami
                  </label>
                  <select
                    aria-label="Banner o'lchami"
                    value={size()}
                    onInput={(e) => setSize(e.currentTarget.value)}
                    class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                  >
                    <option value="">
                      Asl o&apos;lchami (Rasm proporsiyasi bo&apos;yicha)
                    </option>
                    <option value="leaderboard">
                      Leaderboard (728x90 — Keng banner)
                    </option>
                    <option value="banner">Banner (468x60)</option>
                    <option value="medium">Medium Rectangle (360x360)</option>
                    <option value="skyscraper">Skyscraper (200x600)</option>
                  </select>
                </div>

                <label class="flex cursor-pointer items-center gap-2.5 rounded-xl border border-sub/15 bg-bg/50 px-3.5 py-2.5 text-xs font-semibold text-text">
                  <input
                    type="checkbox"
                    checked={autoAssignAll()}
                    onChange={(e) => setAutoAssignAll(e.currentTarget.checked)}
                    class="h-4 w-4 accent-main"
                  />
                  <span>Saqlangandan keyin barcha 7 joyga yoqish</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting()}
                class="mt-1 rounded-xl bg-main px-6 py-3 text-sm font-black text-bg shadow-md shadow-main/20 transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {submitting() ? "Saqlanmoqda..." : "Kreativni saqlash"}
              </button>
            </form>
          </div>

          {/* Live Builder Preview */}
          <div class="flex flex-col justify-between rounded-2xl border border-sub/15 bg-sub-alt/20 p-6 xl:col-span-5">
            <div>
              <div class="mb-4 flex items-center justify-between">
                <h2 class="text-base font-black text-text">
                  Jonli Ko&apos;rinish
                </h2>
                <span class="rounded-full bg-main/15 px-3 py-1 text-[11px] font-bold text-main">
                  Saytdagi haqiqiy holati
                </span>
              </div>
              <div class="flex min-h-[260px] items-center justify-center rounded-xl border border-dashed border-sub/25 bg-bg/60 p-4">
                <Show
                  when={
                    imageUrl().trim() !== "" ||
                    videoUrl().trim() !== "" ||
                    targetUrl().trim() !== "" ||
                    title().trim() !== ""
                  }
                  fallback={
                    <div class="text-center text-xs text-sub">
                      <Fa
                        icon="fa-eye"
                        class="mb-2 block text-2xl text-sub/40"
                      />
                      Rasm, video yoki havola kiritsangiz bu yerda real
                      ko&apos;rinishi chiqadi.
                    </div>
                  }
                >
                  <AdContentRenderer preview item={livePreviewItem()} />
                </Show>
              </div>
            </div>
            <div class="mt-4 rounded-xl border border-sub/10 bg-bg/60 p-3 text-xs text-sub">
              <b>Tavsiya:</b> O&apos;lchamni <b>Asl o&apos;lchami</b>da
              qoldirsangiz, yuklagan rasmingiz kesilmasdan va siqilmasdan aniq
              o&apos;z proporsiyasida chiqadi.
            </div>
          </div>
        </div>

        {/* Real Site Screenshots Map */}
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
          <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 class="text-lg font-black text-text">
                Real Sayt Skrinshotlari Xaritasi ({PREDEFINED_SLOTS.length} ta joy)
              </h2>
              <p class="mt-0.5 text-xs text-sub">
                Har bir kartada <b>typex.uz</b> ning haqiqiy sahifa skrinshoti va
                reklama aynan qayerdan chiqishi ko&apos;rsatilgan. Kattalashtirish
                uchun rasm ustiga bosing.
              </p>
            </div>
          </div>

          <Show
            when={adQuery.data}
            fallback={<p class="text-sm text-sub">Yuklanmoqda...</p>}
          >
            <div class="grid gap-6 lg:grid-cols-2">
              <For each={PREDEFINED_SLOTS}>
                {(slotInfo) => {
                  const slotData = () =>
                    adQuery.data?.slots?.find(
                      (s) => s.slotId === slotInfo.id,
                    ) as AdSlot | undefined;
                  const resolvedCreative = () => {
                    const cid = slotData()?.creativeId;
                    if (!cid) return undefined;
                    return (adQuery.data?.creatives ?? []).find(
                      (c) => c.id === cid,
                    ) as AdCreative | undefined;
                  };
                  const activeItem = (): AdRenderItem | null => {
                    const cr = resolvedCreative();
                    const sd = slotData();
                    const imageUrlVal = cr?.imageUrl || sd?.imageUrl || "";
                    const videoUrlVal = cr?.videoUrl || sd?.videoUrl || "";
                    const targetUrlVal = cr?.targetUrl || sd?.targetUrl || "";
                    const titleVal = cr?.title || sd?.title || "";
                    if (
                      !imageUrlVal &&
                      !videoUrlVal &&
                      !targetUrlVal &&
                      !titleVal
                    ) {
                      return null;
                    }
                    return {
                      slotId: slotInfo.id,
                      mediaType: cr?.mediaType ?? sd?.mediaType,
                      title: titleVal || undefined,
                      description: cr?.description ?? sd?.description,
                      buttonText: cr?.buttonText ?? sd?.buttonText,
                      imageUrl: imageUrlVal || undefined,
                      videoUrl: videoUrlVal || undefined,
                      targetUrl: targetUrlVal || undefined,
                      size: cr?.size ?? sd?.size,
                    };
                  };

                  return (
                    <div class="flex flex-col gap-4 rounded-2xl border border-sub/15 bg-bg/70 p-5 shadow-sm transition-colors hover:border-main/30">
                      {/* Card Header */}
                      <div class="flex flex-wrap items-start justify-between gap-3">
                        <div class="min-w-0">
                          <div class="flex flex-wrap items-center gap-2">
                            <h3 class="text-sm font-black text-text">
                              {slotInfo.label}
                            </h3>
                            <span class="rounded-md bg-sub/10 px-2 py-0.5 font-mono text-[10px] text-sub">
                              {slotInfo.id}
                            </span>
                          </div>
                          <p class="mt-1 text-xs text-sub">
                            {slotInfo.positionDesc}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            updateSlot(slotInfo.id, {
                              enabled: !(slotData()?.enabled ?? false),
                            })
                          }
                          class={cn(
                            "shrink-0 rounded-xl px-3.5 py-2 text-xs font-black transition-all",
                            slotData()?.enabled
                              ? "bg-emerald-600 text-white shadow-sm"
                              : "border border-sub/20 bg-sub-alt/40 text-sub hover:text-text",
                          )}
                        >
                          {slotData()?.enabled ? "Yoqilgan" : "O'chirilgan"}
                        </button>
                      </div>

                      {/* Real Page Screenshot */}
                      <div class="group relative overflow-hidden rounded-xl border border-sub/20 bg-bg">
                        <div class="flex items-center justify-between border-b border-sub/10 bg-sub-alt/40 px-3 py-1.5 text-[11px]">
                          <span class="font-mono text-sub">
                            typex.uz{slotInfo.pagePath}
                          </span>
                          <div class="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setZoomedSlot(slotInfo)}
                              class="inline-flex items-center gap-1 rounded bg-bg px-2 py-0.5 text-[10px] font-bold text-text ring-1 ring-sub/15 hover:text-main"
                            >
                              <Fa icon="fa-search-plus" />
                              <span>Kattalashtirish</span>
                            </button>
                            <a
                              href={slotInfo.pagePath}
                              target="_blank"
                              rel="noopener noreferrer"
                              class="inline-flex items-center gap-1 rounded bg-main/15 px-2 py-0.5 text-[10px] font-bold text-main hover:bg-main hover:text-bg"
                            >
                              <span>Ochish</span>
                              <Fa icon="fa-external-link-alt" />
                            </a>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setZoomedSlot(slotInfo)}
                          class="relative block w-full cursor-zoom-in overflow-hidden text-left"
                        >
                          <img
                            src={slotInfo.screenshotUrl}
                            alt={`${slotInfo.label} real sayt skrinshoti`}
                            loading="lazy"
                            class="aspect-[16/10] w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
                          />
                        </button>
                      </div>

                      {/* Assigned Creative Preview */}
                      <Show when={activeItem()}>
                        {(item) => (
                          <div class="rounded-xl border border-dashed border-main/40 bg-main/5 p-3">
                            <div class="mb-2 text-[10px] font-black tracking-wider text-main uppercase">
                              Hozir ushbu joyga ulangan reklama:
                            </div>
                            <AdContentRenderer preview compact item={item()} />
                          </div>
                        )}
                      </Show>

                      {/* Selector & Metrics */}
                      <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                        <div class="min-w-[200px] flex-1">
                          <select
                            aria-label={slotInfo.label}
                            class="w-full rounded-xl border border-sub/15 bg-sub-alt/40 px-3 py-2.5 text-xs font-semibold text-text outline-none focus:border-main"
                            value={slotData()?.creativeId ?? ""}
                            onChange={(e) =>
                              updateSlot(slotInfo.id, {
                                creativeId: e.currentTarget.value,
                              })
                            }
                          >
                            <option value="">(Reklama tanlanmagan)</option>
                            <For each={adQuery.data?.creatives ?? []}>
                              {(rawCr, idx) => {
                                const cr = rawCr as AdCreative;
                                const typeTag =
                                  cr.mediaType === "video" || cr.videoUrl
                                    ? "🎬 Video"
                                    : cr.mediaType === "link" && !cr.imageUrl
                                      ? "🔗 Havola"
                                      : "🖼️ Rasm";
                                return (
                                  <option value={cr.id}>
                                    {typeTag} —{" "}
                                    {cr.title ||
                                      `Kreativ #${idx() + 1} (${cr.size || "asl"})`}
                                  </option>
                                );
                              }}
                            </For>
                          </select>
                        </div>

                        <div class="flex items-center gap-2 text-xs font-bold tabular-nums">
                          <span class="rounded-lg border border-sub/10 bg-sub-alt/30 px-2.5 py-1.5 text-sub">
                            Ko&apos;rish:{" "}
                            <b class="text-text">{slotData()?.views ?? 0}</b>
                          </span>
                          <span class="rounded-lg border border-sub/10 bg-sub-alt/30 px-2.5 py-1.5 text-sub">
                            Bosish:{" "}
                            <b class="text-main">{slotData()?.clicks ?? 0}</b>
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>
        </div>

        {/* Creatives Library */}
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
          <h2 class="mb-4 text-base font-black text-text">
            Saqlangan Kreativlar Ro&apos;yxati (
            {adQuery.data?.creatives?.length ?? 0})
          </h2>
          <Show
            when={(adQuery.data?.creatives?.length ?? 0) > 0}
            fallback={
              <p class="text-xs text-sub">
                Hali kreativlar yo&apos;q. Yuqoridagi forma orqali rasm, video
                yoki havola qo&apos;shing.
              </p>
            }
          >
            <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              <For each={adQuery.data?.creatives ?? []}>
                {(rawCr, idx) => {
                  const cr = rawCr as AdCreative;
                  const typeLabel =
                    cr.mediaType === "video" || cr.videoUrl
                      ? "Video"
                      : cr.mediaType === "link" && !cr.imageUrl
                        ? "Havola karta"
                        : "Rasm";

                  return (
                    <div class="flex flex-col justify-between gap-4 rounded-2xl border border-sub/15 bg-bg/70 p-4 text-xs">
                      <div class="flex items-start justify-between gap-2">
                        <div class="min-w-0">
                          <div class="flex items-center gap-2">
                            <span class="rounded bg-main/15 px-2 py-0.5 text-[10px] font-bold text-main uppercase">
                              {typeLabel}
                            </span>
                            <span class="truncate text-sm font-black text-text">
                              {cr.title || `Kreativ #${idx() + 1}`}
                            </span>
                          </div>
                          <div class="mt-1 font-mono text-[10px] text-sub/60">
                            {cr.id}
                          </div>
                        </div>
                        <button
                          aria-label="Kreativni o'chirish"
                          type="button"
                          onClick={() => void deleteCreative(cr.id)}
                          class="shrink-0 rounded-lg bg-error/15 px-2.5 py-1.5 text-error transition-colors hover:bg-error hover:text-bg"
                        >
                          <Fa icon="fa-trash" />
                        </button>
                      </div>

                      <div class="rounded-xl bg-sub-alt/30 p-2">
                        <AdContentRenderer preview compact item={cr} />
                      </div>

                      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div class="text-sub tabular-nums">
                          Ko&apos;rish: <b class="text-text">{cr.views ?? 0}</b>{" "}
                          · Bosish: <b class="text-main">{cr.clicks ?? 0}</b>
                        </div>
                        <button
                          type="button"
                          onClick={() => applyCreativeToAllSlots(cr)}
                          class="rounded-xl bg-main px-3 py-2 font-bold text-bg transition-opacity hover:opacity-90"
                        >
                          Barcha {PREDEFINED_SLOTS.length} joyga qo&apos;llash
                        </button>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>
        </div>
      </div>

      {/* Fullscreen Screenshot Lightbox */}
      <Show when={zoomedSlot()}>
        {(slot) => (
          <div
            class="fixed inset-0 z-[200] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setZoomedSlot(null)}
          >
            <div
              class="relative w-full max-w-5xl overflow-hidden rounded-2xl border border-sub/20 bg-bg shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div class="flex items-center justify-between border-b border-sub/15 px-5 py-3.5">
                <div>
                  <div class="text-sm font-black text-text">
                    {slot().label}
                  </div>
                  <div class="text-xs text-sub">{slot().positionDesc}</div>
                </div>
                <div class="flex items-center gap-2">
                  <a
                    href={slot().pagePath}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="inline-flex items-center gap-1.5 rounded-xl bg-main px-3.5 py-2 text-xs font-bold text-bg"
                  >
                    <span>Real saytda ochish</span>
                    <Fa icon="fa-external-link-alt" />
                  </a>
                  <button
                    aria-label="Yopish"
                    type="button"
                    onClick={() => setZoomedSlot(null)}
                    class="grid h-9 w-9 place-items-center rounded-xl border border-sub/15 text-sub hover:text-text"
                  >
                    <Fa icon="fa-times" />
                  </button>
                </div>
              </div>
              <img
                src={slot().screenshotUrl}
                alt={slot().label}
                class="max-h-[80vh] w-full object-contain bg-bg"
              />
            </div>
          </div>
        )}
      </Show>
    </AdminLayout>
  );
}
