import type { ThemeName } from "@typeuz/schemas/configs";

import { For, JSXElement, Show, createSignal } from "solid-js";

import { setConfig } from "../../../config/setters";
import { getConfig } from "../../../config/store";
import { getActivePage, isAuthenticated } from "../../../states/core";
import { showModal } from "../../../states/modals";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";

const NAV_LINKS = [
  { page: "landing", href: "/landing", icon: "fa-home", label: "Bosh sahifa" },
  { page: "test", href: "/", icon: "fa-keyboard", label: "Test" },
  {
    page: "academy",
    href: "/academy",
    icon: "fa-graduation-cap",
    label: "Darslar",
  },
  { page: "code", href: "/code", icon: "fa-code", label: "Kod yozish" },
  { page: "games", href: "/games", icon: "fa-gamepad", label: "O'yinlar" },
  {
    page: "leaderboards",
    href: "/leaderboards",
    icon: "fa-crown",
    label: "Reyting",
  },
  {
    page: "about",
    href: "/about",
    icon: "fa-info-circle",
    label: "Loyiha haqida",
  },
] as const;

const navItemClass = (page: string) =>
  cn(
    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[12px] font-bold whitespace-nowrap transition-all duration-200 focus:outline-none xl:px-3.5 xl:py-2 xl:text-[13px]",
    getActivePage() === page
      ? "border-main bg-main text-bg! shadow-md shadow-main/25"
      : "border-sub/15 bg-sub-alt/45 text-sub hover:-translate-y-0.5 hover:border-main/40 hover:bg-bg hover:text-text! hover:shadow-sm",
  );

export function Nav(): JSXElement {
  const [mobileMenuOpen, setMobileMenuOpen] = createSignal(false);

  const toggleTheme = () => {
    const isDark = getConfig.theme === "typeuz";
    setConfig("theme", (isDark ? "typeuz_light" : "typeuz") as ThemeName);
  };

  const cycleLanguage = () => {
    const current = getConfig.language;
    const nextLang =
      current === "uzbek"
        ? "english"
        : current === "english"
          ? "russian"
          : "uzbek";
    setConfig("language", nextLang);
  };

  const langCode = () =>
    getConfig.language === "uzbek"
      ? "UZ"
      : getConfig.language === "russian"
        ? "RU"
        : "EN";

  return (
    <div class="relative flex items-center">
      {/* Desktop Navigation */}
      <nav class="hidden items-center gap-1 lg:flex xl:gap-2">
        <For each={NAV_LINKS}>
          {(item) => (
            <a
              href={item.href}
              class={navItemClass(item.page)}
              router-link
              data-nav-item={item.page}
            >
              <Fa icon={item.icon} />
              <span>{item.label}</span>
            </a>
          )}
        </For>

        <div class="mx-1.5 h-6 w-[1px] bg-sub/20"></div>

        <button
          type="button"
          onClick={toggleTheme}
          class="flex h-9 w-9 items-center justify-center rounded-full border border-sub/15 bg-sub-alt/50 text-sub transition-all hover:border-main/40 hover:bg-main/10 hover:text-main"
          aria-label="Mavzuni o'zgartirish"
        >
          <Fa icon={getConfig.theme === "typeuz" ? "fa-sun" : "fa-moon"} />
        </button>

        <button
          type="button"
          onClick={() => showModal("GlobalFeedback")}
          class="flex h-9 w-9 items-center justify-center rounded-full border border-sub/15 bg-sub-alt/50 text-sub transition-all hover:border-main/40 hover:bg-main/10 hover:text-main"
          aria-label="Fikr bildirish"
          title="Fikr bildirish / Shikoyat"
        >
          <Fa icon="fa-comment-alt" />
        </button>

        <button
          type="button"
          onClick={cycleLanguage}
          class="flex h-9 items-center justify-center rounded-full border border-sub/15 bg-sub-alt/50 px-3 text-xs font-extrabold text-text uppercase transition-all hover:border-main/40 hover:bg-main/10 hover:text-main"
          aria-label="Test tilini o'zgartirish"
        >
          {langCode()}
        </button>

        <Show
          when={isAuthenticated()}
          fallback={
            <a
              href="/login"
              class="ml-1 rounded-full bg-main px-5 py-2 text-sm font-black text-bg! shadow-md shadow-main/20 transition-all hover:-translate-y-0.5 hover:opacity-95"
              router-link
              data-nav-item="login"
            >
              Kirish
            </a>
          }
        >
          <a
            href="/account"
            class={cn(
              "ml-1 flex items-center gap-2 rounded-full px-5 py-2 text-sm font-black transition-all hover:-translate-y-0.5",
              getActivePage() === "account"
                ? "bg-main text-bg! shadow-md shadow-main/20"
                : "border border-sub/20 bg-sub-alt text-text! hover:border-main/50 hover:bg-main/10 hover:text-main!",
            )}
            router-link
          >
            <Fa icon="fa-user" />
            Profil
          </a>
        </Show>
      </nav>

      {/* Mobile & Tablet Compact Action Bar */}
      <div class="flex items-center gap-1.5 lg:hidden">
        <button
          type="button"
          onClick={toggleTheme}
          class="grid h-9 w-9 place-items-center rounded-xl border border-sub/20 bg-sub-alt/60 text-sm text-text"
          aria-label="Mavzuni o'zgartirish"
        >
          <Fa icon={getConfig.theme === "typeuz" ? "fa-sun" : "fa-moon"} />
        </button>

        <button
          type="button"
          onClick={cycleLanguage}
          class="grid h-9 place-items-center rounded-xl border border-sub/20 bg-sub-alt/60 px-2.5 text-xs font-extrabold text-text uppercase"
          aria-label="Test tilini o'zgartirish"
        >
          {langCode()}
        </button>

        <Show
          when={isAuthenticated()}
          fallback={
            <a
              href="/login"
              class="rounded-xl bg-main px-3.5 py-2 text-xs font-black text-bg"
              router-link
            >
              Kirish
            </a>
          }
        >
          <a
            href="/account"
            class="grid h-9 w-9 place-items-center rounded-xl bg-main text-xs font-black text-bg"
            router-link
            aria-label="Profil"
          >
            <Fa icon="fa-user" />
          </a>
        </Show>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen())}
          class="grid h-9 w-9 place-items-center rounded-xl border border-sub/25 bg-bg text-sm text-text"
          aria-label="Menyuni ochish"
        >
          <Fa icon={mobileMenuOpen() ? "fa-times" : "fa-bars"} />
        </button>
      </div>

      {/* Mobile Dropdown Drawer */}
      <Show when={mobileMenuOpen()}>
        <div class="fixed inset-x-3 top-[72px] z-[120] flex flex-col gap-1.5 rounded-2xl border border-sub/25 bg-bg p-3 shadow-2xl lg:hidden">
          <For each={NAV_LINKS}>
            {(item) => (
              <a
                href={item.href}
                router-link
                onClick={() => setMobileMenuOpen(false)}
                class={cn(
                  "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors",
                  getActivePage() === item.page
                    ? "bg-main text-bg"
                    : "bg-sub-alt/50 text-text hover:bg-main/15 hover:text-main",
                )}
              >
                <Fa icon={item.icon} />
                <span>{item.label}</span>
              </a>
            )}
          </For>
          <a
            href="/certificates"
            router-link
            onClick={() => setMobileMenuOpen(false)}
            class={cn(
              "flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition-colors",
              getActivePage() === "certificates"
                ? "bg-main text-bg"
                : "bg-sub-alt/50 text-text hover:bg-main/15 hover:text-main",
            )}
          >
            <Fa icon="fa-certificate" />
            <span>Sertifikatlar</span>
          </a>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              showModal("GlobalFeedback");
            }}
            class="flex items-center gap-3 rounded-xl bg-sub-alt/50 px-4 py-3 text-left text-sm font-bold text-text hover:bg-main/15 hover:text-main"
          >
            <Fa icon="fa-comment-alt" />
            <span>Fikr bildirish / Shikoyat</span>
          </button>
        </div>
      </Show>
    </div>
  );
}
