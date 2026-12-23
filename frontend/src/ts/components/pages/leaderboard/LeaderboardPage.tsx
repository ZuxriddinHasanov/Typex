// oxlint-disable react/no-unescaped-entities, typescript/no-explicit-any, solid/prefer-show, typescript/strict-boolean-expressions, curly, dot-notation, no-unnecessary-type-assertion, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-argument, react/button-has-type
import type { Language } from "@typeuz/schemas/languages";

import { useQuery } from "@tanstack/solid-query";
import { For, JSXElement, Show, createSignal, createEffect } from "solid-js";

import {
  getLeaderboardQueryOptions,
  getRankQueryOptions,
} from "../../../queries/leaderboards";
import { getConfig } from "../../../config/store";
import { getActivePage, getUserId, isAuthenticated } from "../../../states/core";
import {
  getPage,
  getSelection,
  setPage,
  setSelection,
  updateGetParameters,
} from "../../../states/leaderboard-selection";
import { cn } from "../../../utils/cn";
import AsyncContent from "../../common/AsyncContent";
import { Page } from "../../common/Page";
import { DiscordAvatar } from "../../common/DiscordAvatar";
import { getLevelFromTotalXp } from "../../../utils/levels";
import { TypeXAdSlot } from "../../common/TypeXAdSlot";

const pageName = "leaderboards";

function getUserLevel(entry: unknown): number {
  if (!entry || typeof entry !== "object") return 1;
  const e = entry as Record<string, unknown>;
  if (typeof e["level"] === "number") return Math.max(1, e["level"]);
  if (typeof e["totalXp"] === "number") return Math.max(1, getLevelFromTotalXp(e["totalXp"]));
  if (typeof e["xp"] === "number") return Math.max(1, getLevelFromTotalXp(e["xp"]));
  if (typeof e["wpm"] === "number") return Math.max(1, Math.floor(e["wpm"] / 15) + 1);
  return 1;
}

function isRealImageUrl(url: unknown): url is string {
  return (
    typeof url === "string" &&
    (url.startsWith("http://") ||
      url.startsWith("https://") ||
      url.startsWith("data:image/") ||
      url.startsWith("/images/"))
  );
}

const AVATAR_GRADIENTS = [
  "from-orange-500 to-amber-500",
  "from-indigo-500 to-purple-600",
  "from-emerald-500 to-teal-600",
  "from-rose-500 to-pink-600",
  "from-sky-500 to-blue-600",
  "from-violet-500 to-fuchsia-600",
];

function getAvatarGradient(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return (
    AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length] ??
    "from-orange-500 to-amber-500"
  );
}

const durationOptions = ["all", "10", "15", "30", "60", "120"] as const;
const wordCountOptions = ["all", "10", "25", "50", "100"] as const;

const languages = [
  { id: "all", label: "Barchasi", flag: "🌐" },
  { id: "uzbek", label: "O'zbekcha", flag: "🇺🇿" },
  { id: "english", label: "English", flag: "🇬🇧" },
  { id: "russian", label: "Русский", flag: "🇷🇺" },
] as const;

type LbTab = "all" | "time" | "words" | "weekly";

const LbTABS: { id: LbTab; label: string; icon: string }[] = [
  { id: "all", label: "Umumiy Top", icon: "fa-trophy" },
  { id: "time", label: "Vaqt bo'yicha", icon: "fa-stopwatch" },
  { id: "words", label: "So'zlar bo'yicha", icon: "fa-font" },
  { id: "weekly", label: "Tajriba (XP)", icon: "fa-star" },
];

type PeriodTab = "daily" | "weekly" | "monthly" | "allTime";
const PERIODS: { id: PeriodTab; label: string }[] = [
  { id: "daily", label: "Kunlik" },
  { id: "weekly", label: "Haftalik" },
  { id: "monthly", label: "Oylik" },
  { id: "allTime", label: "Umumiy" },
];

function formatEntryBadge(entry: {
  mode?: string;
  mode2?: string;
  language?: string;
}): string | null {
  if (!entry.mode && !entry.mode2 && !entry.language) return null;
  const parts: string[] = [];
  if (entry.mode === "time" && entry.mode2) parts.push(`${entry.mode2}s`);
  else if (entry.mode === "words" && entry.mode2) parts.push(`${entry.mode2} so'z`);
  else if (entry.mode) parts.push(entry.mode);
  if (entry.language) {
    const map: Record<string, string> = {
      uzbek: "UZ",
      english: "EN",
      russian: "RU",
    };
    parts.push(map[entry.language] ?? entry.language.toUpperCase());
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

export function LeaderboardPage(): JSXElement {
  const initialSelection = getSelection();
  const initialTab: LbTab =
    initialSelection.type === "weekly" && initialSelection.mode === undefined
      ? "weekly"
      : initialSelection.mode === "words"
        ? "words"
        : initialSelection.mode === "time"
          ? "time"
          : "all";
  const initialPeriod: PeriodTab = initialSelection.type ?? "allTime";

  const [activeTab, setActiveTab] = createSignal<LbTab>(initialTab);
  const [activePeriod, setActivePeriod] = createSignal<PeriodTab>(initialPeriod);

  const isOpen = () => getActivePage() === pageName;

  const selection = () => getSelection();
  const page = () => getPage();

  const effectiveSelection = () => {
    const s = selection();
    if (activeTab() === "weekly") {
      return {
        type: "weekly" as const,
        friendsOnly: (s as { friendsOnly?: boolean }).friendsOnly ?? false,
        previous: (s as { previous?: boolean }).previous ?? false,
      };
    }

    const typeVal = activePeriod() as "allTime" | "daily" | "weekly" | "monthly";
    const langVal = (s as { language?: string }).language;
    const validLanguage =
      langVal !== undefined && languages.some((l) => l.id === langVal)
        ? (langVal as Language | "all")
        : "all";

    if (activeTab() === "all") {
      return {
        ...s,
        type: typeVal,
        mode: "all" as const,
        mode2: "all",
        language: validLanguage,
        numbers: undefined,
      };
    }

    if (activeTab() === "words") {
      const mode2Val = (s as { mode2?: string }).mode2;
      const validMode2 =
        mode2Val !== undefined &&
        wordCountOptions.includes(mode2Val as (typeof wordCountOptions)[number])
          ? mode2Val
          : "all";
      return {
        ...s,
        type: typeVal,
        mode: "words" as const,
        mode2: validMode2,
        language: validLanguage,
        numbers: undefined,
      };
    }
    const mode2Val = (s as { mode2?: string }).mode2;
    const validMode2 =
      mode2Val !== undefined &&
      durationOptions.includes(mode2Val as (typeof durationOptions)[number])
        ? mode2Val
        : "all";
    return {
      ...s,
      type: typeVal,
      mode: "time" as const,
      mode2: validMode2,
      language: validLanguage,
      numbers: undefined,
    };
  };

  const sel = () => effectiveSelection();

  const lbQuery = useQuery(() => ({
    ...getLeaderboardQueryOptions({
      ...effectiveSelection(),
      page: page(),
    }),
    enabled: isOpen(),
  }));

  const rankQuery = useQuery(() => ({
    ...getRankQueryOptions(effectiveSelection()),
    enabled: isOpen() && isAuthenticated(),
  }));

  const goToPage = (dir: -1 | 1) => {
    const next = page() + dir;
    if (next < 0) return;
    setPage(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  createEffect(() => {
    updateGetParameters(sel(), page());
  });

  return (
    <Page id={pageName}>
      <div class="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8">
        <div class="flex flex-col gap-6 relative z-10">
          <div class="flex flex-col gap-1">
            <h1 class="text-4xl sm:text-5xl font-black text-text tracking-tighter">Reytinglar</h1>
            <p class="text-sub font-medium">Typex ning eng tezkor va tajribali qahramonlari bilan tanishing.</p>
          </div>

          <div class="flex flex-col xl:flex-row xl:items-center gap-4">
            <div class="flex flex-wrap items-center gap-2 rounded-2xl border border-sub/15 bg-sub-alt/40 p-1.5 shadow-xs self-start">
              <For each={LbTABS}>
                {(tab) => (
                  <button aria-label="Button"
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                      setPage(0);
                      if (tab.id === "all") {
                        setSelection({
                          ...sel(),
                          mode: "all",
                          mode2: "all",
                        } as never);
                      } else if (tab.id === "time") {
                        setSelection({
                          ...sel(),
                          mode: "time",
                          mode2: "all",
                        } as never);
                      } else if (tab.id === "words") {
                        setSelection({
                          ...sel(),
                          mode: "words",
                          mode2: "all",
                        } as never);
                      }
                    }}
                    class={cn(
                      "flex flex-1 sm:flex-none justify-center items-center gap-2.5 rounded-xl px-5 py-2.5 text-sm font-bold transition-all duration-300",
                      activeTab() === tab.id
                        ? "bg-main text-bg shadow-md scale-[1.02]"
                        : "bg-transparent! text-sub hover:text-text! hover:bg-bg/70!",
                    )}
                  >
                    <i class={cn("fas", tab.icon)}></i>
                    {tab.label}
                  </button>
                )}
              </For>
            </div>

            {/* Period Tabs */}
            <Show when={activeTab() !== "weekly"}>
              <div class="flex flex-wrap items-center gap-2 rounded-2xl border border-sub/15 bg-sub-alt/40 p-1.5 shadow-xs self-start">
              <For each={PERIODS}>
                {(period) => (
                  <button aria-label="Button"
                    type="button"
                    onClick={() => {
                      setActivePeriod(period.id);
                      setPage(0);
                    }}
                    class={cn(
                      "flex flex-1 sm:flex-none justify-center items-center gap-2.5 rounded-xl px-4 py-2 text-sm font-bold transition-all duration-300",
                      activePeriod() === period.id
                        ? "bg-text text-bg shadow-md scale-[1.02]"
                        : "bg-transparent! text-sub hover:text-text! hover:bg-bg/70!",
                    )}
                  >
                    {period.label}
                  </button>
                )}
              </For>
              </div>
            </Show>

            <div class="flex flex-wrap items-center gap-2">
              <Show when={activeTab() === "time"}>
                <div class="flex flex-wrap items-center gap-1 sm:gap-2 rounded-2xl bg-sub-alt/10 p-1.5 shadow-sm">
                  <For each={durationOptions}>
                    {(d) => (
                      <button aria-label="Button"
                        type="button"
                        onClick={() => {
                          setSelection({
                            ...sel(),
                            mode: "time",
                            mode2: d,
                          } as never);
                          setPage(0);
                        }}
                        class={cn(
                          "rounded-xl px-3 sm:px-4 py-2 text-xs font-bold transition-all",
                          (sel() as Record<string, unknown>)["mode2"] === d
                            ? "bg-text text-bg shadow-sm scale-105"
                            : "bg-transparent! text-sub hover:text-text! hover:bg-bg/70!",
                        )}
                      >
                        {d === "all" ? "Barchasi" : `${d}s`}
                      </button>
                    )}
                  </For>
                </div>
              </Show>

              <Show when={activeTab() === "words"}>
                <div class="flex flex-wrap items-center gap-1 sm:gap-2 rounded-2xl bg-sub-alt/10 p-1.5 shadow-sm">
                  <For each={wordCountOptions}>
                    {(w) => (
                      <button aria-label="Button"
                        type="button"
                        onClick={() => {
                          setSelection({
                            ...sel(),
                            mode: "words",
                            mode2: w,
                          } as never);
                          setPage(0);
                        }}
                        class={cn(
                          "rounded-xl px-3 sm:px-4 py-2 text-xs font-bold transition-all",
                          (sel() as Record<string, unknown>)["mode2"] === w
                            ? "bg-text text-bg shadow-sm scale-105"
                            : "bg-transparent! text-sub hover:text-text! hover:bg-bg/70!",
                        )}
                      >
                        {w === "all" ? "Barchasi" : `${w} ta`}
                      </button>
                    )}
                  </For>
                </div>
              </Show>

              <Show when={activeTab() !== "weekly"}>
                <div class="flex flex-wrap items-center gap-1 sm:gap-2 rounded-2xl bg-sub-alt/10 p-1.5 shadow-sm">
                  <For each={languages}>
                    {(lang) => (
                      <button aria-label="Button"
                        type="button"
                        onClick={() => {
                          setSelection({
                            ...sel(),
                            language: lang.id,
                          } as never);
                          setPage(0);
                        }}
                        class={cn(
                          "rounded-xl px-3 sm:px-4 py-2 text-xs font-bold transition-all flex items-center gap-1.5",
                          ((sel() as Record<string, unknown>)["language"] ?? "all") === lang.id
                            ? "bg-text text-bg shadow-sm scale-105"
                            : "bg-transparent! text-sub hover:text-text! hover:bg-bg/70!",
                        )}
                      >
                        <span>{lang.flag}</span>
                        <span>{lang.label}</span>
                      </button>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </div>
        </div>

        <Show when={rankQuery.data}>
          {(data) => (
            <Show when={data() && "rank" in (data() as object)}>
              <div class="rounded-2xl bg-main/10 px-5 py-3 text-sm">
                <span class="text-sub">Sizning o&apos;rningiz: </span>
                <span class="font-bold text-text">
                  {(data() as unknown as { rank: number }).rank}-o&apos;rin (
                  {"wpm" in (data() as object)
                    ? `${(data() as unknown as { wpm: number }).wpm} WPM`
                    : "totalXp" in (data() as object)
                      ? `${(data() as unknown as { totalXp: number }).totalXp} XP`
                      : "—"}
                  )
                </span>
              </div>
            </Show>
          )}
        </Show>

        <TypeXAdSlot slotId="ad-leaderboard" class="my-2" />

        <AsyncContent queries={{ lbQuery }} errorMessage="Reyting yuklanmadi">
          {({ lbQueryData }) => {
            const entries = () => lbQueryData()?.entries ?? [];
            const podium = () => (page() === 0 ? entries().slice(0, 3) : []);
            const rest = () => (page() === 0 ? entries().slice(3) : entries());

            return (
              <>
                <Show when={entries().length === 0}>
                  <div class="flex flex-col items-center justify-center gap-4 rounded-3xl border-2 border-sub/30 bg-sub-alt/10 p-12 text-center">
                    <div class="flex h-16 w-16 items-center justify-center rounded-2xl bg-main/10 text-3xl text-main">
                      <i class="fas fa-ghost"></i>
                    </div>
                    <div class="flex flex-col gap-1">
                      <p class="text-lg font-bold text-text">Bu bo&apos;limda hali natijalar yo&apos;q</p>
                      <p class="max-w-md text-sm text-sub">
                        Birinchi bo&apos;lib natija qayd eting va yetakchiga aylaning!
                      </p>
                    </div>
                    <a
                      href="/test"
                      class="mt-2 flex items-center gap-2 rounded-xl bg-main px-6 py-2.5 text-sm font-bold text-bg transition-transform hover:scale-105"
                    >
                      <i class="fas fa-keyboard"></i>
                      Test topshirish
                    </a>
                  </div>
                </Show>

                <Show when={podium().length > 0}>
                  <div class="mt-2 mb-6 flex w-full flex-col gap-5">
                    {/* Podium Section Label */}
                    <div class="flex items-center justify-between px-1">
                      <div class="inline-flex items-center gap-2 text-xs font-black tracking-widest text-sub uppercase">
                        <i class="fas fa-crown text-main"></i>
                        <span>
                          {activeTab() === "weekly"
                            ? "Haftalik Top-3 Peshqadamlar"
                            : activeTab() === "all"
                              ? "Umumiy Reyting Top-3 Peshqadamlari"
                              : activeTab() === "words"
                                ? "So'zlar Bo'yicha Top-3"
                                : "Vaqt Bo'yicha Top-3"}
                        </span>
                      </div>
                      <span class="text-xs font-semibold text-sub">
                        Jonli natijalar
                      </span>
                    </div>

                    {/* Top 3 Sleek Metallic Trophy Cards (No outer box clutter) */}
                    <div class="grid w-full grid-cols-1 items-end gap-4 sm:gap-5 md:grid-cols-3">
                      <For each={[0, 1, 2]}>
                        {(pos) => {
                          const entry = () =>
                            podium()[pos] as
                              | {
                                  uid?: string;
                                  name?: string;
                                  avatar?: string | null;
                                  discordId?: string;
                                  discordAvatar?: string;
                                  wpm?: number;
                                  acc?: number;
                                  mode?: string;
                                  mode2?: string;
                                  language?: string;
                                  totalXp?: number;
                                  level?: number;
                                  xp?: number;
                                }
                              | undefined;
                          const badgeText = () => {
                            const item = entry();
                            return item ? formatEntryBadge(item) : null;
                          };
                          const isFirst = () => pos === 0;
                          const isSecond = () => pos === 1;
                          const orderClass = () =>
                            isFirst()
                              ? "order-1 md:order-2"
                              : isSecond()
                                ? "order-2 md:order-1"
                                : "order-3 md:order-3";
                          const tierLabel = () =>
                            isFirst()
                              ? "CHEMPION"
                              : isSecond()
                                ? "KUMUSH"
                                : "BRONZA";
                          const levelNum = () => {
                            const item = entry();
                            return item ? getUserLevel(item) : 1;
                          };
                          const accDisplay = () => {
                            const a = entry()?.acc;
                            return typeof a === "number" ? `${a.toFixed(1)}%` : null;
                          };
                          const scoreMain = () => {
                            const item = entry();
                            if (!item) return "0";
                            if ("totalXp" in item && typeof item.totalXp === "number") {
                              return `${Math.round(item.totalXp)}`;
                            }
                            return `${item.wpm ?? 0}`;
                          };
                          const scoreUnit = () =>
                            entry() && "totalXp" in (entry() as object) ? "XP" : "WPM";
                          const playerName = () => entry()?.name ?? "Foydalanuvchi";
                          const hasCustomPhoto = () =>
                            isRealImageUrl(entry()?.avatar) ||
                            Boolean(entry()?.discordId && entry()?.discordAvatar);
                          const isDark = () => getConfig.theme !== "typeuz_light";

                          return (
                            <Show when={entry()}>
                              <a
                                href={
                                  entry()?.name
                                    ? `/profile/${entry()?.name}`
                                    : entry()?.uid
                                      ? `/profile/${entry()?.uid}`
                                      : "#"
                                }
                                target="_blank"
                                rel="noopener noreferrer"
                                class={cn(
                                  "group relative flex flex-col justify-between overflow-hidden rounded-3xl transition-all duration-300 hover:-translate-y-1.5",
                                  orderClass(),
                                  isDark()
                                    ? isFirst()
                                      ? "md:min-h-[348px] bg-gradient-to-b from-[#211a16] via-[#151821] to-[#0e1117] border-2 border-[#ff5a1f] shadow-[0_20px_50px_-15px_rgba(255,90,31,0.45)] z-10"
                                      : isSecond()
                                        ? "md:min-h-[306px] bg-gradient-to-b from-[#1b1f29] to-[#0f1219] border border-slate-400/45 shadow-lg"
                                        : "md:min-h-[290px] bg-gradient-to-b from-[#201a16] to-[#101218] border border-amber-500/40 shadow-lg"
                                    : isFirst()
                                      ? "md:min-h-[348px] bg-gradient-to-b from-orange-50/90 via-white to-amber-50/50 border-2 border-[#ff5a1f] shadow-[0_18px_42px_-12px_rgba(255,90,31,0.22)] z-10"
                                      : isSecond()
                                        ? "md:min-h-[306px] bg-gradient-to-b from-slate-100/90 via-white to-slate-50 border border-slate-300 shadow-md"
                                        : "md:min-h-[290px] bg-gradient-to-b from-amber-50/85 via-white to-orange-50/40 border border-amber-400/50 shadow-md",
                                )}
                              >
                                {/* Radial Top Glow */}
                                <div
                                  class={cn(
                                    "pointer-events-none absolute -top-16 left-1/2 h-40 w-56 -translate-x-1/2 rounded-full blur-2xl",
                                    isDark() ? "opacity-60" : "opacity-40",
                                    isFirst()
                                      ? "bg-[#ff5a1f]/35"
                                      : isSecond()
                                        ? "bg-slate-400/20"
                                        : "bg-amber-500/25",
                                  )}
                                ></div>

                                {/* Top Metallic Bar */}
                                <div
                                  class={cn(
                                    "h-1.5 w-full",
                                    isFirst()
                                      ? "bg-gradient-to-r from-amber-400 via-[#ff5a1f] to-amber-400"
                                      : isSecond()
                                        ? "bg-gradient-to-r from-slate-400 via-slate-200 to-slate-400"
                                        : "bg-gradient-to-r from-amber-600 via-amber-400 to-amber-600",
                                  )}
                                ></div>

                                {/* Card Inner Content */}
                                <div class="relative flex flex-1 flex-col items-center px-5 pt-5 pb-4 text-center">
                                  {/* Top Row: Rank Badge + Level */}
                                  <div class="mb-4 flex w-full items-center justify-between gap-2">
                                    <span
                                      class={cn(
                                        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-black tracking-wider uppercase",
                                        isFirst()
                                          ? "bg-[#ff5a1f] text-white shadow-sm shadow-[#ff5a1f]/35"
                                          : isSecond()
                                            ? isDark()
                                              ? "bg-slate-300/15 text-slate-200 border border-slate-300/25"
                                              : "bg-slate-200/80 text-slate-700 border border-slate-300"
                                            : isDark()
                                              ? "bg-amber-500/15 text-amber-300 border border-amber-500/25"
                                              : "bg-amber-100 text-amber-800 border border-amber-300",
                                      )}
                                    >
                                      <i
                                        class={cn(
                                          "fas",
                                          isFirst()
                                            ? "fa-crown"
                                            : isSecond()
                                              ? "fa-medal"
                                              : "fa-award",
                                        )}
                                      ></i>
                                      <span>#{pos + 1} · {tierLabel()}</span>
                                    </span>

                                    <span
                                      class={cn(
                                        "rounded-lg px-2.5 py-0.5 font-mono text-[11px] font-extrabold",
                                        isDark()
                                          ? "bg-white/10 text-slate-200"
                                          : "bg-slate-900/5 text-slate-700 border border-slate-200",
                                      )}
                                    >
                                      Lv {levelNum()}
                                    </span>
                                  </div>

                                  {/* Avatar Circle */}
                                  <div
                                    class={cn(
                                      "relative mb-3 flex items-center justify-center overflow-hidden rounded-full ring-4 transition-transform duration-300 group-hover:scale-105",
                                      isFirst()
                                        ? "h-24 w-24 ring-[#ff5a1f] shadow-[0_0_25px_rgba(255,90,31,0.3)]"
                                        : isSecond()
                                          ? isDark()
                                            ? "h-20 w-20 ring-slate-300/70"
                                            : "h-20 w-20 ring-slate-300"
                                          : isDark()
                                            ? "h-20 w-20 ring-amber-400/70"
                                            : "h-20 w-20 ring-amber-400",
                                    )}
                                  >
                                    <Show
                                      when={hasCustomPhoto()}
                                      fallback={
                                        <div
                                          class={cn(
                                            "flex h-full w-full items-center justify-center bg-gradient-to-br font-black text-white uppercase select-none",
                                            isFirst()
                                              ? "from-[#ff5a1f] to-amber-500 text-3xl"
                                              : `${getAvatarGradient(playerName())} text-2xl`,
                                          )}
                                        >
                                          {playerName()[0] ?? "U"}
                                        </div>
                                      }
                                    >
                                      <DiscordAvatar
                                        discordId={entry()?.discordId}
                                        discordAvatar={entry()?.discordAvatar}
                                        avatar={entry()?.avatar}
                                        size={256}
                                        class="h-full w-full rounded-full object-cover"
                                      />
                                    </Show>
                                  </div>

                                  {/* Player Name */}
                                  <div
                                    class={cn(
                                      "max-w-full truncate font-black transition-colors group-hover:text-[#ff5a1f]",
                                      isDark() ? "text-white" : "text-slate-900",
                                      isFirst() ? "text-xl" : "text-lg",
                                    )}
                                  >
                                    {playerName()}
                                  </div>

                                  {/* Speed Stat */}
                                  <div class="mt-2.5 flex items-baseline justify-center gap-1.5 font-mono tabular-nums">
                                    <span
                                      class={cn(
                                        "font-black tracking-tight",
                                        isFirst()
                                          ? "text-4xl sm:text-[44px] text-[#ff5a1f]"
                                          : isSecond()
                                            ? isDark()
                                              ? "text-3xl sm:text-4xl text-slate-100"
                                              : "text-3xl sm:text-4xl text-slate-800"
                                            : isDark()
                                              ? "text-3xl sm:text-4xl text-amber-300"
                                              : "text-3xl sm:text-4xl text-amber-700",
                                      )}
                                    >
                                      {scoreMain()}
                                    </span>
                                    <span
                                      class={cn(
                                        "text-xs font-extrabold uppercase",
                                        isDark() ? "text-slate-400" : "text-slate-500",
                                      )}
                                    >
                                      {scoreUnit()}
                                    </span>
                                  </div>

                                  {/* Clean Metadata Chips */}
                                  <div class="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                                    <Show when={accDisplay()}>
                                      <span
                                        class={cn(
                                          "rounded-lg border px-2.5 py-0.5 font-mono text-[11px] font-bold",
                                          isDark()
                                            ? "bg-emerald-500/15 border-emerald-400/25 text-emerald-300"
                                            : "bg-emerald-50 border-emerald-200 text-emerald-700",
                                        )}
                                      >
                                        {accDisplay()}
                                      </span>
                                    </Show>
                                    <Show when={badgeText()}>
                                      <span
                                        class={cn(
                                          "rounded-lg px-2.5 py-0.5 font-mono text-[11px] font-bold",
                                          isDark()
                                            ? "bg-white/10 text-slate-300"
                                            : "bg-slate-100 text-slate-600 border border-slate-200",
                                        )}
                                      >
                                        {badgeText()}
                                      </span>
                                    </Show>
                                  </div>
                                </div>

                                {/* Sleek Championship Base Pedestal */}
                                <div
                                  class={cn(
                                    "flex items-center justify-between border-t px-5 py-2.5 text-[11px] font-black tracking-widest uppercase",
                                    isDark()
                                      ? isFirst()
                                        ? "border-[#ff5a1f]/30 bg-[#ff5a1f]/15 text-[#ff7b47]"
                                        : isSecond()
                                          ? "border-white/10 bg-white/[0.04] text-slate-300"
                                          : "border-white/10 bg-amber-500/[0.06] text-amber-300"
                                      : isFirst()
                                        ? "border-[#ff5a1f]/20 bg-orange-100/70 text-[#d9480f]"
                                        : isSecond()
                                          ? "border-slate-200 bg-slate-100/80 text-slate-700"
                                          : "border-amber-200 bg-amber-100/60 text-amber-800",
                                  )}
                                >
                                  <span>{pos + 1}-O&apos;RIN</span>
                                  <span class="font-mono opacity-80">
                                    {isFirst() ? "GRAND CHAMPION" : isSecond() ? "SILVER TIER" : "BRONZE TIER"}
                                  </span>
                                </div>
                              </a>
                            </Show>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </Show>

                {/* Unified Modern Ranking Table (#4+) */}
                <Show when={rest().length > 0}>
                  <div class="overflow-hidden rounded-2xl border border-sub/20 bg-bg shadow-xs">
                    <div class="hidden sm:grid grid-cols-12 items-center border-b border-sub/15 bg-sub-alt/50 px-5 py-3 text-[11px] font-black tracking-wider text-sub uppercase">
                      <div class="col-span-1">O&apos;rin</div>
                      <div class="col-span-5">Ishtirokchi</div>
                      <div class="col-span-2 text-center">Rejim / Til</div>
                      <div class="col-span-2 text-right">Aniqlik</div>
                      <div class="col-span-2 text-right">
                        {"totalXp" in (rest()[0] as object) ? "Tajriba" : "Tezlik"}
                      </div>
                    </div>

                    <div class="divide-y divide-sub/10">
                      <For each={rest()}>
                        {(entry, i) => {
                          const e = entry as {
                            name: string;
                            uid: string;
                            wpm?: number;
                            totalXp?: number;
                            acc?: number;
                            mode?: string;
                            mode2?: string;
                            language?: string;
                            avatar?: string | null;
                            discordId?: string;
                            discordAvatar?: string;
                          };
                          const rowBadge = formatEntryBadge(e);
                          const isMe = () => e.uid === getUserId();
                          const idx = () =>
                            "rank" in e
                              ? (e as unknown as { rank: number }).rank
                              : page() === 0
                                ? i() + 4
                                : page() * 50 + i() + 1;
                          const rowHasPhoto = () =>
                            isRealImageUrl(e.avatar) ||
                            Boolean(e.discordId && e.discordAvatar);

                          return (
                            <a
                              href={e.name ? `/profile/${e.name}` : e.uid ? `/profile/${e.uid}` : "#"}
                              target="_blank"
                              rel="noopener noreferrer"
                              class={cn(
                                "grid grid-cols-12 items-center gap-2 px-4 sm:px-5 py-3.5 transition-colors hover:bg-main/[0.04]",
                                isMe() ? "bg-main/10" : "",
                              )}
                            >
                              <div class="col-span-2 sm:col-span-1 font-mono text-sm sm:text-base font-black text-sub">
                                <span class={isMe() ? "text-main" : ""}>#{idx()}</span>
                              </div>

                              <div class="col-span-6 sm:col-span-5 flex items-center gap-3 min-w-0">
                                <div class="h-10 w-10 shrink-0 rounded-full overflow-hidden border border-sub/20">
                                  <Show
                                    when={rowHasPhoto()}
                                    fallback={
                                      <div
                                        class={cn(
                                          "flex h-full w-full items-center justify-center bg-gradient-to-br text-sm font-black text-white uppercase",
                                          getAvatarGradient(e.name ?? "U"),
                                        )}
                                      >
                                        {(e.name ?? "U")[0]}
                                      </div>
                                    }
                                  >
                                    <DiscordAvatar
                                      discordId={e.discordId}
                                      discordAvatar={e.discordAvatar}
                                      avatar={e.avatar}
                                      size={64}
                                      class="h-full w-full object-cover"
                                    />
                                  </Show>
                                </div>

                                <div class="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                                  <span class="truncate text-sm font-bold text-text">
                                    {e.name ?? "Foydalanuvchi"}
                                  </span>
                                  <div class="flex items-center gap-1.5">
                                    <span class="rounded-md bg-sub-alt px-2 py-0.5 font-mono text-[10px] font-bold text-sub">
                                      Lv {getUserLevel(e)}
                                    </span>
                                    <Show when={isMe()}>
                                      <span class="rounded-md bg-main px-2 py-0.5 text-[10px] font-black text-bg uppercase">
                                        Siz
                                      </span>
                                    </Show>
                                  </div>
                                </div>
                              </div>

                              <div class="hidden sm:flex col-span-2 justify-center">
                                <Show when={rowBadge} fallback={<span class="text-xs text-sub">—</span>}>
                                  <span class="rounded-lg bg-sub-alt border border-sub/15 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sub">
                                    {rowBadge}
                                  </span>
                                </Show>
                              </div>

                              <div class="hidden sm:block col-span-2 text-right font-mono text-sm font-bold text-text">
                                {typeof e.acc === "number" ? `${e.acc}%` : "—"}
                              </div>

                              <div class="col-span-4 sm:col-span-2 text-right font-mono tabular-nums">
                                <span class="text-base sm:text-lg font-black text-text">
                                  {"totalXp" in entry
                                    ? `${(entry as { totalXp: number }).totalXp}`
                                    : `${(entry as { wpm: number }).wpm}`}
                                </span>
                                <span class="ml-1 text-[11px] font-bold text-main">
                                  {"totalXp" in entry ? "XP" : "WPM"}
                                </span>
                              </div>
                            </a>
                          );
                        }}
                      </For>
                    </div>
                  </div>
                </Show>

                {/* Current user fixed card at bottom if not in current page list */}
                <Show
                  when={
                    isAuthenticated() &&
                    rankQuery.data &&
                    !entries().some((e: unknown) => (e as { uid?: string }).uid === getUserId())
                  }
                >
                  <div class="mt-6 flex items-center gap-4 rounded-2xl border-2 border-main/50 bg-main/10 px-6 py-4 shadow-xl backdrop-blur-md">
                    <div class="flex items-center gap-2">
                      <span class="rounded-lg bg-main px-2.5 py-1 text-xs font-black text-bg uppercase">
                        Siz
                      </span>
                      <span class="text-xl font-black text-main">
                        #{(rankQuery.data as unknown as { rank: number }).rank}
                      </span>
                    </div>
                    <div class="flex flex-1 items-center gap-3">
                      <span class="font-bold text-text">Sizning o'rningiz</span>
                      <span class="text-xs text-sub/70">
                        (Top {page() === 0 ? "50" : (page() + 1) * 50} dan tashqarida)
                      </span>
                    </div>
                    <span class="text-base font-black text-main">
                      {rankQuery.data && typeof rankQuery.data === "object"
                        ? "wpm" in (rankQuery.data as object)
                          ? `${(rankQuery.data as unknown as { wpm: number }).wpm} WPM`
                          : "totalXp" in (rankQuery.data as object)
                            ? `${(rankQuery.data as unknown as { totalXp: number }).totalXp} XP`
                            : "—"
                        : "—"}
                    </span>
                  </div>
                </Show>
              </>
            );
          }}
        </AsyncContent>

        <div class="flex items-center justify-center gap-4">
          <button aria-label="Button"
            onClick={() => goToPage(-1)}
            type="button"
            disabled={page() === 0 || lbQuery.isFetching}
            class="rounded-xl bg-sub-alt px-4 py-2 text-sm text-text transition-colors hover:bg-sub disabled:opacity-30"
          >
            Oldingi
          </button>
          <span class="text-sm text-sub">{page() + 1}-sahifa</span>
          <button aria-label="Button"
            type="button"
            onClick={() => goToPage(1)}
            disabled={
              (lbQuery.data?.entries?.length ?? 0) < 50 || lbQuery.isFetching
            }
            class="rounded-xl bg-sub-alt px-4 py-2 text-sm text-text transition-colors hover:bg-sub disabled:opacity-30"
          >
            Keyingi
          </button>
        </div>
      </div>
    </Page>
  );
}
