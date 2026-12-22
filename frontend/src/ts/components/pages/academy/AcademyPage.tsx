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
import * as SoundController from "../../../controllers/sound-controller";
import { getActivePage } from "../../../states/core";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";

type LessonRecord = {
  bestWpm: number;
  bestAcc: number;
  stars: number;
  completedAt: number;
};

type ProgressMap = Record<string, LessonRecord>;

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
  if (acc < 80) return 1;
  if (wpm >= lesson.targetWpm + 8 && acc >= 96) return 3;
  if (wpm >= lesson.targetWpm && acc >= lesson.targetAcc) return 2;
  return 1;
}

function HandsGuide(props: { activeFinger: FingerId | null }): JSXElement {
  const leftFingers: Array<{ id: FingerId; h: string; label: string }> = [
    { id: "L5", h: "h-7", label: "5" },
    { id: "L4", h: "h-9", label: "4" },
    { id: "L3", h: "h-10", label: "3" },
    { id: "L2", h: "h-9", label: "2" },
    { id: "THUMB", h: "h-6", label: "1" },
  ];
  const rightFingers: Array<{ id: FingerId; h: string; label: string }> = [
    { id: "THUMB", h: "h-6", label: "1" },
    { id: "R2", h: "h-9", label: "2" },
    { id: "R3", h: "h-10", label: "3" },
    { id: "R4", h: "h-9", label: "4" },
    { id: "R5", h: "h-7", label: "5" },
  ];

  const HandBlock = (handProps: {
    title: string;
    fingers: Array<{ id: FingerId; h: string; label: string }>;
  }) => (
    <div class="flex flex-col items-center gap-1.5 rounded-xl border border-sub/15 bg-bg/60 px-4 py-2.5">
      <div class="flex items-end gap-1.5">
        <For each={handProps.fingers}>
          {(f) => {
            const active = () => props.activeFinger === f.id;
            return (
              <div
                class={cn(
                  "flex w-5 items-end justify-center rounded-t-full border pb-1 text-[9px] font-black transition-all duration-150",
                  f.h,
                  active()
                    ? "scale-110 border-main bg-main text-bg shadow-md shadow-main/30"
                    : "border-sub/25 bg-sub-alt/40 text-sub",
                )}
              >
                {f.label}
              </div>
            );
          }}
        </For>
      </div>
      <span class="text-[10px] font-bold text-sub uppercase">
        {handProps.title}
      </span>
    </div>
  );

  return (
    <div class="flex flex-wrap items-center justify-center gap-4">
      <HandBlock title="Chap qo'l" fingers={leftFingers} />
      <HandBlock title="O'ng qo'l" fingers={rightFingers} />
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
  const [soundEnabled, setSoundEnabled] = createSignal(true);
  const [inputFocused, setInputFocused] = createSignal(false);

  let hiddenInputRef: HTMLInputElement | undefined;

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
    }
  });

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
    if (hiddenInputRef) {
      hiddenInputRef.value = "";
      hiddenInputRef.focus();
    }
  };

  const startLesson = (lesson: AcademyLesson) => {
    setLang(lesson.language);
    resetLessonState(lesson);
    window.setTimeout(() => hiddenInputRef?.focus(), 40);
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

    if (clipped.length > prev.length) {
      const added = clipped.slice(prev.length);
      let hadError = false;
      for (let i = 0; i < added.length; i++) {
        const targetIndex = prev.length + i;
        const ok = added[i] === lesson.text[targetIndex];
        setTotalKeys((c) => c + 1);
        if (!ok) {
          setErrorKeys((c) => c + 1);
          hadError = true;
        }
      }
      if (soundEnabled()) {
        if (hadError) {
          void SoundController.playError();
        } else {
          void SoundController.playClick();
        }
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
      setActiveLesson(null);
    }
  };

  return (
    <Page id="academy">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-16">
        <Show
          when={activeLesson()}
          fallback={
            <>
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
                    Har bir tugmani to&apos;g&apos;ri barmoq bilan bosishni
                    bosqichma-bosqich o&apos;rganing. Vizual klaviatura va barmoq
                    yo&apos;riqnomasi xatolaringizni kamaytirib tezligingizni
                    oshiradi.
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
                  class="inline-flex items-center gap-2 rounded-xl border border-main/30 bg-main/10 px-4 py-2 text-xs font-bold text-main transition-colors hover:bg-main hover:text-bg"
                >
                  <Fa icon="fa-certificate" />
                  <span>WPM Sertifikat olish →</span>
                </a>
              </div>

              {/* Curriculum Cards */}
              <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <For each={langLessons()}>
                  {(lesson) => {
                    const rec = () => progress()[lesson.id];
                    return (
                      <div class="group flex flex-col justify-between gap-4 rounded-2xl border border-sub/15 bg-sub-alt/20 p-5 transition-all hover:-translate-y-0.5 hover:border-main/40 hover:shadow-lg">
                        <div>
                          <div class="mb-3 flex items-center justify-between">
                            <span class="rounded-lg bg-main/15 px-2.5 py-1 text-[11px] font-black text-main">
                              {lesson.order}-dars
                            </span>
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
                            <For each={lesson.keys}>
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
                            class="w-full rounded-xl bg-main px-4 py-2.5 text-xs font-black text-bg transition-opacity hover:opacity-90"
                          >
                            {rec() ? "Qayta mashq qilish" : "Darsni boshlash →"}
                          </button>
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </>
          }
        >
          {(lesson) => {
            const pct = () =>
              Math.round((typed().length / lesson().text.length) * 100);

            return (
              <div class="flex flex-col gap-5">
                {/* Lesson Header Bar */}
                <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sub/15 bg-sub-alt/25 px-5 py-4">
                  <div class="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setActiveLesson(null)}
                      class="rounded-xl border border-sub/20 bg-bg px-3.5 py-2 text-xs font-bold text-sub hover:border-main/40 hover:text-text"
                    >
                      <Fa icon="fa-arrow-left" class="mr-1.5" />
                      Darslar
                    </button>
                    <div>
                      <div class="text-xs font-bold text-main">
                        {lesson().order}-dars · Maqsad: {lesson().targetWpm} WPM /{" "}
                        {lesson().targetAcc}%
                      </div>
                      <h2 class="text-base font-black text-text sm:text-lg">
                        {lesson().title}
                      </h2>
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center gap-2.5 tabular-nums">
                    <div class="rounded-xl border border-sub/15 bg-bg px-3.5 py-2 text-xs font-bold text-text">
                      WPM: <span class="text-main">{liveWpm()}</span>
                    </div>
                    <div class="rounded-xl border border-sub/15 bg-bg px-3.5 py-2 text-xs font-bold text-text">
                      Aniqlik: <span class="text-main">{liveAcc()}%</span>
                    </div>
                    <div class="rounded-xl border border-sub/15 bg-bg px-3.5 py-2 text-xs font-bold text-sub">
                      {pct()}%
                    </div>
                    <button
                      aria-label="Tovush"
                      type="button"
                      onClick={() => setSoundEnabled(!soundEnabled())}
                      class="grid h-9 w-9 place-items-center rounded-xl border border-sub/15 bg-bg text-sub hover:text-text"
                    >
                      <Fa
                        icon={soundEnabled() ? "fa-volume-up" : "fa-volume-mute"}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => resetLessonState(lesson())}
                      class="inline-flex items-center gap-1.5 rounded-xl border border-sub/15 bg-bg px-3.5 py-2 text-xs font-bold text-sub hover:text-text"
                    >
                      <Fa icon="fa-redo" />
                      <span>Qayta</span>
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div class="h-2 w-full overflow-hidden rounded-full bg-sub/15">
                  <div
                    class="h-full rounded-full bg-main transition-all duration-150"
                    style={{ width: `${pct()}%` }}
                  ></div>
                </div>

                <Show
                  when={completedStats()}
                  fallback={
                    <>
                      {/* Interactive Prompt Box */}
                      <div
                        onClick={() => hiddenInputRef?.focus()}
                        class={cn(
                          "relative cursor-text rounded-3xl border-2 bg-bg/90 p-6 sm:p-8 shadow-sm transition-colors",
                          inputFocused()
                            ? "border-main/60 shadow-main/10"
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
                          onFocus={() => setInputFocused(true)}
                          onBlur={() => setInputFocused(false)}
                          autocomplete="off"
                          autocapitalize="off"
                          spellcheck={false}
                          class="pointer-events-none absolute inset-0 h-full w-full opacity-0"
                        />

                        <Show when={!inputFocused()}>
                          <div class="mb-4 inline-flex items-center gap-2 rounded-full bg-main/15 px-3 py-1 text-xs font-bold text-main">
                            <Fa icon="fa-keyboard" />
                            <span>
                              Yozishni boshlash uchun shu maydonni bosing
                            </span>
                          </div>
                        </Show>

                        <div class="font-mono text-xl leading-loose tracking-wide break-words select-none sm:text-2xl">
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
                                    "rounded px-[1px] transition-colors",
                                    state() === "correct" && "text-text",
                                    state() === "wrong" &&
                                      "bg-error/25 text-error underline decoration-error",
                                    state() === "current" &&
                                      "bg-main/25 text-main underline decoration-main decoration-2",
                                    state() === "pending" && "text-sub/50",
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

                      {/* Next Finger Guidance Banner */}
                      <Show when={targetHint()}>
                        {(hint) => {
                          const info = () => FINGER_INFO[hint().finger];
                          return (
                            <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sub/15 bg-sub-alt/25 px-5 py-3">
                              <div class="flex items-center gap-3">
                                <span
                                  class={cn(
                                    "rounded-xl border px-3 py-1.5 text-xs font-black",
                                    info().colorClass,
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
                                  Navbatdagi tugma:{" "}
                                  <kbd class="rounded border border-sub/30 bg-bg px-2 py-0.5 font-mono text-sm font-black text-text">
                                    {hint().char === " "
                                      ? "PROBEL"
                                      : hint().char}
                                  </kbd>
                                </span>
                              </div>
                              <HandsGuide activeFinger={hint().finger} />
                            </div>
                          );
                        }}
                      </Show>

                      {/* Visual Keyboard Map */}
                      <div class="hidden flex-col items-center gap-1.5 rounded-3xl border border-sub/15 bg-sub-alt/20 p-5 sm:flex">
                        <For each={KEYBOARD_ROWS}>
                          {(row) => (
                            <div class="flex items-center justify-center gap-1.5">
                              <For each={row}>
                                {(k) => {
                                  const hint = () => targetHint();
                                  const isTarget = () =>
                                    hint()?.code === k.code ||
                                    (hint()?.shift === true &&
                                      (k.code === "ShiftLeft" ||
                                        k.code === "ShiftRight"));
                                  const label = () =>
                                    lesson().language === "russian"
                                      ? k.russian
                                      : k.latin;
                                  return (
                                    <div
                                      class={cn(
                                        "flex h-11 items-center justify-center rounded-xl border text-xs font-bold uppercase transition-all duration-100 select-none",
                                        k.width ?? "w-11",
                                        isTarget()
                                          ? "scale-105 border-main bg-main text-bg shadow-md shadow-main/30"
                                          : "border-sub/20 bg-bg/85 text-text",
                                      )}
                                    >
                                      <span>{label()}</span>
                                    </div>
                                  );
                                }}
                              </For>
                            </div>
                          )}
                        </For>
                      </div>
                    </>
                  }
                >
                  {(res) => (
                    <div class="flex flex-col items-center gap-6 rounded-3xl border border-main/30 bg-gradient-to-b from-main/10 via-bg to-bg p-8 text-center shadow-xl">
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
                            ? "Ajoyib natija!"
                            : res().stars === 2
                              ? "Yaxshi natija!"
                              : "Dars yakunlandi!"}
                        </h3>
                        <p class="mt-1 text-xs text-sub">
                          {lesson().order}-dars muvaffaqiyatli tugatildi
                        </p>
                      </div>

                      <div class="grid w-full max-w-md grid-cols-2 gap-4">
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
                          onClick={() => setActiveLesson(null)}
                          class="rounded-xl border border-sub/20 px-5 py-3 text-sm font-bold text-sub hover:text-text"
                        >
                          Darslar ro&apos;yxati
                        </button>
                      </div>
                    </div>
                  )}
                </Show>
              </div>
            );
          }}
        </Show>
      </div>
    </Page>
  );
}
