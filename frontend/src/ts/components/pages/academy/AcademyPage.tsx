// oxlint-disable react/no-unknown-property
import { For, JSXElement, Show, createEffect, createSignal, onCleanup } from "solid-js";

import {
  ACADEMY_LESSONS,
  type AcademyLanguage,
  type AcademyLesson,
  FINGER_INFO,
  type FingerId,
  KEYBOARD_ROWS,
  getTargetKeyHint,
} from "../../../constants/academy-lessons";
import { getActivePage } from "../../../states/core";
import { cn } from "../../../utils/cn";
import {
  playMechanicalClick,
  playSuccessChime,
  playTypingErrorSound,
} from "../../../utils/typing-sfx";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";

type LessonRecord = {
  bestWpm: number;
  bestAcc: number;
  stars: number;
  completedAt: number;
};

type ProgressMap = Record<string, LessonRecord>;
type StudioSize = "sm" | "md" | "lg";

const PROGRESS_STORAGE_KEY = "typex_academy_progress_v1";

function loadProgress(): ProgressMap {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as ProgressMap;
  } catch {
    return {};
  }
}

function saveProgress(next: ProgressMap): void {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

function calculateStars(
  wpm: number,
  acc: number,
  lesson: AcademyLesson,
): number {
  if (acc < 82) return 1;
  if (wpm >= lesson.targetWpm + 8 && acc >= 96) return 3;
  if (wpm >= lesson.targetWpm && acc >= lesson.targetAcc) return 2;
  return 1;
}

function AnatomicalHandsSvg(props: { activeFinger: FingerId | null }): JSXElement {
  const tipFill = (id: FingerId) =>
    props.activeFinger === id ? FINGER_INFO[id].stripColor : "transparent";
  const tipStroke = (id: FingerId) =>
    props.activeFinger === id ? FINGER_INFO[id].stripColor : "currentColor";

  return (
    <div class="flex items-center justify-center gap-6">
      {/* Left Hand */}
      <div class="flex flex-col items-center gap-1">
        <svg viewBox="0 0 120 88" class="h-14 w-24 text-sub/50">
          {/* Palm */}
          <rect x="28" y="42" width="58" height="36" rx="14" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="1.8"></rect>
          {/* L5 Pinky */}
          <rect x="26" y="18" width="11" height="32" rx="5.5" fill={tipFill("L5")} fill-opacity={props.activeFinger === "L5" ? "0.9" : "0.15"} stroke={tipStroke("L5")} stroke-width="2"></rect>
          {/* L4 Ring */}
          <rect x="40" y="9" width="11" height="39" rx="5.5" fill={tipFill("L4")} fill-opacity={props.activeFinger === "L4" ? "0.9" : "0.15"} stroke={tipStroke("L4")} stroke-width="2"></rect>
          {/* L3 Middle */}
          <rect x="54" y="4" width="11" height="43" rx="5.5" fill={tipFill("L3")} fill-opacity={props.activeFinger === "L3" ? "0.9" : "0.15"} stroke={tipStroke("L3")} stroke-width="2"></rect>
          {/* L2 Index */}
          <rect x="68" y="11" width="11" height="37" rx="5.5" fill={tipFill("L2")} fill-opacity={props.activeFinger === "L2" ? "0.9" : "0.15"} stroke={tipStroke("L2")} stroke-width="2"></rect>
          {/* Left Thumb */}
          <rect x="85" y="39" width="22" height="12" rx="6" transform="rotate(24 85 39)" fill={tipFill("THUMB")} fill-opacity={props.activeFinger === "THUMB" ? "0.9" : "0.15"} stroke={tipStroke("THUMB")} stroke-width="2"></rect>
        </svg>
        <span class="text-[10px] font-bold tracking-wider text-sub uppercase">
          Chap qo&apos;l
        </span>
      </div>

      {/* Right Hand */}
      <div class="flex flex-col items-center gap-1">
        <svg viewBox="0 0 120 88" class="h-14 w-24 text-sub/50">
          {/* Palm */}
          <rect x="34" y="42" width="58" height="36" rx="14" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="1.8"></rect>
          {/* Right Thumb */}
          <rect x="14" y="46" width="22" height="12" rx="6" transform="rotate(-24 14 46)" fill={tipFill("THUMB")} fill-opacity={props.activeFinger === "THUMB" ? "0.9" : "0.15"} stroke={tipStroke("THUMB")} stroke-width="2"></rect>
          {/* R2 Index */}
          <rect x="41" y="11" width="11" height="37" rx="5.5" fill={tipFill("R2")} fill-opacity={props.activeFinger === "R2" ? "0.9" : "0.15"} stroke={tipStroke("R2")} stroke-width="2"></rect>
          {/* R3 Middle */}
          <rect x="55" y="4" width="11" height="43" rx="5.5" fill={tipFill("R3")} fill-opacity={props.activeFinger === "R3" ? "0.9" : "0.15"} stroke={tipStroke("R3")} stroke-width="2"></rect>
          {/* R4 Ring */}
          <rect x="69" y="9" width="11" height="39" rx="5.5" fill={tipFill("R4")} fill-opacity={props.activeFinger === "R4" ? "0.9" : "0.15"} stroke={tipStroke("R4")} stroke-width="2"></rect>
          {/* R5 Pinky */}
          <rect x="83" y="18" width="11" height="32" rx="5.5" fill={tipFill("R5")} fill-opacity={props.activeFinger === "R5" ? "0.9" : "0.15"} stroke={tipStroke("R5")} stroke-width="2"></rect>
        </svg>
        <span class="text-[10px] font-bold tracking-wider text-sub uppercase">
          O&apos;ng qo&apos;l
        </span>
      </div>
    </div>
  );
}

export function AcademyPage(): JSXElement {
  const [lang, setLang] = createSignal<AcademyLanguage>("uzbek");
  const [progress, setProgress] = createSignal<ProgressMap>(loadProgress());
  const [activeLesson, setActiveLesson] = createSignal<AcademyLesson | null>(
    null,
  );
  const [typed, setTyped] = createSignal("");
  const [startedAt, setStartedAt] = createSignal<number | null>(null);
  const [nowTick, setNowTick] = createSignal(Date.now());
  const [totalKeys, setTotalKeys] = createSignal(0);
  const [errorKeys, setErrorKeys] = createSignal(0);
  const [completedStats, setCompletedStats] = createSignal<{
    wpm: number;
    acc: number;
    stars: number;
  } | null>(null);

  // Studio controls: sound, volume, size scaling, fullscreen, error feedback
  const [muted, setMuted] = createSignal(false);
  const [volume, setVolume] = createSignal(0.75);
  const [studioSize, setStudioSize] = createSignal<StudioSize>("md");
  const [isBrowserFullscreen, setIsBrowserFullscreen] = createSignal(false);
  const [shakeActive, setShakeActive] = createSignal(false);
  const [flashKey, setFlashKey] = createSignal<{
    code: string;
    ok: boolean;
  } | null>(null);
  const [inputFocused, setInputFocused] = createSignal(false);

  let hiddenInputRef: HTMLInputElement | undefined;
  let studioRootRef: HTMLDivElement | undefined;
  let shakeTimeout = 0;
  let flashTimeout = 0;

  createEffect(() => {
    if (startedAt() !== null && completedStats() === null) {
      const timerId = window.setInterval(() => {
        setNowTick(Date.now());
      }, 200);
      onCleanup(() => window.clearInterval(timerId));
    }
  });

  createEffect(() => {
    if (getActivePage() !== "academy") {
      setInputFocused(false);
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => undefined);
      }
    }
  });

  createEffect(() => {
    const onFsChange = () => {
      setIsBrowserFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    onCleanup(() => document.removeEventListener("fullscreenchange", onFsChange));
  });

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && studioRootRef) {
        await studioRootRef.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // fallback silently if browser blocks fullscreen
    }
  };

  const langLessons = () =>
    ACADEMY_LESSONS.filter((l) => l.language === lang());

  const langCompletedCount = () =>
    langLessons().filter((l) => Boolean(progress()[l.id])).length;

  const totalStarsEarned = () => {
    const p = progress();
    let total = 0;
    for (const l of langLessons()) {
      total += p[l.id]?.stars ?? 0;
    }
    return total;
  };

  const avgBestWpm = () => {
    const done = langLessons()
      .map((l) => progress()[l.id]?.bestWpm)
      .filter((v): v is number => typeof v === "number");
    if (done.length === 0) return 0;
    return Math.round(done.reduce((a, b) => a + b, 0) / done.length);
  };

  const resetLessonState = (lesson: AcademyLesson) => {
    setActiveLesson(lesson);
    setTyped("");
    setStartedAt(null);
    setNowTick(Date.now());
    setTotalKeys(0);
    setErrorKeys(0);
    setCompletedStats(null);
    setShakeActive(false);
    setFlashKey(null);
    if (hiddenInputRef) {
      hiddenInputRef.value = "";
      hiddenInputRef.focus();
    }
  };

  const startLesson = (lesson: AcademyLesson) => {
    setLang(lesson.language);
    resetLessonState(lesson);
    window.setTimeout(() => hiddenInputRef?.focus(), 50);
  };

  const closeLesson = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    setActiveLesson(null);
  };

  const liveWpm = () => {
    const start = startedAt();
    if (start === null) return 0;
    const elapsedMin = Math.max((nowTick() - start) / 60_000, 1 / 60);
    const lesson = activeLesson();
    if (!lesson) return 0;
    let correct = 0;
    const val = typed();
    for (let i = 0; i < val.length; i++) {
      if (val[i] === lesson.text[i]) correct++;
    }
    return Math.round(correct / 5 / elapsedMin);
  };

  const liveAcc = () => {
    const total = totalKeys();
    if (total === 0) return 100;
    return Math.max(
      0,
      Math.min(100, Math.round(((total - errorKeys()) / total) * 100)),
    );
  };

  const targetHint = () => {
    const lesson = activeLesson();
    if (!lesson) return null;
    const nextChar = lesson.text[typed().length];
    if (nextChar === undefined) return null;
    return {
      char: nextChar,
      ...getTargetKeyHint(nextChar, lesson.language),
    };
  };

  const triggerErrorFeedback = (pressedCode: string) => {
    window.clearTimeout(shakeTimeout);
    setShakeActive(false);
    window.requestAnimationFrame(() => setShakeActive(true));
    shakeTimeout = window.setTimeout(() => setShakeActive(false), 360);

    window.clearTimeout(flashTimeout);
    setFlashKey({ code: pressedCode, ok: false });
    flashTimeout = window.setTimeout(() => setFlashKey(null), 260);
  };

  const triggerOkFeedback = (pressedCode: string) => {
    window.clearTimeout(flashTimeout);
    setFlashKey({ code: pressedCode, ok: true });
    flashTimeout = window.setTimeout(() => setFlashKey(null), 160);
  };

  const handleTypingInput = (rawValue: string) => {
    const lesson = activeLesson();
    if (!lesson || completedStats() !== null) return;

    const clipped = rawValue.slice(0, lesson.text.length);
    const prev = typed();
    if (startedAt() === null && clipped.length > 0) {
      const now = Date.now();
      setStartedAt(now);
      setNowTick(now);
    }

    const effVol = muted() ? 0 : volume();

    if (clipped.length > prev.length) {
      const added = clipped.slice(prev.length);
      let hadError = false;
      let lastTypedChar = added[added.length - 1] ?? " ";
      for (let i = 0; i < added.length; i++) {
        const targetIndex = prev.length + i;
        const ok = added[i] === lesson.text[targetIndex];
        lastTypedChar = added[i] ?? " ";
        setTotalKeys((c) => c + 1);
        if (!ok) {
          setErrorKeys((c) => c + 1);
          hadError = true;
        }
      }
      const keyCode = getTargetKeyHint(lastTypedChar, lesson.language).code;
      if (hadError) {
        playTypingErrorSound(effVol);
        triggerErrorFeedback(keyCode);
      } else {
        playMechanicalClick(effVol);
        triggerOkFeedback(keyCode);
      }
    }

    setTyped(clipped);

    if (clipped.length >= lesson.text.length) {
      const finishTime = Date.now();
      setNowTick(finishTime);
      const start = startedAt() ?? finishTime;
      const elapsedMin = Math.max((finishTime - start) / 60_000, 1 / 60);
      let correct = 0;
      for (let i = 0; i < lesson.text.length; i++) {
        if (clipped[i] === lesson.text[i]) correct++;
      }
      const finalWpm = Math.round(correct / 5 / elapsedMin);
      const finalAcc = liveAcc();
      const stars = calculateStars(finalWpm, finalAcc, lesson);

      playSuccessChime(effVol);
      setCompletedStats({ wpm: finalWpm, acc: finalAcc, stars });

      const prevMap = progress();
      const old = prevMap[lesson.id];
      const updated: ProgressMap = {
        ...prevMap,
        [lesson.id]: {
          bestWpm: Math.max(old?.bestWpm ?? 0, finalWpm),
          bestAcc: Math.max(old?.bestAcc ?? 0, finalAcc),
          stars: Math.max(old?.stars ?? 0, stars),
          completedAt: Date.now(),
        },
      };
      setProgress(updated);
      saveProgress(updated);
    }
  };

  const nextLesson = () => {
    const cur = activeLesson();
    if (!cur) return;
    const list = ACADEMY_LESSONS.filter((l) => l.language === cur.language);
    const idx = list.findIndex((l) => l.id === cur.id);
    if (idx >= 0 && idx + 1 < list.length) {
      const next = list[idx + 1];
      if (next) startLesson(next);
    } else {
      closeLesson();
    }
  };

  const promptTextClass = () => {
    if (studioSize() === "sm") return "text-lg sm:text-xl leading-relaxed";
    if (studioSize() === "lg") return "text-2xl sm:text-4xl leading-relaxed";
    return "text-xl sm:text-3xl leading-relaxed";
  };

  const keyHeightClass = () => {
    if (studioSize() === "sm") return "h-9 sm:h-10 text-[11px]";
    if (studioSize() === "lg") return "h-12 sm:h-14 text-sm";
    return "h-10 sm:h-12 text-xs";
  };

  const maxStudioWidthClass = () => {
    if (studioSize() === "sm") return "max-w-4xl";
    if (studioSize() === "lg") return "max-w-7xl";
    return "max-w-5xl";
  };

  return (
    <Page id="academy">
      {/* Curriculum Hub when NO active lesson */}
      <Show when={!activeLesson()}>
        <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-16">
          {/* Hero Summary */}
          <div class="flex flex-col justify-between gap-6 rounded-3xl border border-sub/15 bg-gradient-to-br from-main/10 via-sub-alt/30 to-bg p-6 sm:p-8 lg:flex-row lg:items-center">
            <div class="max-w-2xl">
              <div class="mb-2 inline-flex items-center gap-2 rounded-full border border-main/25 bg-main/10 px-3 py-1 text-xs font-black text-main uppercase">
                <Fa icon="fa-graduation-cap" />
                <span>10 Barmoq Akademiyasi</span>
              </div>
              <h1 class="text-2xl font-black tracking-tight text-text sm:text-4xl">
                Ko&apos;r-ko&apos;rona 10 barmoqda yozish darslari
              </h1>
              <p class="mt-2 text-sm leading-relaxed text-sub">
                Darsni boshlaganingizda ekran to&apos;liq chalg&apos;itishsiz
                studiyaga o&apos;tadi: mexanik klaviatura ovozi, barmoq
                yo&apos;riqnomasi va xato qilganda jonli ogohlantirish bilan
                professional tezlikni egallang.
              </p>
            </div>

            <div class="grid grid-cols-3 gap-3 sm:min-w-[320px]">
              <div class="rounded-2xl border border-sub/15 bg-bg/75 p-4 text-center">
                <div class="text-2xl font-black text-main tabular-nums">
                  {langCompletedCount()}/{langLessons().length}
                </div>
                <div class="mt-1 text-[11px] font-semibold text-sub">
                  Darslar
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg/75 p-4 text-center">
                <div class="text-2xl font-black text-text tabular-nums">
                  {avgBestWpm() || "—"}
                </div>
                <div class="mt-1 text-[11px] font-semibold text-sub">
                  O&apos;rtacha WPM
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg/75 p-4 text-center">
                <div class="text-2xl font-black text-amber-500 tabular-nums">
                  {totalStarsEarned()} ★
                </div>
                <div class="mt-1 text-[11px] font-semibold text-sub">
                  Yulduzlar
                </div>
              </div>
            </div>
          </div>

          {/* Language Tabs */}
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div class="inline-flex rounded-2xl border border-sub/15 bg-sub-alt/30 p-1">
              <For
                each={[
                  { id: "uzbek" as const, label: "O'zbekcha (Lotin)" },
                  { id: "english" as const, label: "English" },
                  { id: "russian" as const, label: "Русский (ЙЦУКЕН)" },
                ]}
              >
                {(tab) => (
                  <button
                    type="button"
                    onClick={() => setLang(tab.id)}
                    class={cn(
                      "rounded-xl px-4 py-2 text-xs font-bold transition-all sm:text-sm",
                      lang() === tab.id
                        ? "bg-main text-bg shadow-sm"
                        : "text-sub hover:text-text",
                    )}
                  >
                    {tab.label}
                  </button>
                )}
              </For>
            </div>

            <a
              href="/certificates"
              router-link
              class="inline-flex items-center gap-2 rounded-xl border border-main/30 bg-main/10 px-4 py-2.5 text-xs font-black text-main transition-colors hover:bg-main hover:text-bg"
            >
              <Fa icon="fa-certificate" />
              <span>Rasmiy WPM Sertifikat Imtihoni →</span>
            </a>
          </div>

          {/* Curriculum Grid */}
          <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <For each={langLessons()}>
              {(lesson) => {
                const rec = () => progress()[lesson.id];
                return (
                  <div class="group flex flex-col justify-between gap-4 rounded-2xl border border-sub/15 bg-sub-alt/20 p-5 transition-all hover:-translate-y-0.5 hover:border-main/40 hover:shadow-lg">
                    <div>
                      <div class="mb-3 flex items-center justify-between">
                        <div class="flex items-center gap-1.5">
                          <span class="rounded-lg bg-main/15 px-2.5 py-1 text-[11px] font-black text-main">
                            {lesson.order}-dars
                          </span>
                          <span class="rounded-md bg-sub/10 px-2 py-0.5 text-[10px] font-bold text-sub">
                            {lesson.level}
                          </span>
                        </div>
                        <div class="flex items-center gap-0.5 text-xs">
                          <For each={[1, 2, 3]}>
                            {(s) => (
                              <Fa
                                icon="fa-star"
                                class={
                                  (rec()?.stars ?? 0) >= s
                                    ? "text-amber-400"
                                    : "text-sub/25"
                                }
                              />
                            )}
                          </For>
                        </div>
                      </div>

                      <h2 class="text-base font-black text-text">
                        {lesson.title}
                      </h2>
                      <p class="mt-1 text-xs leading-relaxed text-sub">
                        {lesson.subtitle}
                      </p>

                      <div class="mt-3 flex flex-wrap gap-1.5">
                        <For each={lesson.keys.slice(0, 6)}>
                          {(k) => (
                            <span class="rounded-md border border-sub/20 bg-bg px-2 py-0.5 font-mono text-[11px] font-bold text-text">
                              {k}
                            </span>
                          )}
                        </For>
                      </div>
                    </div>

                    <div class="border-t border-sub/10 pt-3">
                      <Show when={rec()}>
                        {(r) => (
                          <div class="mb-2.5 flex items-center justify-between text-[11px] font-bold tabular-nums">
                            <span class="text-main">
                              Rekord: {r().bestWpm} WPM
                            </span>
                            <span class="text-sub">{r().bestAcc}% aniqlik</span>
                          </div>
                        )}
                      </Show>
                      <button
                        type="button"
                        onClick={() => startLesson(lesson)}
                        class="w-full rounded-xl bg-main px-4 py-2.5 text-xs font-black text-bg shadow-sm transition-opacity hover:opacity-90"
                      >
                        {rec() ? "Qayta mashq qilish" : "Darsni boshlash →"}
                      </button>
                    </div>
                  </div>
                );
              }}
            </For>
          </div>
        </div>
      </Show>

      {/* 100% DISTRACTION-FREE FULLSCREEN TYPING STUDIO */}
      <Show when={activeLesson()}>
        {(lesson) => {
          const pct = () =>
            Math.round((typed().length / lesson().text.length) * 100);

          return (
            <div
              ref={(el) => {
                studioRootRef = el;
              }}
              class={cn(
                "fixed inset-0 z-[150] flex flex-col overflow-y-auto bg-bg text-text transition-colors duration-150",
                shakeActive() && "ring-8 ring-inset ring-error/40",
              )}
            >
              {/* Top Minimal Studio Control Bar */}
              <header class="sticky top-0 z-20 border-b border-sub/15 bg-bg/95 px-4 py-3 backdrop-blur-xl sm:px-6">
                <div
                  class={cn(
                    "mx-auto flex flex-wrap items-center justify-between gap-3",
                    maxStudioWidthClass(),
                  )}
                >
                  {/* Left: Exit + Lesson Title */}
                  <div class="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={closeLesson}
                      class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-sub-alt/40 px-3.5 py-2 text-xs font-bold text-text transition-colors hover:border-main hover:text-main"
                    >
                      <Fa icon="fa-arrow-left" />
                      <span>Darslar</span>
                    </button>
                    <div>
                      <div class="text-[11px] font-bold text-main">
                        {lesson().order}-dars · Maqsad: {lesson().targetWpm} WPM ·{" "}
                        {lesson().targetAcc}%
                      </div>
                      <div class="text-sm font-black text-text sm:text-base">
                        {lesson().title}
                      </div>
                    </div>
                  </div>

                  {/* Center: Live Gauges */}
                  <div class="flex items-center gap-2 tabular-nums">
                    <div class="rounded-xl border border-sub/15 bg-sub-alt/30 px-3 py-1.5 text-xs font-bold">
                      <span class="text-sub">WPM </span>
                      <span class="text-sm font-black text-main">
                        {liveWpm()}
                      </span>
                    </div>
                    <div
                      class={cn(
                        "rounded-xl border px-3 py-1.5 text-xs font-bold",
                        liveAcc() < 90
                          ? "border-error/40 bg-error/10 text-error"
                          : "border-sub/15 bg-sub-alt/30 text-text",
                      )}
                    >
                      <span class="text-sub">Aniqlik </span>
                      <span class="text-sm font-black">{liveAcc()}%</span>
                    </div>
                    <div class="rounded-xl border border-sub/15 bg-sub-alt/30 px-3 py-1.5 text-xs font-bold text-sub">
                      {pct()}%
                    </div>
                  </div>

                  {/* Right: Sound Volume + Size + Restart + Fullscreen */}
                  <div class="flex flex-wrap items-center gap-2">
                    {/* Audio Mute & Volume Slider */}
                    <div class="flex items-center gap-2 rounded-xl border border-sub/15 bg-sub-alt/30 px-2.5 py-1.5">
                      <button
                        aria-label={muted() ? "Ovozni yoqish" : "Ovozni o'chirish"}
                        title={muted() ? "Ovozni yoqish" : "Ovozni o'chirish"}
                        type="button"
                        onClick={() => setMuted(!muted())}
                        class={cn(
                          "grid h-7 w-7 place-items-center rounded-lg text-xs transition-colors",
                          muted()
                            ? "bg-error/15 text-error"
                            : "bg-main/15 text-main",
                        )}
                      >
                        <Fa
                          icon={
                            muted() || volume() <= 0.01
                              ? "fa-volume-mute"
                              : volume() < 0.5
                                ? "fa-volume-down"
                                : "fa-volume-up"
                          }
                        />
                      </button>
                      <input
                        aria-label="Ovoz balandligi"
                        type="range"
                        min="0"
                        max="100"
                        value={muted() ? 0 : Math.round(volume() * 100)}
                        onInput={(e) => {
                          const v = Number(e.currentTarget.value) / 100;
                          setVolume(v);
                          if (v > 0 && muted()) setMuted(false);
                        }}
                        class="h-1.5 w-16 cursor-pointer accent-main sm:w-20"
                      />
                    </div>

                    {/* Size Switcher (Kichik / O'rta / Katta) */}
                    <div class="flex items-center rounded-xl border border-sub/15 bg-sub-alt/30 p-0.5 text-[11px] font-bold">
                      <For
                        each={[
                          { id: "sm" as const, label: "Kichik" },
                          { id: "md" as const, label: "O'rta" },
                          { id: "lg" as const, label: "Katta" },
                        ]}
                      >
                        {(sz) => (
                          <button
                            type="button"
                            onClick={() => setStudioSize(sz.id)}
                            class={cn(
                              "rounded-lg px-2.5 py-1 transition-all",
                              studioSize() === sz.id
                                ? "bg-main text-bg shadow-xs"
                                : "text-sub hover:text-text",
                            )}
                          >
                            {sz.label}
                          </button>
                        )}
                      </For>
                    </div>

                    <button
                      aria-label="Qayta boshlash"
                      type="button"
                      onClick={() => resetLessonState(lesson())}
                      class="grid h-9 w-9 place-items-center rounded-xl border border-sub/15 bg-sub-alt/30 text-sub hover:border-main hover:text-text"
                    >
                      <Fa icon="fa-redo" />
                    </button>

                    <button
                      aria-label="To'liq ekran"
                      title="To'liq ekran"
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      class="hidden h-9 w-9 place-items-center rounded-xl border border-sub/15 bg-sub-alt/30 text-sub hover:border-main hover:text-text sm:grid"
                    >
                      <Fa
                        icon={isBrowserFullscreen() ? "fa-compress" : "fa-expand"}
                      />
                    </button>
                  </div>
                </div>
              </header>

              {/* Progress Line */}
              <div class="h-1.5 w-full bg-sub/15">
                <div
                  class="h-full bg-main transition-all duration-150"
                  style={{ width: `${pct()}%` }}
                ></div>
              </div>

              {/* Main Studio Workspace */}
              <div
                class={cn(
                  "mx-auto flex w-full flex-1 flex-col justify-center gap-5 px-4 py-6 sm:px-6",
                  maxStudioWidthClass(),
                )}
              >
                <Show
                  when={completedStats()}
                  fallback={
                    <>
                      {/* Typing Prompt Card with Red Error Shake */}
                      <div
                        onClick={() => hiddenInputRef?.focus()}
                        class={cn(
                          "relative cursor-text rounded-3xl border-2 bg-sub-alt/20 p-6 sm:p-8 shadow-sm transition-colors",
                          shakeActive()
                            ? "typex-error-shake border-error bg-error/10 shadow-lg shadow-error/20"
                            : inputFocused()
                              ? "border-main/60 shadow-md shadow-main/5"
                              : "border-sub/20",
                        )}
                      >
                        <input
                          ref={(el) => {
                            hiddenInputRef = el;
                          }}
                          aria-label="Yozish maydoni"
                          type="text"
                          value={typed()}
                          onInput={(e) =>
                            handleTypingInput(e.currentTarget.value)
                          }
                          onPaste={(e) => e.preventDefault()}
                          onFocus={() => setInputFocused(true)}
                          onBlur={() => setInputFocused(false)}
                          autocomplete="off"
                          autocapitalize="off"
                          spellcheck={false}
                          class="pointer-events-none absolute inset-0 h-full w-full opacity-0"
                        />

                        <Show when={!inputFocused()}>
                          <div class="mb-3 inline-flex items-center gap-2 rounded-full bg-main px-3.5 py-1 text-xs font-black text-bg shadow-sm">
                            <Fa icon="fa-keyboard" />
                            <span>
                              Yozishni boshlash uchun bosing va klaviaturada tering
                            </span>
                          </div>
                        </Show>

                        <div
                          class={cn(
                            "font-mono tracking-wide break-words select-none",
                            promptTextClass(),
                          )}
                        >
                          <For each={lesson().text.split("")}>
                            {(char, idx) => {
                              const state = () => {
                                const cur = typed();
                                if (idx() < cur.length) {
                                  return cur[idx()] === char
                                    ? "correct"
                                    : "wrong";
                                }
                                if (idx() === cur.length) return "current";
                                return "pending";
                              };
                              return (
                                <span
                                  class={cn(
                                    "rounded px-[1.5px] transition-colors",
                                    state() === "correct" && "text-text",
                                    state() === "wrong" &&
                                      "bg-error text-white font-bold",
                                    state() === "current" &&
                                      "bg-main/25 text-main underline decoration-main decoration-2 font-bold",
                                    state() === "pending" && "text-sub/45",
                                  )}
                                >
                                  <Show
                                    when={char === " " && state() === "wrong"}
                                    fallback={char}
                                  >
                                    ·
                                  </Show>
                                </span>
                              );
                            }}
                          </For>
                        </div>
                      </div>

                      {/* Tactile Pro Keyboard + SVG Hands Panel */}
                      <div class="flex flex-col gap-4 rounded-3xl border border-sub/15 bg-sub-alt/25 p-4 shadow-inner sm:p-6">
                        {/* Finger Guide Strip */}
                        <Show when={targetHint()}>
                          {(hint) => {
                            const info = () => FINGER_INFO[hint().finger];
                            return (
                              <div class="flex flex-wrap items-center justify-between gap-4 border-b border-sub/10 pb-3">
                                <div class="flex flex-wrap items-center gap-2.5">
                                  <span
                                    class={cn(
                                      "rounded-xl border px-3 py-1.5 text-xs font-black",
                                      info().badgeClass,
                                    )}
                                  >
                                    {info().label}
                                  </span>
                                  <Show when={hint().shift}>
                                    <span class="rounded-lg border border-main/40 bg-main/15 px-2.5 py-1 text-xs font-black text-main">
                                      + Shift
                                    </span>
                                  </Show>
                                  <span class="text-xs font-semibold text-sub">
                                    Tugma:{" "}
                                    <kbd class="rounded-lg border-b-2 border-sub/30 bg-bg px-2.5 py-0.5 font-mono text-sm font-black text-text">
                                      {hint().char === " "
                                        ? "PROBEL"
                                        : hint().char}
                                    </kbd>
                                  </span>
                                </div>

                                <AnatomicalHandsSvg activeFinger={hint().finger} />
                              </div>
                            );
                          }}
                        </Show>

                        {/* 5-Row Tactile Mechanical Keyboard */}
                        <div class="hidden w-full flex-col gap-1.5 sm:flex">
                          <For each={KEYBOARD_ROWS}>
                            {(row) => (
                              <div class="flex w-full gap-1.5">
                                <For each={row}>
                                  {(k) => {
                                    const hint = () => targetHint();
                                    const isTarget = () =>
                                      hint()?.code === k.code ||
                                      (hint()?.shift === true &&
                                        (k.code === "ShiftLeft" ||
                                          k.code === "ShiftRight"));
                                    const isFlashErr = () =>
                                      flashKey()?.code === k.code &&
                                      flashKey()?.ok === false;
                                    const isFlashOk = () =>
                                      flashKey()?.code === k.code &&
                                      flashKey()?.ok === true;
                                    const label = () =>
                                      lesson().language === "russian"
                                        ? k.russian
                                        : k.latin;
                                    const zoneColor = () =>
                                      FINGER_INFO[k.finger].stripColor;

                                    return (
                                      <div
                                        style={{
                                          flex: `${k.flex ?? 1} 1 0%`,
                                        }}
                                        class={cn(
                                          "relative flex flex-col items-center justify-center rounded-xl border border-b-4 font-bold transition-all duration-100 select-none",
                                          keyHeightClass(),
                                          isFlashErr()
                                            ? "translate-y-[2px] border-error bg-error text-white shadow-lg shadow-error/40"
                                            : isFlashOk()
                                              ? "translate-y-[2px] border-emerald-600 bg-emerald-500 text-white shadow-md shadow-emerald-500/30"
                                              : isTarget()
                                                ? "border-main bg-main text-bg shadow-md shadow-main/30"
                                                : k.isModifier
                                                  ? "border-sub/25 bg-sub-alt/70 text-sub"
                                                  : "border-sub/25 bg-bg text-text",
                                        )}
                                      >
                                        <span>{label()}</span>
                                        <Show when={k.homeBump}>
                                          <span
                                            class={cn(
                                              "mt-0.5 h-0.5 w-3 rounded-full",
                                              isTarget()
                                                ? "bg-bg/80"
                                                : "bg-main/80",
                                            )}
                                          ></span>
                                        </Show>
                                        <Show when={!k.isModifier && !isTarget() && !isFlashErr() && !isFlashOk()}>
                                          <span
                                            class="absolute bottom-1 h-[2.5px] w-4 rounded-full opacity-55"
                                            style={{
                                              "background-color": zoneColor(),
                                            }}
                                          ></span>
                                        </Show>
                                      </div>
                                    );
                                  }}
                                </For>
                              </div>
                            )}
                          </For>
                        </div>
                      </div>
                    </>
                  }
                >
                  {(res) => (
                    <div class="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 rounded-3xl border border-main/30 bg-gradient-to-b from-main/10 via-bg to-bg p-8 text-center shadow-xl">
                      <div class="flex items-center gap-2 text-3xl text-amber-400">
                        <For each={[1, 2, 3]}>
                          {(s) => (
                            <Fa
                              icon="fa-star"
                              class={
                                res().stars >= s
                                  ? "text-amber-400 drop-shadow"
                                  : "text-sub/25"
                              }
                            />
                          )}
                        </For>
                      </div>
                      <div>
                        <h3 class="text-2xl font-black text-text">
                          {res().stars === 3
                            ? "Mukammal natija!"
                            : res().stars === 2
                              ? "Ajoyib! Dars topshirildi"
                              : "Dars yakunlandi!"}
                        </h3>
                        <p class="mt-1 text-xs text-sub">
                          {lesson().order}-dars · {lesson().title}
                        </p>
                      </div>

                      <div class="grid w-full grid-cols-2 gap-4">
                        <div class="rounded-2xl border border-sub/15 bg-sub-alt/30 p-5">
                          <div class="text-xs font-bold text-sub uppercase">
                            Tezlik
                          </div>
                          <div class="mt-1 text-4xl font-black text-main tabular-nums">
                            {res().wpm}
                          </div>
                          <div class="mt-1 text-[11px] text-sub">
                            WPM (Maqsad: {lesson().targetWpm})
                          </div>
                        </div>
                        <div class="rounded-2xl border border-sub/15 bg-sub-alt/30 p-5">
                          <div class="text-xs font-bold text-sub uppercase">
                            Aniqlik
                          </div>
                          <div class="mt-1 text-4xl font-black text-text tabular-nums">
                            {res().acc}%
                          </div>
                          <div class="mt-1 text-[11px] text-sub">
                            Maqsad: {lesson().targetAcc}%
                          </div>
                        </div>
                      </div>

                      <div class="flex flex-wrap justify-center gap-3">
                        <button
                          type="button"
                          onClick={nextLesson}
                          class="rounded-xl bg-main px-6 py-3 text-sm font-black text-bg shadow-md shadow-main/25 transition-opacity hover:opacity-90"
                        >
                          Keyingi darsga o&apos;tish →
                        </button>
                        <button
                          type="button"
                          onClick={() => resetLessonState(lesson())}
                          class="rounded-xl border border-sub/20 bg-sub-alt/40 px-5 py-3 text-sm font-bold text-text hover:border-main/40"
                        >
                          Qayta mashq qilish
                        </button>
                        <button
                          type="button"
                          onClick={closeLesson}
                          class="rounded-xl border border-sub/20 px-5 py-3 text-sm font-bold text-sub hover:text-text"
                        >
                          Darslar ro&apos;yxati
                        </button>
                      </div>
                    </div>
                  )}
                </Show>
              </div>
            </div>
          );
        }}
      </Show>
    </Page>
  );
}
