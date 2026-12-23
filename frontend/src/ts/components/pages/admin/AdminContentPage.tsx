import { createQuery } from "@tanstack/solid-query";
import { JSXElement, createSignal, For, createEffect, Show } from "solid-js";
import Ape from "../../../ape";
import { queryClient } from "../../../queries";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

type ContentCard = {
  icon: string;
  title: string;
  description: string;
};

type LegalSection = {
  title: string;
  content: string;
};

type LegalKey = "privacy" | "terms" | "security";

type TabKey = "hero-footer" | "cards" | "legal";

const ICON_PRESETS: Array<{ cls: string; label: string }> = [
  { cls: "fas fa-keyboard", label: "Klaviatura" },
  { cls: "fas fa-tachometer-alt", label: "Tezlik" },
  { cls: "fas fa-trophy", label: "Mukofot" },
  { cls: "fas fa-chart-bar", label: "Statistika" },
  { cls: "fas fa-robot", label: "AI Tahlil" },
  { cls: "fas fa-bolt", label: "Shiddat" },
  { cls: "fas fa-language", label: "Til" },
  { cls: "fas fa-mobile-alt", label: "Mobil" },
  { cls: "fas fa-graduation-cap", label: "Akademiya" },
  { cls: "fas fa-shield-alt", label: "Xavfsizlik" },
];

const LEGAL_META: Array<{
  key: LegalKey;
  label: string;
  href: string;
  badge: string;
}> = [
  {
    key: "privacy",
    label: "Maxfiylik siyosati",
    href: "/privacy-policy",
    badge: "/privacy-policy",
  },
  {
    key: "terms",
    label: "Foydalanish shartlari",
    href: "/terms-of-service",
    badge: "/terms-of-service",
  },
  {
    key: "security",
    label: "Xavfsizlik siyosati",
    href: "/security-policy",
    badge: "/security-policy",
  },
];

function VisualGuideCard(props: {
  image: string;
  alt: string;
  badge: string;
  title: string;
  subtitle: string;
  href: string;
  children?: JSXElement;
}): JSXElement {
  return (
    <div class="rounded-2xl border border-sub/20 bg-bg/50 p-4 flex flex-col gap-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <span class="inline-flex items-center gap-1.5 rounded-lg bg-main/15 border border-main/30 px-2.5 py-1 text-xs font-bold text-main">
            <Fa icon="fa-map-pin" />
            {props.badge}
          </span>
          <span class="text-xs font-semibold text-sub truncate">
            {props.subtitle}
          </span>
        </div>
        <a
          href={props.href}
          target="_blank"
          rel="noopener noreferrer"
          class="inline-flex items-center gap-1.5 rounded-lg border border-sub/25 px-2.5 py-1 text-xs font-semibold text-text hover:border-main hover:text-main transition-colors"
        >
          <span>Saytda ko&apos;rish</span>
          <Fa icon="fa-external-link-alt" />
        </a>
      </div>

      <div class="text-sm font-bold text-text">{props.title}</div>

      <div class="relative overflow-hidden rounded-xl border border-main/30 bg-bg">
        <img
          src={props.image}
          alt={props.alt}
          class="w-full h-auto max-h-[260px] object-cover object-top block"
          loading="lazy"
        />
      </div>

      <Show when={props.children}>{props.children}</Show>
    </div>
  );
}

function CardListEditor(props: {
  title: string;
  description: string;
  guideImage: string;
  guideAlt: string;
  guideBadge: string;
  guideHref: string;
  cards: ContentCard[];
  onAdd: () => void;
  onRemove: (idx: number) => void;
  onUpdate: (idx: number, field: keyof ContentCard, val: string) => void;
}): JSXElement {
  return (
    <div class="rounded-2xl border border-sub/20 bg-sub-alt p-5 flex flex-col gap-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-sub/15 pb-4">
        <div>
          <h3 class="text-base font-bold text-text flex items-center gap-2">
            <Fa icon="fa-th-large" class="text-main" />
            {props.title}
          </h3>
          <p class="text-xs text-sub mt-0.5">{props.description}</p>
        </div>
        <button
          type="button"
          onClick={() => props.onAdd()}
          class="inline-flex items-center gap-2 rounded-xl bg-main! text-bg! px-4 py-2 text-xs font-bold hover:opacity-90 transition-opacity shrink-0"
        >
          <Fa icon="fa-plus" />
          Yangi kartochka qo&apos;shish
        </button>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div class="lg:col-span-5 lg:sticky lg:top-4">
          <VisualGuideCard
            image={props.guideImage}
            alt={props.guideAlt}
            badge={props.guideBadge}
            title="Saytdagi joylashuvi"
            subtitle="Har bir tahrir darhol shu blokda chiqadi"
            href={props.guideHref}
          />
        </div>

        <div class="lg:col-span-7 flex flex-col gap-4">
          <Show
            when={props.cards.length > 0}
            fallback={
              <div class="rounded-xl border border-dashed border-sub/30 bg-bg/40 p-6 text-center text-sm text-sub">
                Hozircha kartochkalar yo&apos;q. Yuqoridagi tugma orqali qo&apos;shing.
              </div>
            }
          >
            <For each={props.cards}>
              {(card, idx) => (
                <div class="rounded-xl border border-sub/20 bg-bg/60 p-4 flex flex-col gap-3">
                  <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                      <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-main/15 text-main border border-main/25">
                        <i class={card.icon || "fas fa-star"}></i>
                      </span>
                      <span class="text-xs font-bold text-text">
                        Kartochka #{idx() + 1}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => props.onRemove(idx())}
                      class="inline-flex items-center gap-1.5 rounded-lg bg-transparent! border border-error/30 px-2.5 py-1 text-xs font-semibold text-error hover:bg-error/10! transition-colors"
                    >
                      <Fa icon="fa-trash-alt" />
                      O&apos;chirish
                    </button>
                  </div>

                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label class="flex flex-col gap-1">
                      <span class="text-xs font-semibold text-sub">
                        Sarlavha
                      </span>
                      <input
                        type="text"
                        class="w-full rounded-xl bg-sub-alt border border-sub/25 px-3 py-2 text-sm text-text outline-none focus:border-main"
                        value={card.title}
                        onInput={(e) =>
                          props.onUpdate(idx(), "title", e.currentTarget.value)
                        }
                        placeholder="Masalan: Aniq Tahlil"
                      />
                    </label>

                    <label class="flex flex-col gap-1">
                      <span class="text-xs font-semibold text-sub">
                        Ikona klassi (FontAwesome)
                      </span>
                      <input
                        type="text"
                        class="w-full rounded-xl bg-sub-alt border border-sub/25 px-3 py-2 text-sm font-mono text-text outline-none focus:border-main"
                        value={card.icon}
                        onInput={(e) =>
                          props.onUpdate(idx(), "icon", e.currentTarget.value)
                        }
                        placeholder="fas fa-bolt"
                      />
                    </label>
                  </div>

                  <div class="flex flex-wrap gap-1.5">
                    <For each={ICON_PRESETS}>
                      {(preset) => (
                        <button
                          type="button"
                          onClick={() =>
                            props.onUpdate(idx(), "icon", preset.cls)
                          }
                          title={preset.label}
                          class={cn(
                            "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
                            card.icon === preset.cls
                              ? "bg-main! text-bg! border-main font-bold"
                              : "bg-transparent! text-sub border-sub/20 hover:border-main/50 hover:text-text",
                          )}
                        >
                          <i class={preset.cls}></i>
                          <span>{preset.label}</span>
                        </button>
                      )}
                    </For>
                  </div>

                  <label class="flex flex-col gap-1">
                    <span class="text-xs font-semibold text-sub">Tavsif</span>
                    <textarea
                      rows={2}
                      class="w-full rounded-xl bg-sub-alt border border-sub/25 px-3 py-2 text-sm text-text outline-none focus:border-main resize-y"
                      value={card.description}
                      onInput={(e) =>
                        props.onUpdate(
                          idx(),
                          "description",
                          e.currentTarget.value,
                        )
                      }
                      placeholder="Kartochka haqida qisqacha izoh..."
                    ></textarea>
                  </label>
                </div>
              )}
            </For>
          </Show>
        </div>
      </div>
    </div>
  );
}

export function AdminContentPage(): JSXElement {
  const [activeTab, setActiveTab] = createSignal<TabKey>("hero-footer");

  const [heroTitle, setHeroTitle] = createSignal("Tez yozishni");
  const [heroSubtitle, setHeroSubtitle] = createSignal("yangi darajaga chiqaring");
  const [heroDesc, setHeroDesc] = createSignal("");
  const [features, setFeatures] = createSignal<ContentCard[]>([]);
  const [aboutCards, setAboutCards] = createSignal<ContentCard[]>([]);
  const [footerBrand, setFooterBrand] = createSignal("TypeX");
  const [footerTagline, setFooterTagline] = createSignal("");
  const [footerTelegram, setFooterTelegram] = createSignal(
    "https://t.me/typex_uz",
  );

  const [privacyTitle, setPrivacyTitle] = createSignal("Maxfiylik siyosati");
  const [privacyContent, setPrivacyContent] = createSignal("");
  const [termsTitle, setTermsTitle] = createSignal("Foydalanish shartlari");
  const [termsContent, setTermsContent] = createSignal("");
  const [securityTitle, setSecurityTitle] = createSignal("Xavfsizlik siyosati");
  const [securityContent, setSecurityContent] = createSignal("");

  const [savingSite, setSavingSite] = createSignal(false);
  const [savingLegal, setSavingLegal] = createSignal(false);
  const [siteHydrated, setSiteHydrated] = createSignal(false);
  const [legalHydrated, setLegalHydrated] = createSignal(false);

  const contentQuery = createQuery(() => ({
    queryKey: ["admin", "content"],
    queryFn: async () => {
      const res = await Ape.admin.getSiteContent();
      if (res.status !== 200) throw new Error("Sayt kontenti yuklanmadi");
      return res.body.data;
    },
  }));

  const legalQuery = createQuery(() => ({
    queryKey: ["admin", "legal"],
    queryFn: async () => {
      const res = await Ape.admin.getLegalContent();
      if (res.status !== 200) throw new Error("Yuridik kontent yuklanmadi");
      return res.body.data;
    },
  }));

  createEffect(() => {
    const d = contentQuery.data;
    if (d !== undefined && !siteHydrated()) {
      setHeroTitle(d.hero.title);
      setHeroSubtitle(d.hero.subtitle);
      setHeroDesc(d.hero.description);
      setFeatures(d.features.map((item) => ({ ...item })));
      setAboutCards(d.aboutCards.map((item) => ({ ...item })));
      setFooterBrand(d.footer.brandName);
      setFooterTagline(d.footer.tagline);
      setFooterTelegram(d.footer.telegram);
      setSiteHydrated(true);
    }
  });

  createEffect(() => {
    const d = legalQuery.data;
    if (d !== undefined && !legalHydrated()) {
      setPrivacyTitle(d.privacy.title);
      setPrivacyContent(d.privacy.content);
      setTermsTitle(d.terms.title);
      setTermsContent(d.terms.content);
      setSecurityTitle(d.security.title);
      setSecurityContent(d.security.content);
      setLegalHydrated(true);
    }
  });

  const handleSaveSiteContent = async (e?: Event): Promise<void> => {
    e?.preventDefault();
    setSavingSite(true);
    try {
      const res = await Ape.admin.updateSiteContent({
        body: {
          hero: {
            title: heroTitle(),
            subtitle: heroSubtitle(),
            description: heroDesc(),
          },
          features: features(),
          aboutCards: aboutCards(),
          footer: {
            brandName: footerBrand(),
            tagline: footerTagline(),
            telegram: footerTelegram(),
          },
        },
      });
      if (res.status === 200) {
        showSuccessNotification(
          "Sayt kontenti saqlandi! Bosh sahifa, Haqida va Footer darhol yangilandi.",
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["admin", "content"] }),
          queryClient.invalidateQueries({
            queryKey: ["public", "siteContent"],
          }),
        ]);
      } else {
        showErrorNotification("Saqlashda xatolik yuz berdi");
      }
    } catch {
      showErrorNotification("Server bilan bog'lanib bo'lmadi");
    } finally {
      setSavingSite(false);
    }
  };

  const handleSaveLegalContent = async (e?: Event): Promise<void> => {
    e?.preventDefault();
    setSavingLegal(true);
    try {
      const res = await Ape.admin.updateLegalContent({
        body: {
          privacy: { title: privacyTitle(), content: privacyContent() },
          terms: { title: termsTitle(), content: termsContent() },
          security: { title: securityTitle(), content: securityContent() },
        },
      });
      if (res.status === 200) {
        showSuccessNotification(
          "Yuridik sahifalar saqlandi va jonli saytga chiqarildi!",
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["admin", "legal"] }),
          queryClient.invalidateQueries({
            queryKey: ["public", "siteContent"],
          }),
        ]);
      } else {
        showErrorNotification("Yuridik matnlarni saqlashda xatolik");
      }
    } catch {
      showErrorNotification("Server bilan bog'lanib bo'lmadi");
    } finally {
      setSavingLegal(false);
    }
  };

  const updateCard = (
    setter: (fn: (prev: ContentCard[]) => ContentCard[]) => void,
    idx: number,
    field: keyof ContentCard,
    val: string,
  ): void => {
    setter((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: val } : item)),
    );
  };

  const addCard = (
    setter: (fn: (prev: ContentCard[]) => ContentCard[]) => void,
  ): void => {
    setter((prev) => [
      ...prev,
      { icon: "fas fa-bolt", title: "Yangi imkoniyat", description: "" },
    ]);
  };

  const removeCard = (
    setter: (fn: (prev: ContentCard[]) => ContentCard[]) => void,
    idx: number,
  ): void => {
    setter((prev) => prev.filter((_, i) => i !== idx));
  };

  const getLegalSection = (key: LegalKey): LegalSection => {
    if (key === "privacy") {
      return { title: privacyTitle(), content: privacyContent() };
    }
    if (key === "terms") {
      return { title: termsTitle(), content: termsContent() };
    }
    return { title: securityTitle(), content: securityContent() };
  };

  const setLegalField = (
    key: LegalKey,
    field: keyof LegalSection,
    val: string,
  ): void => {
    if (key === "privacy") {
      if (field === "title") setPrivacyTitle(val);
      else setPrivacyContent(val);
      return;
    }
    if (key === "terms") {
      if (field === "title") setTermsTitle(val);
      else setTermsContent(val);
      return;
    }
    if (field === "title") setSecurityTitle(val);
    else setSecurityContent(val);
  };

  return (
    <AdminLayout active="content" title="Kontent Boshqaruvi" wide>
      <div class="flex flex-col gap-6">
        {/* Intro + Primary Save Action Banner */}
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-sub/20 bg-sub-alt px-5 py-4">
          <div class="flex flex-col gap-1">
            <h2 class="text-base sm:text-lg font-extrabold text-text">
              Sayt matnlari va skrinshotli yo&apos;riqnoma
            </h2>
            <p class="text-xs sm:text-sm text-sub">
              Bosh sahifa matnlari, kartochkalar, footer va yuridik sahifalarni skrinshotli ko&apos;rsatma bilan real vaqtda tahrirlang.
            </p>
          </div>

          <Show
            when={activeTab() !== "legal"}
            fallback={
              <button
                type="button"
                disabled={savingLegal()}
                onClick={() => void handleSaveLegalContent()}
                class="inline-flex items-center justify-center gap-2 rounded-xl bg-main! text-bg! px-5 py-2.5 text-sm font-bold hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
              >
                <Fa
                  icon={savingLegal() ? "fa-spinner" : "fa-save"}
                  spin={savingLegal()}
                />
                {savingLegal() ? "Saqlanmoqda..." : "Yuridik matnlarni saqlash"}
              </button>
            }
          >
            <button
              type="button"
              disabled={savingSite()}
              onClick={() => void handleSaveSiteContent()}
              class="inline-flex items-center justify-center gap-2 rounded-xl bg-main! text-bg! px-5 py-2.5 text-sm font-bold hover:opacity-90 disabled:opacity-50 transition-opacity shrink-0"
            >
              <Fa
                icon={savingSite() ? "fa-spinner" : "fa-save"}
                spin={savingSite()}
              />
              {savingSite() ? "Saqlanmoqda..." : "Sayt kontentini saqlash"}
            </button>
          </Show>
        </div>

        {/* Top Mode Navigation Bar */}
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-sub/20 bg-sub-alt p-2">
          <div class="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("hero-footer")}
              class={cn(
                "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors",
                activeTab() === "hero-footer"
                  ? "bg-main! text-bg!"
                  : "bg-transparent! text-sub hover:text-text",
              )}
            >
              <Fa icon="fa-home" />
              <span>Bosh sahifa &amp; Footer</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("cards")}
              class={cn(
                "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors",
                activeTab() === "cards"
                  ? "bg-main! text-bg!"
                  : "bg-transparent! text-sub hover:text-text",
              )}
            >
              <Fa icon="fa-layer-group" />
              <span>
                Kartochkalar ({features().length + aboutCards().length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("legal")}
              class={cn(
                "inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-bold transition-colors",
                activeTab() === "legal"
                  ? "bg-main! text-bg!"
                  : "bg-transparent! text-sub hover:text-text",
              )}
            >
              <Fa icon="fa-balance-scale" />
              <span>Yuridik sahifalar (3)</span>
            </button>
          </div>

          <div class="px-3 py-1 text-xs text-sub flex items-center gap-2">
            <span class="h-2 w-2 rounded-full bg-main animate-pulse"></span>
            <span>Saqlangach barcha sahifalar jonli yangilanadi</span>
          </div>
        </div>

        {/* Loading state */}
        <Show when={contentQuery.isLoading || legalQuery.isLoading}>
          <div class="rounded-2xl border border-sub/20 bg-sub-alt p-8 text-center text-sm text-sub flex items-center justify-center gap-2">
            <Fa icon="fa-spinner" spin />
            <span>Kontent bazadan yuklanmoqda...</span>
          </div>
        </Show>

        {/* TAB 1: Hero & Footer */}
        <Show when={activeTab() === "hero-footer" && !contentQuery.isLoading}>
          <form
            onSubmit={(e) => void handleSaveSiteContent(e)}
            class="flex flex-col gap-6"
          >
            {/* Section 1: Hero */}
            <div class="rounded-2xl border border-sub/20 bg-sub-alt p-5 flex flex-col gap-5">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-sub/15 pb-3">
                <div>
                  <h3 class="text-base font-bold text-text flex items-center gap-2">
                    <Fa icon="fa-heading" class="text-main" />
                    Bosh sahifa (Hero) bo&apos;limi
                  </h3>
                  <p class="text-xs text-sub mt-0.5">
                    Saytga kirgan foydalanuvchi birinchi bo&apos;lib ko&apos;radigan katta sarlavha va tavsif
                  </p>
                </div>
                <span class="rounded-lg bg-bg px-2.5 py-1 text-xs font-mono text-main border border-main/25">
                  typex.uz/landing
                </span>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div class="lg:col-span-6">
                  <VisualGuideCard
                    image="/images/content-guide/hero.jpg"
                    alt="Hero joylashuvi"
                    badge="Bosh sahifa yuqori qismi"
                    title="Aynan shu yerdagi matn o'zgaradi"
                    subtitle="1-qator qora/oq, 2-qator olovrang aksentda"
                    href="/landing"
                  >
                    <div class="rounded-xl border border-sub/20 bg-sub-alt p-3 flex flex-col gap-1">
                      <span class="text-[10px] font-bold uppercase tracking-wider text-sub">
                        Jonli matn ko&apos;rinishi (Preview):
                      </span>
                      <div class="text-lg font-extrabold leading-tight text-text">
                        {heroTitle() || "Tez yozishni"}{" "}
                        <span class="text-main">
                          {heroSubtitle() || "yangi darajaga chiqaring"}
                        </span>
                      </div>
                      <p class="text-xs text-sub line-clamp-2 mt-1">
                        {heroDesc() || "Bosh sahifa tavsif matni shu yerda ko'rinadi."}
                      </p>
                    </div>
                  </VisualGuideCard>
                </div>

                <div class="lg:col-span-6 flex flex-col gap-4">
                  <label class="flex flex-col gap-1.5">
                    <span class="text-xs font-bold text-text">
                      1-qator sarlavha (asosiy matn)
                    </span>
                    <input
                      type="text"
                      class="w-full rounded-xl bg-bg border border-sub/25 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                      value={heroTitle()}
                      onInput={(e) => setHeroTitle(e.currentTarget.value)}
                      placeholder="Masalan: Tez yozishni"
                    />
                  </label>

                  <label class="flex flex-col gap-1.5">
                    <span class="text-xs font-bold text-text">
                      2-qator sarlavha (olovrang urg&apos;uli qism)
                    </span>
                    <input
                      type="text"
                      class="w-full rounded-xl bg-bg border border-sub/25 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                      value={heroSubtitle()}
                      onInput={(e) => setHeroSubtitle(e.currentTarget.value)}
                      placeholder="Masalan: yangi darajaga chiqaring"
                    />
                  </label>

                  <label class="flex flex-col gap-1.5">
                    <span class="text-xs font-bold text-text">
                      Asosiy tavsif matni
                    </span>
                    <textarea
                      rows={4}
                      class="w-full rounded-xl bg-bg border border-sub/25 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main resize-y"
                      value={heroDesc()}
                      onInput={(e) => setHeroDesc(e.currentTarget.value)}
                      placeholder="Platforma imkoniyatlari haqida qisqa va aniq matn..."
                    ></textarea>
                  </label>
                </div>
              </div>
            </div>

            {/* Section 2: Footer */}
            <div class="rounded-2xl border border-sub/20 bg-sub-alt p-5 flex flex-col gap-5">
              <div class="flex flex-wrap items-center justify-between gap-2 border-b border-sub/15 pb-3">
                <div>
                  <h3 class="text-base font-bold text-text flex items-center gap-2">
                    <Fa icon="fa-shoe-prints" class="text-main" />
                    Footer (pastki qism) va Telegram havolasi
                  </h3>
                  <p class="text-xs text-sub mt-0.5">
                    Saytning barcha sahifalari pastki qismida va &quot;Loyiha haqida&quot; tugmasida chiqadi
                  </p>
                </div>
                <span class="rounded-lg bg-bg px-2.5 py-1 text-xs font-mono text-main border border-main/25">
                  Barcha sahifalar
                </span>
              </div>

              <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div class="lg:col-span-6">
                  <VisualGuideCard
                    image="/images/content-guide/footer.jpg"
                    alt="Footer joylashuvi"
                    badge="Sahifa pastki qismi (Footer)"
                    title="Brend nomi, shior va Telegram havolasi"
                    subtitle="Saytdagi hamma sahifalarda avtomatik yangilanadi"
                    href="/"
                  />
                </div>

                <div class="lg:col-span-6 flex flex-col gap-4">
                  <label class="flex flex-col gap-1.5">
                    <span class="text-xs font-bold text-text">Brend nomi</span>
                    <input
                      type="text"
                      class="w-full rounded-xl bg-bg border border-sub/25 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                      value={footerBrand()}
                      onInput={(e) => setFooterBrand(e.currentTarget.value)}
                      placeholder="TypeX"
                    />
                  </label>

                  <label class="flex flex-col gap-1.5">
                    <span class="text-xs font-bold text-text">
                      Footer shiori / izohi
                    </span>
                    <textarea
                      rows={3}
                      class="w-full rounded-xl bg-bg border border-sub/25 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main resize-y"
                      value={footerTagline()}
                      onInput={(e) => setFooterTagline(e.currentTarget.value)}
                      placeholder="O'zbek tilidagi zamonaviy tez yozish platformasi..."
                    ></textarea>
                  </label>

                  <label class="flex flex-col gap-1.5">
                    <span class="text-xs font-bold text-text">
                      Telegram kanal / bog&apos;lanish URL
                    </span>
                    <input
                      type="url"
                      class="w-full rounded-xl bg-bg border border-sub/25 px-3.5 py-2.5 text-sm font-mono text-text outline-none focus:border-main"
                      value={footerTelegram()}
                      onInput={(e) => setFooterTelegram(e.currentTarget.value)}
                      placeholder="https://t.me/typex_uz"
                    />
                  </label>
                </div>
              </div>
            </div>
          </form>
        </Show>

        {/* TAB 2: Features & About Cards */}
        <Show when={activeTab() === "cards" && !contentQuery.isLoading}>
          <div class="flex flex-col gap-6">
            <CardListEditor
              title="Bosh sahifa — Platforma imkoniyatlari"
              description="Landing sahifadagi 'Platforma imkoniyatlari' blokida ko'rinadigan kartochkalar"
              guideImage="/images/content-guide/features.jpg"
              guideAlt="Platforma imkoniyatlari joylashuvi"
              guideBadge="Bosh sahifa kartochkalari"
              guideHref="/landing"
              cards={features()}
              onAdd={() => addCard(setFeatures)}
              onRemove={(idx) => removeCard(setFeatures, idx)}
              onUpdate={(idx, field, val) =>
                updateCard(setFeatures, idx, field, val)
              }
            />

            <CardListEditor
              title="Loyiha haqida (/about) kartochkalari"
              description="Loyiha haqida sahifasidagi asosiy imkoniyat va xususiyat kartochkalari"
              guideImage="/images/content-guide/about.jpg"
              guideAlt="Loyiha haqida kartochkalar joylashuvi"
              guideBadge="/about sahifasi"
              guideHref="/about"
              cards={aboutCards()}
              onAdd={() => addCard(setAboutCards)}
              onRemove={(idx) => removeCard(setAboutCards, idx)}
              onUpdate={(idx, field, val) =>
                updateCard(setAboutCards, idx, field, val)
              }
            />
          </div>
        </Show>

        {/* TAB 3: Legal Pages */}
        <Show when={activeTab() === "legal" && !legalQuery.isLoading}>
          <div class="grid grid-cols-1 gap-5">
            <For each={LEGAL_META}>
              {(meta) => {
                const section = (): LegalSection => getLegalSection(meta.key);
                return (
                  <div class="rounded-2xl border border-sub/20 bg-sub-alt p-5 flex flex-col gap-4">
                    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-sub/15 pb-3">
                      <div class="flex items-center gap-2.5">
                        <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-main/15 text-main border border-main/25">
                          <Fa icon="fa-file-contract" />
                        </span>
                        <div>
                          <h3 class="text-base font-bold text-text">
                            {meta.label}
                          </h3>
                          <span class="text-xs font-mono text-sub">
                            typex.uz{meta.badge}
                          </span>
                        </div>
                      </div>

                      <a
                        href={meta.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        class="inline-flex items-center gap-1.5 rounded-xl border border-sub/25 bg-bg px-3 py-1.5 text-xs font-semibold text-text hover:border-main hover:text-main transition-colors"
                      >
                        <span>Sahifani ko&apos;rish</span>
                        <Fa icon="fa-external-link-alt" />
                      </a>
                    </div>

                    <label class="flex flex-col gap-1.5">
                      <span class="text-xs font-bold text-text">
                        Rasmiy e&apos;lon / sahifa sarlavhasi
                      </span>
                      <input
                        type="text"
                        class="w-full rounded-xl bg-bg border border-sub/25 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                        value={section().title}
                        onInput={(e) =>
                          setLegalField(
                            meta.key,
                            "title",
                            e.currentTarget.value,
                          )
                        }
                        placeholder={meta.label}
                      />
                    </label>

                    <label class="flex flex-col gap-1.5">
                      <div class="flex items-center justify-between">
                        <span class="text-xs font-bold text-text">
                          Qo&apos;shimcha rasmiy qoida / eslatma matni
                        </span>
                        <span class="text-[11px] text-sub">
                          To&apos;ldirilsa sahifa tepasida rasmiy blok bo&apos;lib chiqadi
                        </span>
                      </div>
                      <textarea
                        rows={5}
                        class="w-full rounded-xl bg-bg border border-sub/25 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main resize-y"
                        value={section().content}
                        onInput={(e) =>
                          setLegalField(
                            meta.key,
                            "content",
                            e.currentTarget.value,
                          )
                        }
                        placeholder={`${meta.label} bo'yicha rasmiy matn...`}
                      ></textarea>
                    </label>
                  </div>
                );
              }}
            </For>
          </div>
        </Show>
      </div>
    </AdminLayout>
  );
}
