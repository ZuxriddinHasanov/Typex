// oxlint-disable react/no-unknown-property
import {
  For,
  JSXElement,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
} from "solid-js";

import {
  ACADEMY_LESSONS,
  type AcademyLanguage,
  type AcademyLesson,
  FINGER_INFO,
  type FingerId,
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
import { LaptopKeyboard } from "../../common/LaptopKeyboard";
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

function AnatomicalHandsCompact(props: {
  activeFinger: FingerId | null;
}): JSXElement {
  const tipFill = (id: FingerId) =>
    props.activeFinger === id ? FINGER_INFO[id].stripColor : "transparent";
  const tipStroke = (id: FingerId) =>
    props.activeFinger === id ? FINGER_INFO[id].stripColor : "currentColor";

  return (
    <div class="hidden items-center gap-3 sm:flex">
      <svg viewBox="0 0 120 88" class="h-10 w-16 text-slate-400">
        <rect
          x="28"
          y="42"
          width="58"
          height="36"
          rx="14"
          fill="currentColor"
          opacity="0.18"
          stroke="currentColor"
          stroke-width="2"
        ></rect>
        <rect
          x="26"
          y="18"
          width="11"
          height="32"
          rx="5.5"
          fill={tipFill("L5")}
          fill-opacity={props.activeFinger === "L5" ? "0.95" : "0.18"}
          stroke={tipStroke("L5")}
          stroke-width="2"
        ></rect>
        <rect
          x="40"
          y="9"
          width="11"
          height="39"
          rx="5.5"
          fill={tipFill("L4")}
          fill-opacity={props.activeFinger === "L4" ? "0.95" : "0.18"}
          stroke={tipStroke("L4")}
          stroke-width="2"
        ></rect>
        <rect
          x="54"
          y="4"
          width="11"
          height="43"
          rx="5.5"
          fill={tipFill("L3")}
          fill-opacity={props.activeFinger === "L3" ? "0.95" : "0.18"}
          stroke={tipStroke("L3")}
          stroke-width="2"
        ></rect>
        <rect
          x="68"
          y="11"
          width="11"
          height="37"
          rx="5.5"
          fill={tipFill("L2")}
          fill-opacity={props.activeFinger === "L2" ? "0.95" : "0.18"}
          stroke={tipStroke("L2")}
          stroke-width="2"
        ></rect>
        <rect
          x="85"
          y="39"
          width="22"
          height="12"
          rx="6"
          transform="rotate(24 85 39)"
          fill={tipFill("THUMB")}
          fill-opacity={props.activeFinger === "THUMB" ? "0.95" : "0.18"}
          stroke={tipStroke("THUMB")}
          stroke-width="2"
        ></rect>
      </svg>

      <svg viewBox="0 0 120 88" class="h-10 w-16 text-slate-400">
        <rect
          x="34"
          y="42"
          width="58"
          height="36"
          rx="14"
          fill="currentColor"
          opacity="0.18"
          stroke="currentColor"
          stroke-width="2"
        ></rect>
        <rect
          x="14"
          y="46"
          width="22"
          height="12"
          rx="6"
          transform="rotate(-24 14 46)"
          fill={tipFill("THUMB")}
          fill-opacity={props.activeFinger === "THUMB" ? "0.95" : "0.18"}
          stroke={tipStroke("THUMB")}
          stroke-width="2"
        ></rect>
        <rect
          x="41"
          y="11"
          width="11"
          height="37"
          rx="5.5"
          fill={tipFill("R2")}
          fill-opacity={props.activeFinger === "R2" ? "0.95" : "0.18"}
          stroke={tipStroke("R2")}
          stroke-width="2"
        ></rect>
        <rect
          x="55"
          y="4"
          width="11"
          height="43"
          rx="5.5"
          fill={tipFill("R3")}
          fill-opacity={props.activeFinger === "R3" ? "0.95" : "0.18"}
          stroke={tipStroke("R3")}
          stroke-width="2"
        ></rect>
        <rect
          x="69"
          y="9"
          width="11"
          height="39"
          rx="5.5"
          fill={tipFill("R4")}
          fill-opacity={props.activeFinger === "R4" ? "0.95" : "0.18"}
          stroke={tipStroke("R4")}
          stroke-width="2"
        ></rect>
        <rect
          x="83"
          y="18"
          width="11"
          height="32"
          rx="5.5"
          fill={tipFill("R5")}
          fill-opacity={props.activeFinger === "R5" ? "0.95" : "0.18"}
          stroke={tipStroke("R5")}
          stroke-width="2"
        ></rect>
      </svg>
    </div>
  );
}

export function AcademyPage(): JSXElement {
  const [lang, setLang] = createSignal<AcademyLanguage>("uzbek");
  const [progress, setProgress] = createSignal<ProgressMap>(loadProgress());
  const [selectedLessonId, setSelectedLessonId] = createSignal<string>("uz-1");
  const [activeLesson, setActiveLesson] = createSignal<AcademyLesson | null>(
    null,
  );
  const [autoAdvance, setAutoAdvance] = createSignal(true);
  const [autoCountdown, setAutoCountdown] = createSignal<number | null>(null);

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

  // Studio controls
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
  let advanceTimer = 0;

  const langLessons = createMemo(() =>
    ACADEMY_LESSONS.filter((l) => l.language === lang()),
  );

  // Pick first unfinished lesson when switching language
  createEffect(() => {
    const list = langLessons();
    const prog = progress();
    const curValid = list.some((l) => l.id === selectedLessonId());
    if (!curValid && list.length > 0) {
      const nextUnfinished = list.find((l) => !prog[l.id]) ?? list[0];
      if (nextUnfinished) setSelectedLessonId(nextUnfinished.id);
    }
  });

  const selectedLesson = createMemo<AcademyLesson>(
    () =>
      langLessons().find((l) => l.id === selectedLessonId()) ??
      langLessons()[0] ??
      (ACADEMY_LESSONS[0] as AcademyLesson),
  );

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
      window.clearInterval(advanceTimer);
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
      // ignore browser fullscreen rejections
    }
  };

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
    window.clearInterval(advanceTimer);
    setAutoCountdown(null);
    setSelectedLessonId(lesson.id);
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
    window.clearInterval(advanceTimer);
    setAutoCountdown(null);
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined);
    }
    setActiveLesson(null);
  };

  const nextLesson = () => {
    window.clearInterval(advanceTimer);
    setAutoCountdown(null);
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

      // Seamless automatic transition to the next lesson if enabled
      const list = ACADEMY_LESSONS.filter((l) => l.language === lesson.language);
      const idx = list.findIndex((l) => l.id === lesson.id);
      if (autoAdvance() && idx >= 0 && idx + 1 < list.length) {
        setAutoCountdown(3);
      }
    }
  };

  createEffect(() => {
    const count = autoCountdown();
    if (count === null) return;
    if (count <= 0) {
      nextLesson();
      return;
    }
    const tid = window.setTimeout(() => {
      setAutoCountdown((c) => (c === null ? null : c - 1));
    }, 1000);
    onCleanup(() => window.clearTimeout(tid));
  });

  const promptTextClass = () => {
    if (studioSize() === "sm") return "text-lg sm:text-xl leading-relaxed";
    if (studioSize() === "lg") return "text-2xl sm:text-4xl leading-relaxed";
    return "text-xl sm:text-3xl leading-relaxed";
  };

  const maxStudioWidthClass = () => {
    if (studioSize() === "sm") return "max-w-4xl";
    if (studioSize() === "lg") return "max-w-7xl";
    return "max-w-5xl";
  };

  return (
    <Page id="academy">
      {/* MODERN INTERACTIVE LEARNING STUDIO PATH (NO BOXY GRID CARDS) */}
      <Show when={!activeLesson()}>
        <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-16">
          {/* Top Multi-Color Header Strip */}
          <div class="relative overflow-hidden rounded-3xl border border-indigo-500/20 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 p-6 text-white shadow-2xl sm:p-8">
            <div class="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-cyan-500/20 blur-3xl"></div>
            <div class="pointer-events-none absolute -bottom-24 left-12 h-56 w-56 rounded-full bg-emerald-500/15 blur-3xl"></div>

            <div class="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div class="max-w-2xl">
                <div class="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-cyan-400/10 px-3.5 py-1 text-[11px] font-black tracking-wider text-cyan-300 uppercase">
                  <Fa icon="fa-graduation-cap" />
                  <span>TypeX · Interactive 10-Finger Path</span>
                </div>
                <h1 class="text-2xl font-black tracking-tight text-white sm:text-4xl">
                  10 barmoqda ko&apos;r-ko&apos;rona yozish akademiyasi
                </h1>
                <p class="mt-2 text-sm leading-relaxed text-slate-300">
                  Kartochkalarsiz uzluksiz yo&apos;l xaritasi: bosqichni tanlang,
                  noutbuk klaviaturasida barmoqlar joylashuvini ko&apos;ring va bir
                  dars tugashi bilan keyingisiga avtomatik o&apos;tib boring.
                </p>
              </div>

              <div class="grid grid-cols-3 gap-3 sm:min-w-[330px]">
                <div class="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-center backdrop-blur-md">
                  <div class="text-2xl font-black text-cyan-300 tabular-nums">
                    {langCompletedCount()}/{langLessons().length}
                  </div>
                  <div class="mt-0.5 text-[11px] font-semibold text-slate-400">
                    Bajarildi
                  </div>
                </div>
                <div class="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-center backdrop-blur-md">
                  <div class="text-2xl font-black text-emerald-300 tabular-nums">
                    {avgBestWpm() || "—"}
                  </div>
                  <div class="mt-0.5 text-[11px] font-semibold text-slate-400">
                    O&apos;rtacha WPM
                  </div>
                </div>
                <div class="rounded-2xl border border-white/10 bg-white/5 p-3.5 text-center backdrop-blur-md">
                  <div class="text-2xl font-black text-amber-300 tabular-nums">
                    {totalStarsEarned()} ★
                  </div>
                  <div class="mt-0.5 text-[11px] font-semibold text-slate-400">
                    Yulduzlar
                  </div>
                </div>
              </div>
            </div>

            {/* Navigation & Language Toolbar inside Header */}
            <div class="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
              <div class="inline-flex rounded-xl border border-white/10 bg-black/30 p-1">
                <For
                  each={[
                    { id: "uzbek" as const, label: "O'zbekcha (Lotin)" },
                    { id: "english" as const, label: "English" },
                    { id: "russian" as const, label: "Русский (ЙЦУКЕН)" },
                  ]}
                >
                  {(t) => (
                    <button
                      type="button"
                      onClick={() => setLang(t.id)}
                      class={cn(
                        "rounded-lg px-3.5 py-1.5 text-xs font-bold transition-all sm:text-sm",
                        lang() === t.id
                          ? "bg-gradient-to-r from-cyan-500 to-indigo-500 text-white shadow-md"
                          : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                      )}
                    >
                      {t.label}
                    </button>
                  )}
                </For>
              </div>

              <div class="flex flex-wrap items-center gap-2.5">
                <a
                  href="/games"
                  router-link
                  class="inline-flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-2 text-xs font-black text-emerald-300 transition-colors hover:bg-emerald-500 hover:text-slate-950"
                >
                  <Fa icon="fa-gamepad" />
                  <span>3D O&apos;yinlar →</span>
                </a>
                <a
                  href="/certificates"
                  router-link
                  class="inline-flex items-center gap-2 rounded-xl border border-indigo-400/35 bg-indigo-500/20 px-3.5 py-2 text-xs font-black text-indigo-200 transition-colors hover:bg-indigo-500 hover:text-white"
                >
                  <Fa icon="fa-certificate" />
                  <span>Rasmiy WPM Sertifikat →</span>
                </a>
              </div>
            </div>
          </div>

          {/* CONTINUOUS SKILL PROGRESSION STEPPER (Replaces Old Boxy Cards) */}
          <div class="rounded-3xl border border-sub/15 bg-bg/85 p-5 shadow-lg backdrop-blur-md sm:p-6">
            <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2 text-xs font-black tracking-wider text-sub uppercase">
                <span class="h-2 w-2 rounded-full bg-indigo-500"></span>
                <span>Uzluksiz o&apos;quv yo&apos;li ({langLessons().length} bosqich)</span>
              </div>
              <span class="text-xs font-semibold text-sub">
                Har bir bosqich avtomatik keyingi darsga ulanadi
              </span>
            </div>

            <div class="flex items-center gap-2 overflow-x-auto pb-2">
              <For each={langLessons()}>
                {(lesson, idx) => {
                  const rec = () => progress()[lesson.id];
                  const isSelected = () => selectedLesson().id === lesson.id;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => setSelectedLessonId(lesson.id)}
                        class={cn(
                          "group flex shrink-0 items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-all",
                          isSelected()
                            ? "border-cyan-500 bg-gradient-to-r from-indigo-600 to-cyan-600 text-white shadow-lg shadow-cyan-500/25"
                            : rec()
                              ? "border-emerald-500/35 bg-emerald-500/10 text-text hover:border-emerald-500"
                              : "border-sub/20 bg-sub-alt/30 text-sub hover:border-indigo-500/40 hover:text-text",
                        )}
                      >
                        <div
                          class={cn(
                            "grid h-7 w-7 place-items-center rounded-xl text-xs font-black tabular-nums",
                            isSelected()
                              ? "bg-white/20 text-white"
                              : rec()
                                ? "bg-emerald-500 text-white"
                                : "bg-sub/15 text-text",
                          )}
                        >
                          <Show when={rec()} fallback={lesson.order}>
                            <Fa icon="fa-check" />
                          </Show>
                        </div>
                        <div>
                          <div class="text-xs font-black whitespace-nowrap">
                            {lesson.order}-dars
                          </div>
                          <div
                            class={cn(
                              "max-w-[115px] truncate text-[10px]",
                              isSelected() ? "text-cyan-100" : "text-sub",
                            )}
                          >
                            {lesson.keys.slice(0, 3).join(" ")}
                          </div>
                        </div>
                      </button>
                      <Show when={idx() < langLessons().length - 1}>
                        <div
                          class={cn(
                            "h-0.5 w-4 shrink-0 rounded-full",
                            rec() ? "bg-emerald-500/60" : "bg-sub/20",
                          )}
                        ></div>
                      </Show>
                    </>
                  );
                }}
              </For>
            </div>
          </div>

          {/* ACTIVE STAGE LAUNCHPAD + DEFAULT LAPTOP KEYBOARD */}
          <Show when={selectedLesson()}>
            {(lesson) => {
              const rec = () => progress()[lesson().id];
              return (
                <div class="flex flex-col gap-5 rounded-3xl border border-sub/15 bg-bg/90 p-5 shadow-xl sm:p-7">
                  <div class="flex flex-col justify-between gap-5 border-b border-sub/10 pb-5 lg:flex-row lg:items-center">
                    <div class="flex flex-col gap-2">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="rounded-lg bg-indigo-500/15 px-3 py-1 text-xs font-black text-indigo-500">
                          {lesson().order}-DARS · {lesson().level}
                        </span>
                        <span class="rounded-lg bg-cyan-500/15 px-3 py-1 text-xs font-bold text-cyan-600 dark:text-cyan-300">
                          Maqsad: {lesson().targetWpm}+ WPM · {lesson().targetAcc}%
                        </span>
                        <Show when={rec()}>
                          {(r) => (
                            <span class="rounded-lg bg-emerald-500/15 px-3 py-1 text-xs font-black text-emerald-600 dark:text-emerald-300">
                              Rekord: {r().bestWpm} WPM ({r().stars}★)
                            </span>
                          )}
                        </Show>
                      </div>

                      <h2 class="text-xl font-black text-text sm:text-2xl">
                        {lesson().title}
                      </h2>
                      <p class="text-sm text-sub">{lesson().subtitle}</p>
                    </div>

                    <div class="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => startLesson(lesson())}
                        class="inline-flex items-center gap-3 rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-500 px-7 py-4 text-sm font-black text-white shadow-xl shadow-indigo-600/25 transition-all hover:scale-[1.02] hover:opacity-95"
                      >
                        <Fa icon="fa-play" />
                        <span>
                          {rec() ? "Mashqni Boshlash" : "Darsni boshlash →"}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Lesson Sample Text Preview Ribbon */}
                  <div class="rounded-2xl border border-sub/15 bg-sub-alt/30 px-5 py-4 font-mono text-base tracking-wide text-text/80 sm:text-lg">
                    {lesson().text}
                  </div>

                  {/* Default Laptop Keyboard Preview highlighting active keys */}
                  <LaptopKeyboard
                    language={lesson().language}
                    highlightKeys={lesson().keys}
                    size="md"
                  />
                </div>
              );
            }}
          </Show>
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
                shakeActive() && "ring-8 ring-inset ring-rose-500/45",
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
                  {/* Left: Exit + Inline Lesson Switcher */}
                  <div class="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={closeLesson}
                      class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-sub-alt/40 px-3 py-2 text-xs font-bold text-text transition-colors hover:border-indigo-500 hover:text-indigo-500"
                    >
                      <Fa icon="fa-arrow-left" />
                      <span>Akademiya</span>
                    </button>

                    <select
                      aria-label="Darsni almashtirish"
                      value={lesson().id}
                      onChange={(e) => {
                        const found = langLessons().find(
                          (l) => l.id === e.currentTarget.value,
                        );
                        if (found) resetLessonState(found);
                      }}
                      class="max-w-[210px] rounded-xl border border-sub/20 bg-sub-alt/40 px-3 py-2 text-xs font-black text-text outline-none focus:border-indigo-500 sm:max-w-xs"
                    >
                      <For each={langLessons()}>
                        {(item) => (
                          <option value={item.id}>
                            {item.order}-dars · {item.title}
                          </option>
                        )}
                      </For>
                    </select>
                  </div>

                  {/* Center: Multi-Color Live Telemetry */}
                  <div class="flex items-center gap-2 tabular-nums">
                    <div class="rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-3 py-1.5 text-xs font-bold">
                      <span class="text-sub">WPM </span>
                      <span class="text-sm font-black text-indigo-500">
                        {liveWpm()}
                      </span>
                    </div>
                    <div
                      class={cn(
                        "rounded-xl border px-3 py-1.5 text-xs font-bold",
                        liveAcc() < 90
                          ? "border-rose-500/40 bg-rose-500/10 text-rose-500"
                          : "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                      )}
                    >
                      <span class="text-sub">Aniqlik </span>
                      <span class="text-sm font-black">{liveAcc()}%</span>
                    </div>
                    <div class="rounded-xl border border-cyan-500/25 bg-cyan-500/10 px-3 py-1.5 text-xs font-black text-cyan-600 dark:text-cyan-400">
                      {pct()}%
                    </div>
                  </div>

                  {/* Right: Auto-next + Audio Volume + Size + Reset + Fullscreen */}
                  <div class="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAutoAdvance(!autoAdvance())}
                      title="Dars tugagach keyingisiga avtomatik o'tish"
                      class={cn(
                        "hidden items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition-colors md:inline-flex",
                        autoAdvance()
                          ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300"
                          : "border-sub/20 bg-sub-alt/30 text-sub",
                      )}
                    >
                      <Fa icon="fa-forward" />
                      <span>Avto-keyingi</span>
                    </button>

                    {/* Audio Mute & Volume Slider */}
                    <div class="flex items-center gap-2 rounded-xl border border-sub/15 bg-sub-alt/30 px-2.5 py-1.5">
                      <button
                        aria-label={muted() ? "Ovozni yoqish" : "Ovozni o'chirish"}
                        type="button"
                        onClick={() => setMuted(!muted())}
                        class={cn(
                          "grid h-7 w-7 place-items-center rounded-lg text-xs transition-colors",
                          muted()
                            ? "bg-rose-500/15 text-rose-500"
                            : "bg-indigo-500/15 text-indigo-500",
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
                        class="h-1.5 w-16 cursor-pointer accent-indigo-500 sm:w-20"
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
                                ? "bg-indigo-600 text-white shadow-xs"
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
                      class="grid h-9 w-9 place-items-center rounded-xl border border-sub/15 bg-sub-alt/30 text-sub hover:border-indigo-500 hover:text-text"
                    >
                      <Fa icon="fa-redo" />
                    </button>

                    <button
                      aria-label="To'liq ekran"
                      type="button"
                      onClick={() => void toggleFullscreen()}
                      class="hidden h-9 w-9 place-items-center rounded-xl border border-sub/15 bg-sub-alt/30 text-sub hover:border-indigo-500 hover:text-text sm:grid"
                    >
                      <Fa
                        icon={isBrowserFullscreen() ? "fa-compress" : "fa-expand"}
                      />
                    </button>
                  </div>
                </div>
              </header>

              {/* Rainbow Progress Bar */}
              <div class="h-1.5 w-full bg-sub/15">
                <div
                  class="h-full bg-gradient-to-r from-indigo-500 via-cyan-400 to-emerald-400 transition-all duration-150"
                  style={{ width: `${pct()}%` }}
                ></div>
              </div>

              {/* Studio Typing & Laptop Keyboard Workspace */}
              <div
                class={cn(
                  "mx-auto flex w-full flex-1 flex-col justify-center gap-4 px-4 py-5 sm:px-6",
                  maxStudioWidthClass(),
                )}
              >
                <Show
                  when={completedStats()}
                  fallback={
                    <>
                      {/* Prompt Card */}
                      <div
                        onClick={() => hiddenInputRef?.focus()}
                        class={cn(
                          "relative cursor-text rounded-3xl border-2 bg-sub-alt/20 p-6 sm:p-7 shadow-sm transition-colors",
                          shakeActive()
                            ? "typex-error-shake border-rose-500 bg-rose-500/10 shadow-lg shadow-rose-500/20"
                            : inputFocused()
                              ? "border-indigo-500/60 shadow-md shadow-indigo-500/10"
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
                          <div class="mb-3 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-3.5 py-1 text-xs font-black text-white shadow-sm">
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
                                    state() === "correct" && "text-emerald-600 dark:text-emerald-400",
                                    state() === "wrong" &&
                                      "bg-rose-600 font-bold text-white",
                                    state() === "current" &&
                                      "bg-cyan-500/20 font-bold text-indigo-600 underline decoration-cyan-500 decoration-2 dark:text-cyan-300",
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

                      {/* Laptop Unibody Keyboard with Hands SVG */}
                      <LaptopKeyboard
                        language={lesson().language}
                        targetCode={targetHint()?.code ?? null}
                        targetShift={targetHint()?.shift ?? false}
                        targetChar={targetHint()?.char ?? null}
                        activeFinger={targetHint()?.finger ?? null}
                        flashKey={flashKey()}
                        size={studioSize()}
                        handsElement={
                          <AnatomicalHandsCompact
                            activeFinger={targetHint()?.finger ?? null}
                          />
                        }
                      />
                    </>
                  }
                >
                  {(res) => (
                    <div class="mx-auto flex w-full max-w-2xl flex-col items-center gap-6 rounded-3xl border border-indigo-500/30 bg-gradient-to-b from-indigo-950/15 via-bg to-bg p-8 text-center shadow-2xl">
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
                        <div class="rounded-2xl border border-indigo-500/20 bg-indigo-500/10 p-5">
                          <div class="text-xs font-bold text-sub uppercase">
                            Tezlik
                          </div>
                          <div class="mt-1 text-4xl font-black text-indigo-500 tabular-nums">
                            {res().wpm}
                          </div>
                          <div class="mt-1 text-[11px] text-sub">
                            WPM (Maqsad: {lesson().targetWpm})
                          </div>
                        </div>
                        <div class="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-5">
                          <div class="text-xs font-bold text-sub uppercase">
                            Aniqlik
                          </div>
                          <div class="mt-1 text-4xl font-black text-emerald-500 tabular-nums">
                            {res().acc}%
                          </div>
                          <div class="mt-1 text-[11px] text-sub">
                            Maqsad: {lesson().targetAcc}%
                          </div>
                        </div>
                      </div>

                      <Show when={autoCountdown() !== null}>
                        <div class="rounded-full border border-cyan-500/30 bg-cyan-500/10 px-4 py-1.5 text-xs font-bold text-cyan-600 dark:text-cyan-300">
                          Keyingi dars {autoCountdown()} soniyadan keyin avtomatik
                          boshlanadi...
                        </div>
                      </Show>

                      <div class="flex flex-wrap justify-center gap-3">
                        <button
                          type="button"
                          onClick={nextLesson}
                          class="rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-500 px-6 py-3 text-sm font-black text-white shadow-lg shadow-indigo-500/25 transition-opacity hover:opacity-90"
                        >
                          Keyingi darsga o&apos;tish →
                        </button>
                        <button
                          type="button"
                          onClick={() => resetLessonState(lesson())}
                          class="rounded-xl border border-sub/20 bg-sub-alt/40 px-5 py-3 text-sm font-bold text-text hover:border-indigo-500/40"
                        >
                          Qayta mashq qilish
                        </button>
                        <button
                          type="button"
                          onClick={closeLesson}
                          class="rounded-xl border border-sub/20 px-5 py-3 text-sm font-bold text-sub hover:text-text"
                        >
                          Akademiya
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
