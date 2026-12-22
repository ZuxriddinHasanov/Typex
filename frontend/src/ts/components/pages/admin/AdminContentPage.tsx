// oxlint-disable react/no-unescaped-entities, solid/prefer-show, typescript/no-explicit-any, typescript/strict-boolean-expressions, curly, dot-notation, no-unnecessary-type-assertion, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-argument, eslint/prefer-template, eslint/no-unused-vars
import { createQuery } from "@tanstack/solid-query";
import { JSXElement, createSignal, For, createEffect, Show } from "solid-js";

import Ape from "../../../ape";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

function Input(props: {
  value: string;
  onInput: (v: string) => void;
  placeholder?: string;
  label?: string;
  class?: string;
}): JSXElement {
  return (
    <div>
      <Show when={props.label}>
        <label class="mb-1.5 block text-xs font-bold text-sub uppercase">
          {props.label}
        </label>
      </Show>
      <input
        aria-label={props.label || props.placeholder || "Input field"}
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        placeholder={props.placeholder}
        class={cn(
          "w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none transition-colors focus:border-main",
          props.class,
        )}
      />
    </div>
  );
}

function Textarea(props: {
  value: string;
  onInput: (v: string) => void;
  rows?: number;
  label?: string;
}): JSXElement {
  return (
    <div>
      <Show when={props.label}>
        <label class="mb-1.5 block text-xs font-bold text-sub uppercase">
          {props.label}
        </label>
      </Show>
      <textarea
        value={props.value}
        onInput={(e) => props.onInput(e.currentTarget.value)}
        rows={props.rows ?? 5}
        class="w-full resize-y rounded-xl border border-sub/15 bg-bg/70 p-3.5 text-sm text-text outline-none transition-colors focus:border-main"
      ></textarea>
    </div>
  );
}

export function AdminContentPage(): JSXElement {
  const [tab, setTab] = createSignal<"main" | "cards" | "legal">("main");
  const [heroTitle, setHeroTitle] = createSignal("");
  const [heroSubtitle, setHeroSubtitle] = createSignal("");
  const [heroDesc, setHeroDesc] = createSignal("");
  const [features, setFeatures] = createSignal<any[]>([]);
  const [aboutCards, setAboutCards] = createSignal<any[]>([]);
  const [footerBrand, setFooterBrand] = createSignal("");
  const [footerTagline, setFooterTagline] = createSignal("");
  const [footerTelegram, setFooterTelegram] = createSignal("");

  const [legalPrivacy, setLegalPrivacy] = createSignal("");
  const [legalTerms, setLegalTerms] = createSignal("");
  const [legalSecurity, setLegalSecurity] = createSignal("");

  const contentQuery = createQuery(() => ({
    queryKey: ["admin", "content"],
    queryFn: async () => {
      const res = await Ape.admin.getSiteContent();
      return res.status === 200 ? (res.body.data as any) : null;
    },
  }));

  const legalQuery = createQuery(() => ({
    queryKey: ["admin", "legal"],
    queryFn: async () => {
      const res = await Ape.admin.getLegalContent();
      return res.status === 200 ? (res.body.data as any) : null;
    },
  }));

  createEffect(() => {
    const c = contentQuery.data;
    if (c) {
      if (c.hero) {
        setHeroTitle(c.hero.title ?? "");
        setHeroSubtitle(c.hero.subtitle ?? "");
        setHeroDesc(c.hero.description ?? "");
      }
      if (c.features) setFeatures(c.features);
      if (c.aboutCards) setAboutCards(c.aboutCards);
      if (c.footer) {
        setFooterBrand(c.footer.brandName ?? "");
        setFooterTagline(c.footer.tagline ?? "");
        setFooterTelegram(c.footer.telegram ?? "");
      }
    }
  });

  createEffect(() => {
    const l = legalQuery.data;
    if (l) {
      if (l.privacy?.content) setLegalPrivacy(l.privacy.content);
      if (l.terms?.content) setLegalTerms(l.terms.content);
      if (l.security?.content) setLegalSecurity(l.security.content);
    }
  });

  const saveContent = async () => {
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
        } as any,
      });
      if (res.status === 200) {
        showSuccessNotification("Kontent saqlandi");
      } else {
        showErrorNotification("Xatolik: " + res.status);
      }
    } catch {
      showErrorNotification("Xatolik");
    }
  };

  const saveLegal = async () => {
    try {
      const res = await Ape.admin.updateLegalContent({
        body: {
          privacy: { title: "Maxfiylik siyosati", content: legalPrivacy() },
          terms: { title: "Foydalanish shartlari", content: legalTerms() },
          security: { title: "Xavfsizlik siyosati", content: legalSecurity() },
        },
      });
      if (res.status === 200) {
        showSuccessNotification("Yuridik kontent saqlandi");
      } else {
        showErrorNotification("Xatolik: " + res.status);
      }
    } catch {
      showErrorNotification("Xatolik");
    }
  };

  const addFeature = () =>
    setFeatures([
      ...features(),
      { icon: "fa-star", title: "", description: "" },
    ]);
  const updateFeature = (i: number, f: string, v: string) => {
    const copy = [...features()];
    copy[i] = { ...copy[i], [f]: v };
    setFeatures(copy);
  };
  const removeFeature = (i: number) =>
    setFeatures(features().filter((_, idx) => idx !== i));

  const addCard = () =>
    setAboutCards([
      ...aboutCards(),
      { icon: "fa-star", title: "", description: "" },
    ]);
  const updateCard = (i: number, f: string, v: string) => {
    const copy = [...aboutCards()];
    copy[i] = { ...copy[i], [f]: v };
    setAboutCards(copy);
  };
  const removeCard = (i: number) =>
    setAboutCards(aboutCards().filter((_, idx) => idx !== i));

  return (
    <AdminLayout active="content" title="Kontent boshqaruvi" wide>
      {/* Top Tabs */}
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div class="inline-flex rounded-xl border border-sub/15 bg-sub-alt/30 p-1">
          <For
            each={[
              { id: "main" as const, label: "Hero & Footer", icon: "fa-home" },
              { id: "cards" as const, label: "Kartochkalar", icon: "fa-th-large" },
              { id: "legal" as const, label: "Yuridik sahifalar", icon: "fa-shield-alt" },
            ]}
          >
            {(item) => (
              <button
                type="button"
                onClick={() => setTab(item.id)}
                class={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all",
                  tab() === item.id
                    ? "bg-main text-bg shadow-sm"
                    : "text-sub hover:text-text",
                )}
              >
                <Fa icon={item.icon as any} />
                <span>{item.label}</span>
              </button>
            )}
          </For>
        </div>

        <Show when={tab() !== "legal"} fallback={
          <button
            type="button"
            onClick={saveLegal}
            class="inline-flex items-center gap-2 rounded-xl bg-main px-5 py-2.5 text-xs font-black text-bg shadow-md shadow-main/20 hover:opacity-90"
          >
            <Fa icon="fa-save" />
            <span>Yuridik matnlarni saqlash</span>
          </button>
        }>
          <button
            type="button"
            onClick={saveContent}
            class="inline-flex items-center gap-2 rounded-xl bg-main px-5 py-2.5 text-xs font-black text-bg shadow-md shadow-main/20 hover:opacity-90"
          >
            <Fa icon="fa-save" />
            <span>Kontentni saqlash</span>
          </button>
        </Show>
      </div>

      <Show when={tab() === "main"}>
        <div class="grid gap-6 lg:grid-cols-2">
          <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
            <h2 class="mb-4 text-sm font-black text-text">Bosh sahifa (Hero)</h2>
            <div class="flex flex-col gap-4">
              <Input
                label="Asosiy sarlavha"
                value={heroTitle()}
                onInput={setHeroTitle}
                placeholder="TypeX.uz"
              />
              <Input
                label="Qo'shimcha sarlavha"
                value={heroSubtitle()}
                onInput={setHeroSubtitle}
                placeholder="Tez yozishni o'rganing"
              />
              <Textarea
                label="Tavsif"
                value={heroDesc()}
                onInput={setHeroDesc}
                rows={3}
              />
            </div>
          </div>

          <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
            <h2 class="mb-4 text-sm font-black text-text">Pastki qism (Footer)</h2>
            <div class="flex flex-col gap-4">
              <Input
                label="Brend nomi"
                value={footerBrand()}
                onInput={setFooterBrand}
                placeholder="TypeX"
              />
              <Input
                label="Shior"
                value={footerTagline()}
                onInput={setFooterTagline}
                placeholder="Shior matni"
              />
              <Input
                label="Telegram havola"
                value={footerTelegram()}
                onInput={setFooterTelegram}
                placeholder="https://t.me/..."
              />
            </div>
          </div>
        </div>
      </Show>

      <Show when={tab() === "cards"}>
        <div class="grid gap-6 lg:grid-cols-2">
          <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
            <div class="mb-4 flex items-center justify-between">
              <h2 class="text-sm font-black text-text">
                Imkoniyatlar ({features().length})
              </h2>
              <button
                type="button"
                onClick={addFeature}
                class="rounded-xl bg-main/15 px-3 py-1.5 text-xs font-bold text-main hover:bg-main hover:text-bg"
              >
                <Fa icon="fa-plus" class="mr-1" /> Qo&apos;shish
              </button>
            </div>
            <div class="flex flex-col gap-3">
              <For each={features()}>
                {(f, i) => (
                  <div class="flex items-start gap-3 rounded-xl border border-sub/10 bg-bg/60 p-3.5">
                    <div class="flex flex-1 flex-col gap-2.5">
                      <Input
                        value={f.icon}
                        onInput={(v) => updateFeature(i(), "icon", v)}
                        placeholder="Icon (fa-star)"
                      />
                      <Input
                        value={f.title}
                        onInput={(v) => updateFeature(i(), "title", v)}
                        placeholder="Sarlavha"
                      />
                      <Input
                        value={f.description}
                        onInput={(v) => updateFeature(i(), "description", v)}
                        placeholder="Ta'rif"
                      />
                    </div>
                    <button
                      aria-label="O'chirish"
                      type="button"
                      onClick={() => removeFeature(i())}
                      class="rounded-xl bg-error/15 p-2 text-error hover:bg-error hover:text-bg"
                    >
                      <Fa icon="fa-trash" />
                    </button>
                  </div>
                )}
              </For>
            </div>
          </div>

          <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
            <div class="mb-4 flex items-center justify-between">
              <h2 class="text-sm font-black text-text">
                Loyiha haqida kartochkalari ({aboutCards().length})
              </h2>
              <button
                type="button"
                onClick={addCard}
                class="rounded-xl bg-main/15 px-3 py-1.5 text-xs font-bold text-main hover:bg-main hover:text-bg"
              >
                <Fa icon="fa-plus" class="mr-1" /> Qo&apos;shish
              </button>
            </div>
            <div class="flex flex-col gap-3">
              <For each={aboutCards()}>
                {(c, i) => (
                  <div class="flex items-start gap-3 rounded-xl border border-sub/10 bg-bg/60 p-3.5">
                    <div class="flex flex-1 flex-col gap-2.5">
                      <Input
                        value={c.icon}
                        onInput={(v) => updateCard(i(), "icon", v)}
                        placeholder="Icon"
                      />
                      <Input
                        value={c.title}
                        onInput={(v) => updateCard(i(), "title", v)}
                        placeholder="Sarlavha"
                      />
                      <Input
                        value={c.description}
                        onInput={(v) => updateCard(i(), "description", v)}
                        placeholder="Ta'rif"
                      />
                    </div>
                    <button
                      aria-label="O'chirish"
                      type="button"
                      onClick={() => removeCard(i())}
                      class="rounded-xl bg-error/15 p-2 text-error hover:bg-error hover:text-bg"
                    >
                      <Fa icon="fa-trash" />
                    </button>
                  </div>
                )}
              </For>
            </div>
          </div>
        </div>
      </Show>

      <Show when={tab() === "legal"}>
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
          <div class="flex flex-col gap-5">
            <Textarea
              label="Maxfiylik siyosati"
              value={legalPrivacy()}
              onInput={setLegalPrivacy}
              rows={6}
            />
            <Textarea
              label="Foydalanish shartlari"
              value={legalTerms()}
              onInput={setLegalTerms}
              rows={6}
            />
            <Textarea
              label="Xavfsizlik siyosati"
              value={legalSecurity()}
              onInput={setLegalSecurity}
              rows={6}
            />
          </div>
        </div>
      </Show>
    </AdminLayout>
  );
}
