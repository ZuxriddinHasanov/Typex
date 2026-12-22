import { createForm } from "@tanstack/solid-form";
import { createMutation, createQuery } from "@tanstack/solid-query";
import { JSXElement, Show, For, createSignal } from "solid-js";

import Ape from "../../../ape";
import { queryClient } from "../../../queries";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

type AdSlot = {
  slotId: string;
  enabled: boolean;
  creativeId?: string;
  imageUrl?: string;
  targetUrl?: string;
  size?: string;
  views?: number;
  clicks?: number;
};

type AdCreative = {
  id: string;
  title?: string;
  imageUrl: string;
  targetUrl: string;
  size?: string;
  enabled?: boolean;
  views?: number;
  clicks?: number;
};

const PREDEFINED_SLOTS = [
  { id: "ad-landing-hero", label: "Bosh sahifa (Asosiy qism)" },
  { id: "ad-test-top", label: "Yozish testi (Tepa)" },
  { id: "ad-test-bottom", label: "Yozish testi (Past)" },
  { id: "ad-result", label: "Test natijasi (Pastki qism)" },
  { id: "ad-leaderboard", label: "Reyting sahifasi" },
  { id: "ad-account-1", label: "Profil sahifasi (Tepa)" },
  { id: "ad-account-2", label: "Profil sahifasi (Past)" },
  { id: "ad-about-1", label: "Loyiha haqida (Tepa)" },
  { id: "ad-about-2", label: "Loyiha haqida (Past)" },
  { id: "ad-footer", label: "Sayt pastki qismi (Footer)" },
];

async function compressAdImage(file: File): Promise<string> {
  // Preserve animated GIFs under 500 KB as-is
  if (file.type === "image/gif" && file.size <= 500 * 1024) {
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
      const compressed = canvas.toDataURL("image/webp", 0.85);
      resolve(compressed);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Rasm formati qo'llab-quvvatlanmaydi"));
    };
    img.src = objectUrl;
  });
}

function invalidateAdsQueries(): void {
  void queryClient.invalidateQueries({ queryKey: ["admin", "adConfig"] });
  void queryClient.invalidateQueries({ queryKey: ["public", "ads"] });
}

export function AdminAdsPage(): JSXElement {
  const [submitting, setSubmitting] = createSignal(false);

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
      const r = await Ape.admin.updateAdConfig({ body: nextConfig });
      if (r.status === 200) {
        showSuccessNotification(successMsg);
        invalidateAdsQueries();
        void adQuery.refetch();
      } else {
        showErrorNotification(`Xatolik: ${r.status}`);
      }
    } catch {
      showErrorNotification("Xatolik yuz berdi");
    }
  };

  const toggleAd = () => {
    const c = adQuery.data;
    if (!c) return;
    void saveConfig(
      { ...c, enabled: !c.enabled },
      !c.enabled ? "Reklamalar yoqildi" : "Reklamalar o'chirildi",
    );
  };

  const creativeForm = createForm(() => ({
    defaultValues: { title: "", imageUrl: "", targetUrl: "", size: "leaderboard" },
    onSubmit: async ({ value }) => {
      if (!value.imageUrl.trim()) {
        showErrorNotification("Iltimos, rasm yuklang yoki rasm URL kiriting");
        return;
      }
      setSubmitting(true);
      try {
        const r = await Ape.admin.addCreative({
          body: {
            title: value.title.trim() || undefined,
            imageUrl: value.imageUrl.trim(),
            targetUrl: value.targetUrl.trim(),
            size: value.size || undefined,
          },
        });
        if (r.status === 200) {
          showSuccessNotification("Kreativ muvaffaqiyatli qo'shildi");
          creativeForm.reset();
          invalidateAdsQueries();
          void adQuery.refetch();
        } else {
          showErrorNotification(`Xatolik: ${r.status}`);
        }
      } catch {
        showErrorNotification("Kreativ qo'shishda xatolik");
      } finally {
        setSubmitting(false);
      }
    },
  }));

  const deleteCreative = createMutation(() => ({
    mutationFn: async (id: string) =>
      Ape.admin.deleteCreative({ params: { id } }),
    onSuccess: (res) => {
      if (res.status === 200) {
        showSuccessNotification("Kreativ o'chirildi");
        invalidateAdsQueries();
        void adQuery.refetch();
      } else {
        showErrorNotification(`Xatolik: ${res.status}`);
      }
    },
    onError: () => showErrorNotification("O'chirishda xatolik"),
  }));

  const updateSlot = (slotId: string, updates: Partial<AdSlot>) => {
    const c = adQuery.data;
    if (!c) return;

    const existing = c.slots.find((s) => s.slotId === slotId);
    const merged: AdSlot = {
      slotId,
      enabled: existing?.enabled ?? false,
      creativeId: existing?.creativeId ?? "",
      imageUrl: existing?.imageUrl ?? "",
      targetUrl: existing?.targetUrl ?? "",
      size: existing?.size,
      views: existing?.views ?? 0,
      clicks: existing?.clicks ?? 0,
      ...updates,
    };

    if (updates.creativeId !== undefined) {
      if (updates.creativeId !== "") {
        const cr = c.creatives.find((x) => x.id === updates.creativeId);
        if (cr) {
          merged.imageUrl = cr.imageUrl;
          merged.targetUrl = cr.targetUrl;
          merged.size = cr.size;
          if (updates.enabled === undefined) {
            merged.enabled = true;
          }
        }
      } else {
        merged.creativeId = "";
        merged.imageUrl = "";
        merged.targetUrl = "";
        merged.enabled = false;
      }
    }

    const exists = c.slots.some((s) => s.slotId === slotId);
    const newSlots = exists
      ? c.slots.map((s) => (s.slotId === slotId ? merged : s))
      : [...c.slots, merged];

    void saveConfig({ ...c, slots: newSlots }, "Slot saqlandi");
  };

  const applyCreativeToAllSlots = (creative: AdCreative) => {
    const c = adQuery.data;
    if (!c) return;

    const byId = new Map<string, AdSlot>(c.slots.map((s) => [s.slotId, s]));
    const nextSlots: AdSlot[] = PREDEFINED_SLOTS.map((ps) => {
      const existing = byId.get(ps.id);
      return {
        slotId: ps.id,
        enabled: true,
        creativeId: creative.id,
        imageUrl: creative.imageUrl,
        targetUrl: creative.targetUrl,
        size: creative.size,
        views: existing?.views ?? 0,
        clicks: existing?.clicks ?? 0,
      };
    });

    void saveConfig(
      { ...c, enabled: true, slots: nextSlots },
      "Kreativ barcha reklama joylariga yoqildi",
    );
  };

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
    <AdminLayout active="ads" title="Reklama boshqaruvi">
      <div class="grid gap-6 lg:grid-cols-2">
        {/* Global Status */}
        <div class="flex flex-col justify-between rounded-2xl border border-sub/10 bg-bg/60 p-5">
          <div>
            <h2 class="mb-4 text-sm font-bold text-text">Umumiy Sozlamalar</h2>
            <Show
              when={adQuery.data}
              fallback={<p class="text-xs text-sub">Yuklanmoqda...</p>}
            >
              <div class="space-y-4 text-sm">
                <div class="flex items-center justify-between rounded-xl bg-sub-alt/30 p-3">
                  <span class="font-medium text-text">
                    Barcha reklamalar (Global holat)
                  </span>
                  <button
                    type="button"
                    onClick={toggleAd}
                    class={`rounded-lg px-4 py-1.5 text-xs font-bold transition-colors ${
                      adQuery.data?.enabled === true
                        ? "bg-green-600 text-white"
                        : "bg-sub-alt text-sub"
                    }`}
                  >
                    {adQuery.data?.enabled === true ? "Yoqilgan" : "O'chirilgan"}
                  </button>
                </div>

                <div class="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                  <div class="rounded-xl bg-sub-alt/20 p-3">
                    <div class="text-sub">Faol slotlar</div>
                    <div class="mt-1 text-lg font-black text-text">
                      {(adQuery.data?.slots ?? []).filter((s) => s.enabled).length} /{" "}
                      {PREDEFINED_SLOTS.length}
                    </div>
                  </div>
                  <div class="rounded-xl bg-sub-alt/20 p-3">
                    <div class="text-sub">Kreativlar</div>
                    <div class="mt-1 text-lg font-black text-text">
                      {adQuery.data?.creatives?.length ?? 0}
                    </div>
                  </div>
                  <div class="rounded-xl bg-sub-alt/20 p-3">
                    <div class="text-sub">Ko&apos;rishlar</div>
                    <div class="mt-1 text-lg font-black text-main">
                      {totalViews()}
                    </div>
                  </div>
                  <div class="rounded-xl bg-sub-alt/20 p-3">
                    <div class="text-sub">Bosishlar</div>
                    <div class="mt-1 text-lg font-black text-text">
                      {totalClicks()}
                    </div>
                  </div>
                </div>
              </div>
            </Show>
          </div>
          <p class="mt-4 text-xs text-sub">
            Eslatma: Kreativ qo&apos;shgandan so&apos;ng uni quyidagi{" "}
            <b>Reklama Joylari</b> ro&apos;yxatidan kerakli sahifaga tanlang yoki
            &quot;Barchasiga joylash&quot; tugmasini bosing.
          </p>
        </div>

        {/* Add creative */}
        <div class="rounded-2xl border border-sub/10 bg-bg/60 p-5">
          <h2 class="mb-4 text-sm font-bold text-text">
            Yangi Reklama Qo&apos;shish (Kreativ)
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void creativeForm.handleSubmit();
            }}
            class="flex flex-col gap-3"
          >
            <creativeForm.Field name="title">
              {(f) => (
                <input
                  aria-label="Reklama nomi"
                  value={f().state.value}
                  onInput={(e) => f().handleChange(e.currentTarget.value)}
                  placeholder="Reklama nomi (masalan: Uzum Banner)"
                  class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                />
              )}
            </creativeForm.Field>

            <creativeForm.Field name="imageUrl">
              {(f) => (
                <div class="flex flex-col gap-2">
                  <input
                    aria-label="Rasm fayli"
                    type="file"
                    accept="image/*,image/gif"
                    onChange={(e) => {
                      const file = e.currentTarget.files?.[0];
                      if (!file) return;
                      void compressAdImage(file)
                        .then((dataUrl) => f().handleChange(dataUrl))
                        .catch((err: Error) =>
                          showErrorNotification(err.message),
                        );
                    }}
                    class="w-full text-xs text-sub file:mr-4 file:rounded-full file:border-0 file:bg-main/20 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-main hover:file:bg-main/30"
                  />
                  <input
                    aria-label="Rasm URL"
                    value={f().state.value.startsWith("data:") ? "" : f().state.value}
                    onInput={(e) => f().handleChange(e.currentTarget.value)}
                    placeholder="Yoki rasm URL kiriting (https://...)"
                    class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                  />
                  <Show when={f().state.value}>
                    <div class="flex items-center gap-3 rounded-xl border border-sub/20 bg-sub-alt/30 p-2">
                      <img
                        src={f().state.value}
                        alt="Ad preview"
                        class="h-16 w-28 rounded-lg object-contain"
                      />
                      <button
                        type="button"
                        onClick={() => f().handleChange("")}
                        class="text-xs text-error hover:underline"
                      >
                        Rasmni olib tashlash
                      </button>
                    </div>
                  </Show>
                </div>
              )}
            </creativeForm.Field>

            <creativeForm.Field name="targetUrl">
              {(f) => (
                <input
                  aria-label="Havola URL"
                  value={f().state.value}
                  onInput={(e) => f().handleChange(e.currentTarget.value)}
                  placeholder="Havola URL (https://t.me/... yoki https://sayt.uz)"
                  class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                />
              )}
            </creativeForm.Field>

            <creativeForm.Field name="size">
              {(f) => (
                <select
                  aria-label="Banner o'lchami"
                  value={f().state.value}
                  onInput={(e) => f().handleChange(e.currentTarget.value)}
                  class="w-full rounded-xl bg-sub-alt p-3 text-sm text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                >
                  <option value="leaderboard">Leaderboard (728x90 — Keng banner)</option>
                  <option value="banner">Banner (468x60)</option>
                  <option value="medium">Medium Rectangle (300x250)</option>
                  <option value="skyscraper">Skyscraper (160x600)</option>
                  <option value="">Avtomatik o&apos;lcham</option>
                </select>
              )}
            </creativeForm.Field>

            <button
              type="submit"
              disabled={submitting()}
              class="rounded-xl bg-main px-4 py-2.5 text-sm font-bold text-bg hover:opacity-90 disabled:opacity-50"
            >
              {submitting() ? "Saqlanmoqda..." : "Kreativni qo'shish"}
            </button>
          </form>
        </div>
      </div>

      <div class="mt-6 grid gap-6 lg:grid-cols-2">
        {/* Slots Mapping */}
        <div class="rounded-2xl border border-sub/10 bg-bg/60 p-5">
          <h2 class="mb-4 text-sm font-bold text-text">
            Reklama Joylari (Slotlar — {PREDEFINED_SLOTS.length} ta joy)
          </h2>
          <Show
            when={adQuery.data}
            fallback={<p class="text-xs text-sub">Yuklanmoqda...</p>}
          >
            <div class="space-y-4">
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
                  const previewImg = () =>
                    resolvedCreative()?.imageUrl || slotData()?.imageUrl || "";

                  return (
                    <div class="flex flex-col gap-2 rounded-xl border border-sub/10 bg-sub-alt/30 p-4">
                      <div class="flex items-center justify-between gap-2">
                        <div>
                          <div class="text-sm font-bold text-text">
                            {slotInfo.label}
                          </div>
                          <div class="text-[11px] text-sub">
                            ID: {slotInfo.id} · Ko&apos;rish: {slotData()?.views ?? 0} ·
                            Bosish: {slotData()?.clicks ?? 0}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateSlot(slotInfo.id, {
                              enabled: !(slotData()?.enabled ?? false),
                            })
                          }
                          class={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                            slotData()?.enabled
                              ? "bg-green-600 text-white"
                              : "bg-sub-alt text-sub"
                          }`}
                        >
                          {slotData()?.enabled ? "Yoqilgan" : "O'chirilgan"}
                        </button>
                      </div>

                      <div class="mt-1 flex items-center gap-3">
                        <Show when={previewImg()}>
                          <img
                            src={previewImg()}
                            alt={slotInfo.label}
                            class="h-10 w-16 shrink-0 rounded-lg border border-sub/20 bg-bg object-contain"
                          />
                        </Show>
                        <select
                          aria-label={slotInfo.label}
                          class="w-full rounded-xl bg-bg p-2.5 text-xs text-text ring-1 ring-sub/20 outline-none focus:ring-main"
                          value={slotData()?.creativeId ?? ""}
                          onChange={(e) =>
                            updateSlot(slotInfo.id, {
                              creativeId: e.currentTarget.value,
                            })
                          }
                        >
                          <option value="">(Reklama tanlanmagan)</option>
                          <For each={adQuery.data?.creatives ?? []}>
                            {(cr, idx) => {
                              const item = cr as AdCreative;
                              return (
                                <option value={item.id}>
                                  {item.title ||
                                    `Kreativ #${idx() + 1} (${item.size || "auto"})`}
                                </option>
                              );
                            }}
                          </For>
                        </select>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>
        </div>

        {/* Existing creatives */}
        <div class="rounded-2xl border border-sub/10 bg-bg/60 p-5">
          <h2 class="mb-4 text-sm font-bold text-text">
            Mavjud kreativlar (Ro&apos;yxat)
          </h2>
          <Show
            when={(adQuery.data?.creatives?.length ?? 0) > 0}
            fallback={<p class="text-xs text-sub">Kreativlar yo&apos;q</p>}
          >
            <div class="space-y-3">
              <For each={adQuery.data?.creatives ?? []}>
                {(rawCr, idx) => {
                  const cr = rawCr as AdCreative;
                  return (
                    <div class="flex flex-col gap-3 rounded-xl border border-sub/10 bg-sub-alt/30 p-4 text-xs">
                      <div class="flex items-center justify-between gap-2">
                        <div>
                          <div class="text-sm font-bold text-text">
                            {cr.title || `Kreativ #${idx() + 1}`}
                          </div>
                          <div class="font-mono text-[10px] text-sub opacity-60">
                            ID: {cr.id}
                          </div>
                        </div>
                        <div class="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => applyCreativeToAllSlots(cr)}
                            class="rounded-lg bg-main/15 px-2.5 py-1.5 font-bold text-main hover:bg-main hover:text-bg"
                          >
                            Barcha slotlarga joylash
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteCreative.mutate(cr.id)}
                            class="rounded-lg bg-error/20 px-2.5 py-1.5 text-error hover:bg-error hover:text-bg"
                          >
                            <Fa icon="fa-trash" />
                          </button>
                        </div>
                      </div>
                      <div class="flex items-center gap-3">
                        <img
                          src={cr.imageUrl}
                          alt={cr.title || "Ad image"}
                          class="h-16 w-28 shrink-0 rounded-lg border border-sub/20 bg-bg object-contain"
                        />
                        <div class="flex min-w-0 flex-col gap-1">
                          <span class="truncate text-main">
                            Havola: {cr.targetUrl || "Kiritilmagan"}
                          </span>
                          <span class="text-sub">
                            O&apos;lcham: {cr.size || "Avtomatik"} · Ko&apos;rish:{" "}
                            {cr.views ?? 0} · Bosish: {cr.clicks ?? 0}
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
      </div>
    </AdminLayout>
  );
}
