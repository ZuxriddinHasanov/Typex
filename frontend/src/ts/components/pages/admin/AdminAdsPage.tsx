import { createQuery } from "@tanstack/solid-query";
import { JSXElement, Show, For, createSignal, Switch, Match } from "solid-js";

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
  positionDesc: string;
  recommendedSize: string;
};

const PREDEFINED_SLOTS: SlotDefinition[] = [
  {
    id: "ad-landing-hero",
    label: "Bosh sahifa (Asosiy qism)",
    pageName: "Bosh sahifa",
    pagePath: "/",
    positionDesc: "Hero sarlavhasi va demo klaviaturaning ostida",
    recommendedSize: "Leaderboard (728x90) yoki Video",
  },
  {
    id: "ad-test-top",
    label: "Yozish testi (Tepa)",
    pageName: "Test sahifasi",
    pagePath: "/test",
    positionDesc: "Rejim sozlamalari ostida, matn yozish maydoni tepasida",
    recommendedSize: "Leaderboard (728x90) / Banner",
  },
  {
    id: "ad-test-bottom",
    label: "Yozish testi (Past)",
    pageName: "Test sahifasi",
    pagePath: "/test",
    positionDesc: "Qayta boshlash tugmasi va yozish maydonining pastida",
    recommendedSize: "Leaderboard (728x90) / Link karta",
  },
  {
    id: "ad-result",
    label: "Test natijasi (Pastki qism)",
    pageName: "Test natijasi",
    pagePath: "/test",
    positionDesc: "WPM grafik va tahlil tugmalari ostida, hamma tugatganda ko'radi",
    recommendedSize: "Leaderboard / Video / Promo",
  },
  {
    id: "ad-leaderboard",
    label: "Reyting sahifasi (Top osti)",
    pageName: "Reytinglar",
    pagePath: "/leaderboards",
    positionDesc: "Top peshqadamlar va reyting jadvalining pastida",
    recommendedSize: "Leaderboard (728x90) / Link karta",
  },
  {
    id: "ad-account-1",
    label: "Profil sahifasi (Tepa)",
    pageName: "Profil / Kabinet",
    pagePath: "/account",
    positionDesc: "Profil kartasi ostida, statistika va filtrlar tepasida",
    recommendedSize: "Leaderboard / Banner",
  },
  {
    id: "ad-account-2",
    label: "Profil sahifasi (Past)",
    pageName: "Profil / Kabinet",
    pagePath: "/account",
    positionDesc: "Statistika grafiklari va natijalar jadvali orasida",
    recommendedSize: "Leaderboard / Medium",
  },
  {
    id: "ad-about-1",
    label: "Loyiha haqida (Tepa)",
    pageName: "Loyiha haqida",
    pagePath: "/about",
    positionDesc: "Asosiy kirish qismidan keyin tepada",
    recommendedSize: "Banner / Medium",
  },
  {
    id: "ad-about-2",
    label: "Loyiha haqida (Past)",
    pageName: "Loyiha haqida",
    pagePath: "/about",
    positionDesc: "Sahifa oxirida, jamoa ma'lumotlari ostida",
    recommendedSize: "Leaderboard / Video",
  },
  {
    id: "ad-footer",
    label: "Sayt pastki qismi (Footer)",
    pageName: "Barcha sahifalar",
    pagePath: "/",
    positionDesc: "Butun sayt bo'ylab pastki Footer qismining tepasida",
    recommendedSize: "Leaderboard (728x90) / Promo karta",
  },
];

async function compressAdImage(file: File): Promise<string> {
  if (file.type === "image/gif" && file.size <= 700 * 1024) {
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
      const maxWidth = 1200;
      const maxHeight = 800;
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
      resolve(canvas.toDataURL("image/webp", 0.85));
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

function SlotWireframeDiagram(props: {
  slot: SlotDefinition;
  enabled: boolean;
  previewCreative?: AdCreative;
  slotData?: AdSlot;
}): JSXElement {
  const previewSrc = () =>
    props.previewCreative?.imageUrl || props.slotData?.imageUrl || "";
  const previewVideo = () =>
    props.previewCreative?.videoUrl || props.slotData?.videoUrl || "";
  const previewTitle = () =>
    props.previewCreative?.title || props.slotData?.title || "";
  const previewType = (): MediaType =>
    props.previewCreative?.mediaType ??
    props.slotData?.mediaType ??
    (previewVideo() !== "" ? "video" : previewSrc() !== "" ? "image" : "link");

  const HighlightedAdBox = () => (
    <div
      class={cn(
        "flex items-center justify-between gap-2 rounded-lg border-2 border-dashed px-2.5 py-2 transition-all",
        props.enabled
          ? "border-main bg-main/15 shadow-sm shadow-main/20"
          : "border-amber-500/60 bg-amber-500/10",
      )}
    >
      <div class="flex min-w-0 items-center gap-2">
        <Show when={previewSrc() !== ""}>
          <img
            src={previewSrc()}
            alt="Slot preview"
            class="h-7 w-12 shrink-0 rounded bg-bg object-cover"
          />
        </Show>
        <Show when={previewSrc() === "" && previewVideo() !== ""}>
          <div class="flex h-7 w-10 shrink-0 items-center justify-center rounded bg-bg text-main">
            <Fa icon="fa-play" class="text-[10px]" />
          </div>
        </Show>
        <div class="min-w-0">
          <div class="truncate text-[10px] font-black tracking-wide text-main uppercase">
            Aynan shu yerdan chiqadi
          </div>
          <div class="truncate text-[10px] font-semibold text-text">
            {previewTitle() ||
              (previewType() === "video" && previewVideo()
                ? "Video reklama"
                : previewSrc()
                  ? "Rasm banner"
                  : props.slotData?.targetUrl
                    ? "Link karta"
                    : "Hali kreativ biriktirilmagan")}
          </div>
        </div>
      </div>
      <span
        class={cn(
          "shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold uppercase",
          props.enabled
            ? "bg-green-600 text-white"
            : "bg-sub/20 text-sub",
        )}
      >
        {props.enabled ? "Faol" : "O'chiq"}
      </span>
    </div>
  );

  const PlaceholderBlock = (p: { label: string; tall?: boolean }) => (
    <div
      class={cn(
        "flex items-center justify-center rounded-md bg-sub/10 px-2 text-[10px] font-semibold text-sub/70",
        p.tall ? "h-12" : "h-6",
      )}
    >
      {p.label}
    </div>
  );

  return (
    <div class="overflow-hidden rounded-xl border border-sub/15 bg-bg/90 p-3">
      {/* Mini browser bar */}
      <div class="mb-2.5 flex items-center justify-between border-b border-sub/10 pb-2 text-[10px] text-sub">
        <div class="flex items-center gap-1.5">
          <span class="h-2 w-2 rounded-full bg-red-400/80"></span>
          <span class="h-2 w-2 rounded-full bg-amber-400/80"></span>
          <span class="h-2 w-2 rounded-full bg-green-400/80"></span>
          <span class="ml-1 font-mono text-text/80">
            typex.uz{props.slot.pagePath}
          </span>
        </div>
        <span class="rounded bg-sub-alt px-1.5 py-0.5 text-[9px] font-bold text-sub">
          {props.slot.pageName}
        </span>
      </div>

      {/* Page layout mockup */}
      <div class="flex flex-col gap-1.5">
        <Switch fallback={<HighlightedAdBox />}>
          <Match when={props.slot.id === "ad-landing-hero"}>
            <PlaceholderBlock label="Typex.uz Sarlavha + Boshlash Tugmasi" tall />
            <HighlightedAdBox />
            <PlaceholderBlock label="Qanday ishlaydi va Imkoniyatlar" />
          </Match>

          <Match when={props.slot.id === "ad-test-top"}>
            <PlaceholderBlock label="Test rejimi sozlamalari (Vaqt / So'zlar / Til)" />
            <HighlightedAdBox />
            <PlaceholderBlock label="Matn yozish maydoni (So'zlar)" tall />
          </Match>

          <Match when={props.slot.id === "ad-test-bottom"}>
            <PlaceholderBlock label="Matn yozish maydoni (So'zlar)" tall />
            <HighlightedAdBox />
            <PlaceholderBlock label="Sahifa pastki qismi" />
          </Match>

          <Match when={props.slot.id === "ad-result"}>
            <PlaceholderBlock label="WPM · Aniqlik · Grafik Natijalari" tall />
            <PlaceholderBlock label="Tezkor reytingga qo'shish va Tugmalar" />
            <HighlightedAdBox />
          </Match>

          <Match when={props.slot.id === "ad-leaderboard"}>
            <PlaceholderBlock label="Top 3 Peshqadamlar Podiumi" tall />
            <PlaceholderBlock label="Reyting jadvali (#4, #5, #6...)" />
            <HighlightedAdBox />
          </Match>

          <Match when={props.slot.id === "ad-account-1"}>
            <PlaceholderBlock label="Foydalanuvchi profili va Avatari" />
            <HighlightedAdBox />
            <PlaceholderBlock label="Filtrlar va Grafiklar" tall />
          </Match>

          <Match when={props.slot.id === "ad-account-2"}>
            <PlaceholderBlock label="Statistika grafiklari" tall />
            <HighlightedAdBox />
            <PlaceholderBlock label="So'nggi testlar tarixi jadvali" />
          </Match>

          <Match when={props.slot.id === "ad-about-1"}>
            <PlaceholderBlock label="Loyiha haqida sarlavha" />
            <HighlightedAdBox />
            <PlaceholderBlock label="Loyiha maqsadi va jamoa" tall />
          </Match>

          <Match when={props.slot.id === "ad-about-2"}>
            <PlaceholderBlock label="Loyiha maqsadi va imkoniyatlar" tall />
            <HighlightedAdBox />
          </Match>

          <Match when={props.slot.id === "ad-footer"}>
            <PlaceholderBlock label="Sahifa asosiy qismi" tall />
            <HighlightedAdBox />
            <PlaceholderBlock label="Footer (Sahifa havolalari & Telegram)" />
          </Match>
        </Switch>
      </div>
    </div>
  );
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
  const [size, setSize] = createSignal("leaderboard");
  const [autoAssignAll, setAutoAssignAll] = createSignal(false);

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
    setSize("leaderboard");
  };

  const handleAddCreative = async (e: Event) => {
    e.preventDefault();
    const type = mediaType();
    if (type === "image" && !imageUrl().trim()) {
      showErrorNotification("Rasm yuklang yoki rasm havolasini kiriting");
      return;
    }
    if (type === "video" && !videoUrl().trim()) {
      showErrorNotification("Video yuklang yoki MP4/YouTube havolasini kiriting");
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
      "Reklama barcha 10 ta joyga yoqildi!",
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

  return (
    <AdminLayout active="ads" title="Reklama boshqaruvi" wide>
      <div class="flex flex-col gap-8">
        {/* Global Status Banner */}
        <div class="rounded-3xl border border-sub/15 bg-bg/70 p-6 shadow-xl">
          <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div class="flex flex-col gap-2">
              <div class="flex items-center gap-3">
                <h2 class="text-xl font-black text-text">
                  Reklama Tizimi Holati
                </h2>
                <button
                  type="button"
                  onClick={toggleAd}
                  class={cn(
                    "rounded-xl px-4 py-1.5 text-xs font-black tracking-wide uppercase transition-all",
                    adQuery.data?.enabled === true
                      ? "bg-green-600 text-white shadow-md shadow-green-600/30"
                      : "bg-error/20 text-error",
                  )}
                >
                  {adQuery.data?.enabled === true
                    ? "● Yoqilgan (Saytda ko'rinmoqda)"
                    : "○ O'chirilgan"}
                </button>
              </div>
              <p class="text-sm text-sub">
                Rasm, Video (MP4 / YouTube) yoki Havola (Promo karta) qo&apos;shing va
                pastdagi vizual xaritalar orqali aynan qayerda chiqishini tanlang.
              </p>
            </div>

            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div class="rounded-2xl border border-sub/10 bg-sub-alt/25 px-4 py-3">
                <div class="text-xs text-sub">Faol joylar</div>
                <div class="mt-1 text-2xl font-black text-text">
                  {(adQuery.data?.slots ?? []).filter((s) => s.enabled).length} /{" "}
                  {PREDEFINED_SLOTS.length}
                </div>
              </div>
              <div class="rounded-2xl border border-sub/10 bg-sub-alt/25 px-4 py-3">
                <div class="text-xs text-sub">Kreativlar</div>
                <div class="mt-1 text-2xl font-black text-text">
                  {adQuery.data?.creatives?.length ?? 0}
                </div>
              </div>
              <div class="rounded-2xl border border-sub/10 bg-sub-alt/25 px-4 py-3">
                <div class="text-xs text-sub">Ko&apos;rishlar</div>
                <div class="mt-1 text-2xl font-black text-main">
                  {totalViews()}
                </div>
              </div>
              <div class="rounded-2xl border border-sub/10 bg-sub-alt/25 px-4 py-3">
                <div class="text-xs text-sub">Bosishlar</div>
                <div class="mt-1 text-2xl font-black text-text">
                  {totalClicks()}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Large Creative Builder + Live Preview */}
        <div class="grid gap-6 xl:grid-cols-12">
          <div class="rounded-3xl border border-sub/15 bg-bg/70 p-6 shadow-xl xl:col-span-7">
            <h2 class="mb-4 text-lg font-black text-text">
              Yangi Reklama Yaratish (Rasm / Video / Havola)
            </h2>

            {/* Format tabs */}
            <div class="mb-5 grid grid-cols-3 gap-2 rounded-2xl bg-sub-alt/30 p-1.5">
              <button
                type="button"
                onClick={() => setMediaType("image")}
                class={cn(
                  "flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all sm:text-sm",
                  mediaType() === "image"
                    ? "bg-main text-bg shadow-md"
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
                  "flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all sm:text-sm",
                  mediaType() === "video"
                    ? "bg-main text-bg shadow-md"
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
                  "flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition-all sm:text-sm",
                  mediaType() === "link"
                    ? "bg-main text-bg shadow-md"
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
                  <label class="mb-1.5 block text-xs font-bold text-sub uppercase">
                    Reklama nomi / Sarlavha
                  </label>
                  <input
                    aria-label="Reklama nomi"
                    value={title()}
                    onInput={(e) => setTitle(e.currentTarget.value)}
                    placeholder="Masalan: Uzum Market Chegirma"
                    class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                  />
                </div>
                <div>
                  <label class="mb-1.5 block text-xs font-bold text-sub uppercase">
                    Yo&apos;naltiruvchi havola (Target URL)
                  </label>
                  <input
                    aria-label="Havola URL"
                    value={targetUrl()}
                    onInput={(e) => setTargetUrl(e.currentTarget.value)}
                    placeholder="https://t.me/kanalingiz yoki https://sayt.uz"
                    class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                  />
                </div>
              </div>

              <Show when={mediaType() === "image"}>
                <div class="grid gap-3 rounded-2xl border border-sub/15 bg-sub-alt/20 p-4">
                  <label class="text-xs font-bold text-text">
                    Rasm yoki GIF yuklang (yoki havola kiriting)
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
                    class="w-full text-xs text-sub file:mr-4 file:rounded-full file:border-0 file:bg-main/20 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-main hover:file:bg-main/30"
                  />
                  <input
                    aria-label="Rasm URL"
                    value={imageUrl().startsWith("data:") ? "" : imageUrl()}
                    onInput={(e) => setImageUrl(e.currentTarget.value)}
                    placeholder="Yoki rasm URL kiriting (https://.../banner.png)"
                    class="w-full rounded-xl bg-bg p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                  />
                </div>
              </Show>

              <Show when={mediaType() === "video"}>
                <div class="grid gap-3 rounded-2xl border border-sub/15 bg-sub-alt/20 p-4">
                  <label class="text-xs font-bold text-text">
                    Video URL (YouTube / MP4 / WebM) yoki kichik video fayl (max 4MB)
                  </label>
                  <input
                    aria-label="Video URL"
                    value={videoUrl().startsWith("data:") ? "" : videoUrl()}
                    onInput={(e) => setVideoUrl(e.currentTarget.value)}
                    placeholder="https://youtube.com/watch?v=... yoki https://.../reklama.mp4"
                    class="w-full rounded-xl bg-bg p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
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
                    class="w-full text-xs text-sub file:mr-4 file:rounded-full file:border-0 file:bg-main/20 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-main hover:file:bg-main/30"
                  />
                </div>
              </Show>

              <Show when={mediaType() === "link" || mediaType() === "video"}>
                <div class="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label class="mb-1.5 block text-xs font-bold text-sub uppercase">
                      Qisqa matn / Tavsif (Ixtiyoriy)
                    </label>
                    <input
                      aria-label="Qisqa matn"
                      value={description()}
                      onInput={(e) => setDescription(e.currentTarget.value)}
                      placeholder="Masalan: Barcha foydalanuvchilar uchun 20% chegirma"
                      class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                    />
                  </div>
                  <div>
                    <label class="mb-1.5 block text-xs font-bold text-sub uppercase">
                      Tugma matni (Ixtiyoriy)
                    </label>
                    <input
                      aria-label="Tugma matni"
                      value={buttonText()}
                      onInput={(e) => setButtonText(e.currentTarget.value)}
                      placeholder="Masalan: Batafsil →"
                      class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                    />
                  </div>
                </div>
              </Show>

              <Show when={mediaType() === "link"}>
                <div>
                  <label class="mb-1.5 block text-xs font-bold text-sub uppercase">
                    Kichik ikonka/rasm URL (Ixtiyoriy)
                  </label>
                  <input
                    aria-label="Kichik rasm URL"
                    value={imageUrl().startsWith("data:") ? "" : imageUrl()}
                    onInput={(e) => setImageUrl(e.currentTarget.value)}
                    placeholder="https://.../logo.png (ixtiyoriy)"
                    class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                  />
                </div>
              </Show>

              <div class="grid items-end gap-4 sm:grid-cols-2">
                <div>
                  <label class="mb-1.5 block text-xs font-bold text-sub uppercase">
                    Banner o&apos;lchami
                  </label>
                  <select
                    aria-label="Banner o'lchami"
                    value={size()}
                    onInput={(e) => setSize(e.currentTarget.value)}
                    class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                  >
                    <option value="leaderboard">
                      Leaderboard (728x90 — Keng banner)
                    </option>
                    <option value="banner">Banner (468x60)</option>
                    <option value="medium">Medium Rectangle (300x250)</option>
                    <option value="skyscraper">Skyscraper (160x600)</option>
                    <option value="">Avtomatik kenglik</option>
                  </select>
                </div>

                <label class="flex cursor-pointer items-center gap-2.5 rounded-xl border border-sub/15 bg-sub-alt/30 px-4 py-3 text-xs font-semibold text-text">
                  <input
                    type="checkbox"
                    checked={autoAssignAll()}
                    onChange={(e) => setAutoAssignAll(e.currentTarget.checked)}
                    class="h-4 w-4 accent-main"
                  />
                  <span>Saqlangandan keyin darhol barcha joylarga yoqish</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={submitting()}
                class="mt-1 rounded-xl bg-main px-6 py-3.5 text-sm font-black text-bg shadow-lg shadow-main/20 transition-all hover:opacity-90 disabled:opacity-50"
              >
                {submitting()
                  ? "Saqlanmoqda..."
                  : "Kreativni saqlash"}
              </button>
            </form>
          </div>

          {/* Live Builder Preview */}
          <div class="flex flex-col justify-between rounded-3xl border border-sub/15 bg-bg/70 p-6 shadow-xl xl:col-span-5">
            <div>
              <div class="mb-4 flex items-center justify-between">
                <h2 class="text-lg font-black text-text">
                  Jonli Ko&apos;rinish (Namuna)
                </h2>
                <span class="rounded-full bg-main/15 px-3 py-1 text-[11px] font-bold text-main">
                  Saytda shunday ko&apos;rinadi
                </span>
              </div>
              <div class="flex min-h-[260px] items-center justify-center rounded-2xl border-2 border-dashed border-sub/20 bg-sub-alt/20 p-4">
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
                      Rasm, video yoki havola kiritsangiz bu yerda jonli
                      ko&apos;rinishi chiqadi.
                    </div>
                  }
                >
                  <AdContentRenderer preview item={livePreviewItem()} />
                </Show>
              </div>
            </div>
            <div class="mt-4 rounded-xl bg-sub-alt/30 p-3 text-xs text-sub">
              <b>Maslahat:</b> Eng yaxshi daromad va ko&apos;rinish uchun{" "}
              <b>Test natijasi</b>, <b>Yozish testi</b> va <b>Reyting</b>{" "}
              slotlariga banner yoki video ulang.
            </div>
          </div>
        </div>

        {/* Visual Slot Placement Map */}
        <div class="rounded-3xl border border-sub/15 bg-bg/70 p-6 shadow-xl">
          <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 class="text-xl font-black text-text">
                Reklama Joylari Xaritasi ({PREDEFINED_SLOTS.length} ta joy — ramka bilan ko&apos;rsatilgan)
              </h2>
              <p class="text-sm text-sub">
                Har bir kartadagi sariq-olovrang ramka reklamangiz saytning aynan
                qaysi qismida chiqishini ko&apos;rsatadi.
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

                  return (
                    <div class="flex flex-col gap-4 rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
                      <div class="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div class="flex items-center gap-2">
                            <h3 class="text-base font-black text-text">
                              {slotInfo.label}
                            </h3>
                            <span class="rounded-md bg-sub/15 px-2 py-0.5 font-mono text-[10px] text-sub">
                              {slotInfo.id}
                            </span>
                          </div>
                          <p class="mt-0.5 text-xs text-sub">
                            {slotInfo.positionDesc} · Tavsiya:{" "}
                            <b>{slotInfo.recommendedSize}</b>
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
                            "rounded-xl px-4 py-2 text-xs font-black transition-all",
                            slotData()?.enabled
                              ? "bg-green-600 text-white shadow-sm"
                              : "bg-sub-alt text-sub hover:text-text",
                          )}
                        >
                          {slotData()?.enabled ? "Yoqilgan" : "O'chirilgan"}
                        </button>
                      </div>

                      {/* Visual Page Frame Diagram */}
                      <SlotWireframeDiagram
                        slot={slotInfo}
                        enabled={slotData()?.enabled ?? false}
                        previewCreative={resolvedCreative()}
                        slotData={slotData()}
                      />

                      {/* Creative Assignment & Metrics */}
                      <div class="flex flex-wrap items-center justify-between gap-3">
                        <div class="min-w-[220px] flex-1">
                          <select
                            aria-label={slotInfo.label}
                            class="w-full rounded-xl bg-bg p-3 text-xs font-semibold text-text ring-1 ring-sub/20 outline-none focus:ring-main"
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
                                      `Kreativ #${idx() + 1} (${cr.size || "auto"})`}
                                  </option>
                                );
                              }}
                            </For>
                          </select>
                        </div>

                        <div class="flex items-center gap-3 text-xs font-bold">
                          <span class="rounded-lg bg-bg px-3 py-2 text-sub">
                            Ko&apos;rish:{" "}
                            <b class="text-text">{slotData()?.views ?? 0}</b>
                          </span>
                          <span class="rounded-lg bg-bg px-3 py-2 text-sub">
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
        <div class="rounded-3xl border border-sub/15 bg-bg/70 p-6 shadow-xl">
          <h2 class="mb-4 text-lg font-black text-text">
            Saqlangan Kreativlar Ro&apos;yxati ({adQuery.data?.creatives?.length ?? 0})
          </h2>
          <Show
            when={(adQuery.data?.creatives?.length ?? 0) > 0}
            fallback={
              <p class="text-sm text-sub">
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
                    <div class="flex flex-col justify-between gap-4 rounded-2xl border border-sub/15 bg-sub-alt/25 p-4 text-xs">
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
                          type="button"
                          onClick={() => void deleteCreative(cr.id)}
                          class="shrink-0 rounded-lg bg-error/15 px-2.5 py-1.5 text-error transition-colors hover:bg-error hover:text-bg"
                        >
                          <Fa icon="fa-trash" />
                        </button>
                      </div>

                      <div class="rounded-xl bg-bg/60 p-2">
                        <AdContentRenderer preview item={cr} />
                      </div>

                      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div class="text-sub">
                          Ko&apos;rish: <b class="text-text">{cr.views ?? 0}</b>{" "}
                          · Bosish: <b class="text-main">{cr.clicks ?? 0}</b>
                        </div>
                        <button
                          type="button"
                          onClick={() => applyCreativeToAllSlots(cr)}
                          class="rounded-xl bg-main px-3 py-2 font-bold text-bg transition-opacity hover:opacity-90"
                        >
                          Barcha 10 joyga qo&apos;llash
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
    </AdminLayout>
  );
}
