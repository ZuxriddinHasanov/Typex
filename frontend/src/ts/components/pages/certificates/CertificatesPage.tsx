// oxlint-disable react/no-unknown-property
import type { CertificateInfo } from "@typeuz/contracts/public";
import { createQuery } from "@tanstack/solid-query";
import {
  For,
  JSXElement,
  Show,
  batch,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  untrack,
} from "solid-js";

import Ape from "../../../ape";
import { onAuthStateChanged } from "../../../auth";
import { type AcademyLanguage } from "../../../constants/academy-lessons";
import { pickExamText } from "../../../constants/exam-texts";
import { isAuthenticated, setUserVerified } from "../../../states/core";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { quickJoinLeaderboard } from "../../../utils/custom-auth-api";
import {
  playFailTone,
  playMechanicalClick,
  playSuccessChime,
  playTypingErrorSound,
} from "../../../utils/typing-sfx";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";
import { TypeXAdSlot } from "../../common/TypeXAdSlot";
import {
  CertificateCard,
  downloadCertificatePng,
  getVerifyUrl,
} from "./CertificateCard";

const STAGE_1_SEC = 25;
const STAGE_2_SEC = 35;
const PASSING_SCORE = 940; // 940 / 1000 = 94.0%
const PASSING_WPM = 55; // Minimum 55 WPM required

type WordToken = {
  word: string;
  start: number;
  hasSpaceAfter: boolean;
};

function tokenizeExamWords(fullText: string): WordToken[] {
  const rawWords = fullText.split(" ");
  const tokens: WordToken[] = [];
  let cursor = 0;

  for (let i = 0; i < rawWords.length; i++) {
    const w = rawWords[i] ?? "";
    const hasSpaceAfter = i < rawWords.length - 1;
    tokens.push({ word: w, start: cursor, hasSpaceAfter });
    cursor += w.length + (hasSpaceAfter ? 1 : 0);
  }
  return tokens;
}

export function CertificatesPage(): JSXElement {
  const [tab, setTab] = createSignal<"exam" | "list" | "verify">("exam");
  const [candidateName, setCandidateName] = createSignal(
    localStorage.getItem("guest_name") ?? "",
  );
  const [examLang, setExamLang] = createSignal<AcademyLanguage>("uzbek");

  // 2-Stage Exam Studio state
  const [examActive, setExamActive] = createSignal(false);
  const [examStage, setExamStage] = createSignal<1 | 2>(1);
  const [stageIntermission, setStageIntermission] = createSignal(false);
  const [stage1Summary, setStage1Summary] = createSignal<{
    total: number;
    correct: number;
    errors: number;
    elapsedSec: number;
    wpm: number;
    acc: number;
  } | null>(null);

  const [examText, setExamText] = createSignal("");
  const [typed, setTyped] = createSignal("");
  const [examStartedAt, setExamStartedAt] = createSignal<number | null>(null);
  const [secondsLeft, setSecondsLeft] = createSignal(STAGE_1_SEC);
  const [totalKeys, setTotalKeys] = createSignal(0);
  const [correctKeys, setCorrectKeys] = createSignal(0);
  const [errorKeys, setErrorKeys] = createSignal(0);
  const [submittingExam, setSubmittingExam] = createSignal(false);
  const [examFailResult, setExamFailResult] = createSignal<{
    score: number;
    acc: number;
    wpm: number;
    correct: number;
    total: number;
    reason?: string;
  } | null>(null);

  // Audio, layout scale, & smooth word scroll
  const [muted, setMuted] = createSignal(false);
  const [volume, setVolume] = createSignal(0.75);
  const [textScale, setTextScale] = createSignal<"sm" | "md" | "lg">("md");
  const [shakeActive, setShakeActive] = createSignal(false);
  const [inputFocused, setInputFocused] = createSignal(false);
  const [wordsScrollTop, setWordsScrollTop] = createSignal(0);

  // Issued certificates view
  const [activeCert, setActiveCert] = createSignal<CertificateInfo | null>(
    null,
  );
  const [verifyCodeInput, setVerifyCodeInput] = createSignal("");

  let examInputRef: HTMLInputElement | undefined;
  let wordsInnerRef: HTMLDivElement | undefined;
  let shakeTimeout = 0;

  const userQuery = createQuery(() => ({
    queryKey: ["user", "profileForCert"],
    queryFn: async () => {
      const r = await Ape.users.get();
      return r.status === 200 ? r.body.data : null;
    },
    enabled: isAuthenticated(),
  }));

  const certsQuery = createQuery(() => ({
    queryKey: ["users", "certificates"],
    queryFn: async () => {
      const r = await Ape.users.listCertificates();
      return r.status === 200 ? r.body.data : [];
    },
    enabled: isAuthenticated(),
  }));

  createEffect(() => {
    const u = userQuery.data;
    if (u?.name && candidateName().trim() === "") {
      setCandidateName(u.name);
    }
  });

  createEffect(() => {
    const list = certsQuery.data;
    if (list && list.length > 0 && activeCert() === null) {
      const first = list[0];
      if (first) setActiveCert(first);
    }
  });

  const stageDuration = () => (examStage() === 1 ? STAGE_1_SEC : STAGE_2_SEC);

  const onStageTimerExpired = (stageSnapshot: 1 | 2) => {
    untrack(() => {
      if (!examActive() || stageIntermission()) return;
      if (stageSnapshot === 1) {
        completeStage1();
      } else {
        void finishExam();
      }
    });
  };

  createEffect(() => {
    const start = examStartedAt();
    if (!examActive() || stageIntermission() || start === null) return;
    const dur = stageDuration();
    const stageSnapshot = examStage();
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      const rem = Math.max(0, dur - elapsed);
      setSecondsLeft(rem);
      if (rem <= 0) {
        window.clearInterval(interval);
        onStageTimerExpired(stageSnapshot);
      }
    }, 200);
    onCleanup(() => window.clearInterval(interval));
  });

  const wordTokens = createMemo(() => tokenizeExamWords(examText()));

  // Smooth line-following scroll matching typex.uz main test
  createEffect(() => {
    const pos = typed().length;
    if (!wordsInnerRef) return;
    const activeCharEl = wordsInnerRef.querySelector<HTMLElement>(
      `[data-char-idx="${pos}"]`,
    );
    if (!activeCharEl) return;
    const lineHeight = activeCharEl.offsetHeight || 42;
    const targetTop = Math.max(0, activeCharEl.offsetTop - lineHeight);
    setWordsScrollTop(targetTop);
  });

  const combinedTotals = () => {
    const s1 = stage1Summary();
    if (examStage() === 2 && s1) {
      return {
        total: s1.total + totalKeys(),
        correct: s1.correct + correctKeys(),
        errors: s1.errors + errorKeys(),
      };
    }
    return {
      total: totalKeys(),
      correct: correctKeys(),
      errors: errorKeys(),
    };
  };

  const liveScore = () => {
    const c = combinedTotals();
    if (c.total === 0) return 1000;
    return Math.round((c.correct / c.total) * 1000);
  };

  const liveAcc = () => {
    const c = combinedTotals();
    if (c.total === 0) return 100;
    return Math.round((c.correct / c.total) * 1000) / 10;
  };

  const liveWpm = () => {
    const s1 = stage1Summary();
    const curElapsed =
      examStartedAt() !== null ? (Date.now() - (examStartedAt() ?? Date.now())) / 1000 : 0;
    const totalSec = Math.max((s1?.elapsedSec ?? 0) + curElapsed, 1);
    const totalCorrect = (s1?.correct ?? 0) + correctKeys();
    return Math.round(totalCorrect / 5 / (totalSec / 60));
  };

  const initStage = (stage: 1 | 2) => {
    batch(() => {
      setExamStartedAt(null);
      setSecondsLeft(stage === 1 ? STAGE_1_SEC : STAGE_2_SEC);
      setExamStage(stage);
      setStageIntermission(false);
      setExamText(pickExamText(examLang(), stage));
      setTyped("");
      setTotalKeys(0);
      setCorrectKeys(0);
      setErrorKeys(0);
      setWordsScrollTop(0);
      setShakeActive(false);
    });
    window.setTimeout(() => {
      if (examInputRef) {
        examInputRef.value = "";
        examInputRef.focus();
      }
    }, 60);
  };

  const startExam = async (e: Event) => {
    e.preventDefault();
    const fullName = candidateName().trim();
    if (fullName.length < 2) {
      showErrorNotification("Ism va familiyangizni kiriting");
      return;
    }

    localStorage.setItem("guest_name", fullName);

    if (!isAuthenticated()) {
      const parts = fullName.split(/\s+/).filter(Boolean);
      const firstName = parts[0] ?? "Foydalanuvchi";
      const lastName = parts.length > 1 ? parts.slice(1).join(" ") : undefined;
      try {
        const res = await quickJoinLeaderboard(firstName, lastName);
        if (res.success && res.uid) {
          setUserVerified(true);
          await onAuthStateChanged(true, { uid: res.uid } as never);
        }
      } catch {
        // silent fallback
      }
    }

    setStage1Summary(null);
    setExamFailResult(null);
    setExamActive(true);
    initStage(1);
  };

  const triggerShake = () => {
    window.clearTimeout(shakeTimeout);
    setShakeActive(false);
    window.requestAnimationFrame(() => setShakeActive(true));
    shakeTimeout = window.setTimeout(() => setShakeActive(false), 320);
  };

  const completeStage1 = () => {
    const effVol = muted() ? 0 : volume();
    const elapsedSec =
      examStartedAt() !== null
        ? Math.max(1, Math.round((Date.now() - (examStartedAt() ?? Date.now())) / 1000))
        : STAGE_1_SEC;
    const tot = totalKeys();
    const cor = correctKeys();
    const err = errorKeys();
    const wpm = Math.max(0, Math.round(cor / 5 / (elapsedSec / 60)));
    const acc = tot > 0 ? Math.round((cor / tot) * 1000) / 10 : 100;

    playSuccessChime(effVol * 0.8);
    setStage1Summary({
      total: tot,
      correct: cor,
      errors: err,
      elapsedSec,
      wpm,
      acc,
    });
    setStageIntermission(true);
  };

  const handleExamInput = (rawValue: string) => {
    if (!examActive() || stageIntermission() || submittingExam()) return;
    const text = examText();
    const clipped = rawValue.slice(0, text.length);
    const prev = typed();

    if (examStartedAt() === null && clipped.length > 0) {
      setExamStartedAt(Date.now());
    }

    const effVol = muted() ? 0 : volume();

    if (clipped.length > prev.length) {
      const added = clipped.slice(prev.length);
      let hadError = false;
      for (let i = 0; i < added.length; i++) {
        const targetIdx = prev.length + i;
        const ok = added[i] === text[targetIdx];
        setTotalKeys((c) => c + 1);
        if (ok) {
          setCorrectKeys((c) => c + 1);
        } else {
          setErrorKeys((c) => c + 1);
          hadError = true;
        }
      }
      if (hadError) {
        playTypingErrorSound(effVol);
        triggerShake();
      } else {
        playMechanicalClick(effVol);
      }
    }

    setTyped(clipped);

    // Extend passage seamlessly if candidate nears the end before stage timer expires
    if (clipped.length >= text.length - 50) {
      setExamText(`${text} ${pickExamText(examLang(), examStage())}`);
    }
  };

  const finishExam = async () => {
    if (!examActive() || submittingExam()) return;

    const s1 = stage1Summary();
    const s2Total = totalKeys();
    const s2Correct = correctKeys();
    const s2Errors = errorKeys();
    const s2Elapsed =
      examStartedAt() !== null
        ? Math.max(1, Math.round((Date.now() - (examStartedAt() ?? Date.now())) / 1000))
        : 0;

    const total = (s1?.total ?? 0) + s2Total;
    const correct = (s1?.correct ?? 0) + s2Correct;
    const incorrect = (s1?.errors ?? 0) + s2Errors;
    const elapsedSec = Math.max(1, (s1?.elapsedSec ?? 0) + s2Elapsed);
    const effVol = muted() ? 0 : volume();

    const score = total > 0 ? Math.round((correct / total) * 1000) : 0;
    const acc = total > 0 ? Math.round((correct / total) * 1000) / 10 : 0;
    const wpm = Math.max(
      1,
      Math.round(correct / 5 / (Math.max(elapsedSec, 5) / 60)),
    );
    const rawWpm = Math.max(
      wpm,
      Math.round(total / 5 / (Math.max(elapsedSec, 5) / 60)),
    );

    setExamActive(false);

    if (elapsedSec < 55 || total < 30) {
      playFailTone(effVol);
      setExamFailResult({
        score,
        acc,
        wpm,
        correct,
        total,
        reason: "Ikkala bosqich ham to'liq topshirilishi shart (60 soniya).",
      });
      return;
    }

    setSubmittingExam(true);
    try {
      const res = await Ape.users.submitCertificateExam({
        body: {
          recipientName: candidateName().trim() || "Foydalanuvchi",
          language: examLang(),
          elapsedSeconds: Math.max(55, Math.min(120, elapsedSec)),
          totalChars: total,
          correctChars: correct,
          incorrectChars: incorrect,
          wpm,
          rawWpm,
        },
      });
      if (res.status === 200) {
        playSuccessChime(effVol);
        setActiveCert(res.body.data);
        setTab("list");
        showSuccessNotification(
          `Tabriklaymiz! ${wpm} WPM · ${score}/1000 — ${res.body.data.id}`,
        );
        void certsQuery.refetch();
      } else {
        const msg =
          (res.body as { message?: string } | undefined)?.message ??
          "Sertifikat shartlari bajarilmadi (55+ WPM va 940+ ball)";
        playFailTone(effVol);
        setExamFailResult({
          score,
          acc,
          wpm,
          correct,
          total,
          reason: msg,
        });
      }
    } catch {
      playFailTone(effVol);
      setExamFailResult({
        score,
        acc,
        wpm,
        correct,
        total,
        reason:
          score < PASSING_SCORE
            ? `Ball yetarli emas: ${score}/1000 (Min 940/1000 · 94%).`
            : wpm < PASSING_WPM
              ? `Tezlik yetarli emas: ${wpm} WPM (Min 55 WPM).`
              : "Server bilan ulanishda xatolik",
      });
    } finally {
      setSubmittingExam(false);
    }
  };

  const exitExam = () => {
    setExamActive(false);
    setStageIntermission(false);
  };

  const examFontClass = () => {
    if (textScale() === "sm") return "text-xl sm:text-2xl leading-[1.75]";
    if (textScale() === "lg") return "text-3xl sm:text-[2.1rem] leading-[1.6]";
    return "text-2xl sm:text-[1.75rem] leading-[1.65]";
  };

  return (
    <Page id="certificates">
      {/* OFFICIAL MINIMALIST EXECUTIVE CREDENTIAL CENTER */}
      <Show when={!examActive()}>
        <div class="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-16">
          {/* Theme-Matched Header */}
          <div class="flex flex-col justify-between gap-5 rounded-3xl border border-sub/15 bg-bg p-6 shadow-sm sm:p-8 lg:flex-row lg:items-center">
            <div>
              <div class="mb-2 inline-flex items-center gap-2 rounded-full border border-main/25 bg-main/10 px-3 py-1 text-[10px] font-black tracking-wider text-main uppercase">
                <Fa icon="fa-award" />
                <span>TypeX · Rasmiy 2 Bosqichli Attestatsiya</span>
              </div>
              <h1 class="text-2xl font-black tracking-tight text-text sm:text-3xl">
                Rasmiy WPM Sertifikat Imtihoni
              </h1>
            </div>

            <div class="inline-flex rounded-xl border border-sub/20 bg-sub-alt/30 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setTab("exam")}
                class={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 transition-all",
                  tab() === "exam"
                    ? "bg-main font-black text-bg shadow-xs"
                    : "bg-transparent! text-sub hover:text-text",
                )}
              >
                <Fa icon="fa-keyboard" />
                <span>Imtihon</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("list")}
                class={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 transition-all",
                  tab() === "list"
                    ? "bg-main font-black text-bg shadow-xs"
                    : "bg-transparent! text-sub hover:text-text",
                )}
              >
                <Fa icon="fa-certificate" />
                <span>Sertifikatlar ({certsQuery.data?.length ?? 0})</span>
              </button>
              <button
                type="button"
                onClick={() => setTab("verify")}
                class={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 transition-all",
                  tab() === "verify"
                    ? "bg-main font-black text-bg shadow-xs"
                    : "bg-transparent! text-sub hover:text-text",
                )}
              >
                <Fa icon="fa-shield-alt" />
                <span>Tekshiruv</span>
              </button>
            </div>
          </div>

          {/* TAB 1: CONCISE 2-STAGE EXAM LAUNCHER */}
          <Show when={tab() === "exam"}>
            <Show when={examFailResult()}>
              {(fail) => (
                <div class="flex flex-col justify-between gap-4 rounded-2xl border border-rose-500/40 bg-rose-500/10 p-5 sm:flex-row sm:items-center">
                  <div class="flex items-center gap-3.5">
                    <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-rose-600 text-white">
                      <Fa icon="fa-times" />
                    </span>
                    <div>
                      <div class="text-sm font-black text-rose-500">
                        Imtihon natijasi yetarli emas
                      </div>
                      <div class="mt-0.5 text-xs text-text">
                        {fail().reason} ({fail().wpm} WPM · {fail().score}/1000)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExamFailResult(null)}
                    class="rounded-xl bg-rose-600 px-4 py-2 text-xs font-black text-white"
                  >
                    Yopish
                  </button>
                </div>
              )}
            </Show>

            {/* 2-Stage Roadmap Strip */}
            <div class="grid gap-3 sm:grid-cols-4">
              <div class="rounded-2xl border border-main/30 bg-main/5 p-4 text-center shadow-xs">
                <div class="text-[10px] font-black tracking-wider text-main uppercase">
                  1-Bosqich · {STAGE_1_SEC}s
                </div>
                <div class="mt-1 text-sm font-black text-text">
                  Tezkor Ritm &amp; So&apos;zlar
                </div>
              </div>
              <div class="rounded-2xl border border-main/30 bg-main/5 p-4 text-center shadow-xs">
                <div class="text-[10px] font-black tracking-wider text-main uppercase">
                  2-Bosqich · {STAGE_2_SEC}s
                </div>
                <div class="mt-1 text-sm font-black text-text">
                  Rasmiy Akademik Matn
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg p-4 text-center shadow-xs">
                <div class="text-lg font-black text-main">55+ WPM</div>
                <div class="mt-0.5 text-[11px] font-semibold text-sub">
                  Minimal tezlik
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg p-4 text-center shadow-xs">
                <div class="text-lg font-black text-emerald-600">940+ / 1000</div>
                <div class="mt-0.5 text-[11px] font-semibold text-sub">
                  Minimal ball (94%)
                </div>
              </div>
            </div>

            {/* Candidate Enrollment Card */}
            <form
              onSubmit={(e) => void startExam(e)}
              class="flex flex-col gap-5 rounded-3xl border border-sub/15 bg-bg p-6 shadow-sm sm:p-8"
            >
              <div class="grid gap-5 md:grid-cols-2">
                <div>
                  <label class="mb-2 block text-xs font-black tracking-wide text-sub uppercase">
                    Ism va Familiya (Sertifikatga yoziladi) *
                  </label>
                  <input
                    aria-label="To'liq ism va familiya"
                    required
                    minLength={2}
                    maxLength={60}
                    value={candidateName()}
                    onInput={(e) => setCandidateName(e.currentTarget.value)}
                    placeholder="Masalan: Zuxriddin Hasanov"
                    class="w-full rounded-xl border border-sub/25 bg-sub-alt/20 px-4 py-3 text-sm font-bold text-text outline-none focus:border-main focus:bg-bg"
                  />
                </div>

                <div>
                  <label class="mb-2 block text-xs font-black tracking-wide text-sub uppercase">
                    Imtihon Tili
                  </label>
                  <div class="grid grid-cols-3 gap-2">
                    <For
                      each={[
                        { id: "uzbek" as const, label: "O'zbekcha" },
                        { id: "english" as const, label: "English" },
                        { id: "russian" as const, label: "Русский" },
                      ]}
                    >
                      {(l) => (
                        <button
                          type="button"
                          onClick={() => setExamLang(l.id)}
                          class={cn(
                            "rounded-xl border py-3 text-xs font-black transition-all",
                            examLang() === l.id
                              ? "border-main bg-main text-bg"
                              : "border-sub/20 bg-sub-alt/20 text-text hover:border-main/40",
                          )}
                        >
                          {l.label}
                        </button>
                      )}
                    </For>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                class="flex w-full items-center justify-center gap-3 rounded-2xl bg-main px-6 py-4 text-sm font-black text-bg shadow-lg shadow-main/20 transition-opacity hover:opacity-90"
              >
                <Fa icon="fa-play" />
                <span>2 Bosqichli Rasmiy Imtihonni Boshlash (60s)</span>
              </button>
            </form>

            <TypeXAdSlot slotId="ad-certificates" class="mt-2 w-full" />
          </Show>

          {/* TAB 2: MY CERTIFICATES */}
          <Show when={tab() === "list"}>
            <Show
              when={activeCert()}
              fallback={
                <div class="flex flex-col items-center gap-4 rounded-3xl border border-sub/15 bg-bg p-10 text-center shadow-sm">
                  <Fa icon="fa-certificate" class="text-4xl text-main" />
                  <h2 class="text-lg font-black text-text">
                    Hali sertifikatingiz yo&apos;q
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("exam")}
                    class="rounded-xl bg-main px-6 py-2.5 text-xs font-black text-bg"
                  >
                    Imtihonga o&apos;tish →
                  </button>
                </div>
              }
            >
              {(cert) => (
                <div class="flex flex-col gap-5">
                  <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sub/15 bg-bg px-5 py-3.5 shadow-sm">
                    <div class="font-mono text-xs font-black text-main">
                      {cert().id}
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void downloadCertificatePng(cert())}
                        class="inline-flex items-center gap-2 rounded-xl bg-main px-4 py-2 text-xs font-black text-bg hover:opacity-90"
                      >
                        <Fa icon="fa-download" />
                        <span>PNG yuklab olish</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-bold text-text"
                      >
                        <Fa icon="fa-print" />
                        <span>PDF / Chop etish</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            getVerifyUrl(cert().id),
                          );
                          showSuccessNotification("Havola nusxalandi!");
                        }}
                        class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-bold text-text"
                      >
                        <Fa icon="fa-copy" />
                        <span>Nusxalash</span>
                      </button>
                    </div>
                  </div>

                  <CertificateCard cert={cert()} />

                  <Show when={(certsQuery.data ?? []).length > 1}>
                    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <For each={certsQuery.data}>
                        {(item) => (
                          <button
                            type="button"
                            onClick={() => setActiveCert(item)}
                            class={cn(
                              "flex flex-col gap-1 rounded-2xl border p-4 text-left transition-all",
                              activeCert()?.id === item.id
                                ? "border-main bg-main/10"
                                : "border-sub/15 bg-bg hover:border-main/40",
                            )}
                          >
                            <div class="flex items-center justify-between text-xs font-black">
                              <span class="font-mono text-main">
                                {item.id}
                              </span>
                              <span class="text-emerald-600">
                                {item.tier ?? "Verified"}
                              </span>
                            </div>
                            <div class="truncate text-sm font-black text-text">
                              {item.recipientName}
                            </div>
                            <div class="text-xs text-sub tabular-nums">
                              <b>{Math.round(item.wpm)} WPM</b> ·{" "}
                              {item.score ?? Math.round(item.acc * 10)}/1000
                            </div>
                          </button>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              )}
            </Show>
          </Show>

          {/* TAB 3: HR VERIFICATION LOOKUP */}
          <Show when={tab() === "verify"}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const code = verifyCodeInput().trim();
                if (!code) return;
                window.location.href = `/verify/${encodeURIComponent(code)}`;
              }}
              class="mx-auto flex w-full max-w-lg flex-col gap-4 rounded-3xl border border-sub/15 bg-bg p-8 text-center shadow-sm"
            >
              <h2 class="text-lg font-black text-text">
                Sertifikatni Tekshirish (ID bo&apos;yicha)
              </h2>
              <div class="flex gap-2">
                <input
                  aria-label="Sertifikat kodi"
                  value={verifyCodeInput()}
                  onInput={(e) => setVerifyCodeInput(e.currentTarget.value)}
                  placeholder="TX-2026-XXXXXXXX"
                  class="flex-1 rounded-xl border border-sub/25 bg-sub-alt/20 px-4 py-3 font-mono text-sm text-text outline-none focus:border-main"
                />
                <button
                  type="submit"
                  class="rounded-xl bg-main px-6 py-3 text-sm font-black text-bg hover:opacity-90"
                >
                  Tekshirish
                </button>
              </div>
            </form>
          </Show>
        </div>
      </Show>

      {/* ================================================================= */}
      {/* FULLSCREEN SILKY TYPEX-STYLE 2-STAGE EXAM ARENA                   */}
      {/* ================================================================= */}
      <Show when={examActive()}>
        <div
          class={cn(
            "fixed inset-0 z-[150] flex flex-col bg-bg text-text transition-colors duration-150",
            shakeActive() && "ring-8 ring-inset ring-rose-500/35",
          )}
        >
          {/* Minimalist Executive Header with Stage Stepper */}
          <header class="border-b border-sub/15 bg-bg/95 px-4 py-3 sm:px-8">
            <div class="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  onClick={exitExam}
                  class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-sub-alt/30 px-3.5 py-2 text-xs font-bold text-sub hover:border-rose-500 hover:text-rose-500"
                >
                  <Fa icon="fa-times" />
                  <span>Chiqish</span>
                </button>

                {/* 2-Stage Progress Pills */}
                <div class="flex items-center gap-1.5 rounded-xl border border-sub/15 bg-sub-alt/30 p-1 text-[11px] font-black">
                  <span
                    class={cn(
                      "rounded-lg px-2.5 py-1",
                      examStage() === 1
                        ? "bg-main text-bg"
                        : "bg-emerald-500/15 text-emerald-600",
                    )}
                  >
                    1-Bosqich
                  </span>
                  <span
                    class={cn(
                      "rounded-lg px-2.5 py-1",
                      examStage() === 2 ? "bg-main text-bg" : "text-sub",
                    )}
                  >
                    2-Bosqich
                  </span>
                </div>
              </div>

              {/* Live Threshold Gauges */}
              <div class="flex flex-wrap items-center gap-2 tabular-nums">
                <div
                  class={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-black",
                    secondsLeft() <= 6
                      ? "animate-pulse border-rose-500 bg-rose-500/15 text-rose-500"
                      : "border-sub/20 bg-sub-alt/30 text-text",
                  )}
                >
                  {secondsLeft()}s
                </div>
                <div
                  class={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-black",
                    liveWpm() < PASSING_WPM
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-600"
                      : "border-main/40 bg-main/10 text-main",
                  )}
                >
                  {liveWpm()} WPM
                </div>
                <div
                  class={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-black",
                    liveScore() < PASSING_SCORE
                      ? "border-rose-500/50 bg-rose-500/10 text-rose-500"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600",
                  )}
                >
                  {liveScore()}/1000 ({liveAcc()}%)
                </div>
              </div>

              {/* Audio & Text Size */}
              <div class="flex items-center gap-2">
                <div class="flex items-center gap-2 rounded-xl border border-sub/15 bg-sub-alt/30 px-2.5 py-1.5">
                  <button
                    aria-label={muted() ? "Ovozni yoqish" : "Ovozni o'chirish"}
                    type="button"
                    onClick={() => setMuted(!muted())}
                    class="grid h-7 w-7 place-items-center rounded-lg bg-main/15 text-xs text-main"
                  >
                    <Fa icon={muted() ? "fa-volume-mute" : "fa-volume-up"} />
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
                    class="h-1.5 w-14 cursor-pointer accent-main"
                  />
                </div>

                <div class="flex items-center rounded-xl border border-sub/15 bg-sub-alt/30 p-0.5 text-[11px] font-bold">
                  <For
                    each={[
                      { id: "sm" as const, label: "A-" },
                      { id: "md" as const, label: "A" },
                      { id: "lg" as const, label: "A+" },
                    ]}
                  >
                    {(sz) => (
                      <button
                        type="button"
                        onClick={() => setTextScale(sz.id)}
                        class={cn(
                          "rounded-lg px-2.5 py-1",
                          textScale() === sz.id
                            ? "bg-main text-bg"
                            : "bg-transparent! text-sub hover:text-text",
                        )}
                      >
                        {sz.label}
                      </button>
                    )}
                  </For>
                </div>
              </div>
            </div>
          </header>

          {/* Clean Orange Stage Timer Bar */}
          <div class="h-1 w-full bg-sub/10">
            <div
              class="h-full bg-main transition-all duration-200"
              style={{
                width: `${(secondsLeft() / stageDuration()) * 100}%`,
              }}
            ></div>
          </div>

          {/* STAGE INTERMISSION (Stage 1 -> Stage 2) OR FLUID MONKEYTYPE-STYLE ARENA */}
          <Show
            when={!stageIntermission()}
            fallback={
              <div class="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-6 px-6 text-center">
                <div class="inline-flex items-center gap-2 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-4 py-1.5 text-xs font-black text-emerald-600 uppercase">
                  <Fa icon="fa-check" />
                  <span>1-Bosqich Yakunlandi</span>
                </div>
                <h2 class="text-3xl font-black text-text">
                  2-Bosqichga Tayyormisiz?
                </h2>
                <Show when={stage1Summary()}>
                  {(s1) => (
                    <div class="grid w-full grid-cols-2 gap-3">
                      <div class="rounded-2xl border border-sub/15 bg-sub-alt/30 p-4">
                        <div class="text-xs font-bold text-sub">1-Bosqich WPM</div>
                        <div class="mt-1 text-3xl font-black text-main tabular-nums">
                          {s1().wpm}
                        </div>
                      </div>
                      <div class="rounded-2xl border border-sub/15 bg-sub-alt/30 p-4">
                        <div class="text-xs font-bold text-sub">Aniqlik</div>
                        <div class="mt-1 text-3xl font-black text-emerald-600 tabular-nums">
                          {s1().acc}%
                        </div>
                      </div>
                    </div>
                  )}
                </Show>
                <p class="text-sm text-sub">
                  Endi rasmiy tinish belgili 35 soniyalik yakuniy matnni tering.
                </p>
                <button
                  type="button"
                  onClick={() => initStage(2)}
                  class="flex w-full items-center justify-center gap-2 rounded-2xl bg-main px-8 py-4 text-base font-black text-bg shadow-lg shadow-main/25 transition-opacity hover:opacity-90"
                >
                  <Fa icon="fa-play" />
                  <span>2-Bosqichni Boshlash →</span>
                </button>
              </div>
            }
          >
            {/* OPEN BORDERLESS TYPEX WORD TAPE (ZERO CLUNKY BOXES) */}
            <main
              onClick={() => examInputRef?.focus()}
              class="relative mx-auto flex w-full max-w-4xl flex-1 cursor-text flex-col items-center justify-center px-6 py-10"
            >
              <input
                ref={(el) => {
                  examInputRef = el;
                }}
                aria-label="Imtihon yozish maydoni"
                type="text"
                value={typed()}
                onInput={(e) => handleExamInput(e.currentTarget.value)}
                onPaste={(e) => e.preventDefault()}
                onCopy={(e) => e.preventDefault()}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
                class="pointer-events-none absolute inset-0 h-full w-full opacity-0"
              />

              <div class="mb-5 flex items-center gap-2 text-xs font-bold tracking-wider text-main uppercase">
                <Fa icon="fa-layer-group" />
                <span>
                  {examStage() === 1
                    ? "1-Bosqich: Tezkor so'zlar (25s)"
                    : "2-Bosqich: Rasmiy matn (35s)"}
                </span>
                <Show when={!inputFocused() && typed().length === 0}>
                  <span class="ml-2 rounded-full bg-main px-3 py-0.5 text-[11px] font-black text-bg normal-case">
                    Yozishni boshlang
                  </span>
                </Show>
              </div>

              {/* Clean 3-Line Gliding Word Window (Zero Clipped Letters at Bottom) */}
              <div
                class="relative h-[8.5rem] w-full overflow-hidden sm:h-[9.5rem]"
                style={{
                  "mask-image":
                    "linear-gradient(to bottom, black 78%, transparent 100%)",
                  "-webkit-mask-image":
                    "linear-gradient(to bottom, black 78%, transparent 100%)",
                }}
              >
                <div
                  ref={(el) => {
                    wordsInnerRef = el;
                  }}
                  style={{
                    transform: `translateY(-${wordsScrollTop()}px)`,
                  }}
                  class={cn(
                    "flex flex-wrap font-mono tracking-normal transition-transform duration-150 select-none",
                    examFontClass(),
                  )}
                >
                  <For each={wordTokens()}>
                    {(tok) => (
                      <span class="mr-[0.45em] inline-flex">
                        <For each={tok.word.split("")}>
                          {(char, localIdx) => {
                            const gIdx = () => tok.start + localIdx();
                            const state = () => {
                              const cur = typed();
                              const idx = gIdx();
                              if (idx < cur.length) {
                                return cur[idx] === char ? "correct" : "wrong";
                              }
                              if (idx === cur.length) return "current";
                              return "pending";
                            };
                            return (
                              <span
                                data-char-idx={gIdx()}
                                class={cn(
                                  "relative inline-block transition-colors duration-75",
                                  state() === "correct" && "text-text",
                                  state() === "wrong" &&
                                    "text-rose-500 underline decoration-rose-500/80 decoration-2",
                                  state() === "current" && "text-sub/60",
                                  state() === "pending" && "text-sub/45",
                                )}
                              >
                                <Show when={state() === "current"}>
                                  <span
                                    aria-hidden="true"
                                    class="pointer-events-none absolute top-[12%] -left-[1.5px] h-[76%] w-[2.5px] rounded-full bg-main"
                                  ></span>
                                </Show>
                                {char}
                              </span>
                            );
                          }}
                        </For>
                        <Show when={tok.hasSpaceAfter}>
                          {(() => {
                            const spaceIdx = tok.start + tok.word.length;
                            const spState = () => {
                              const cur = typed();
                              if (spaceIdx < cur.length) {
                                return cur[spaceIdx] === " "
                                  ? "correct"
                                  : "wrong";
                              }
                              if (spaceIdx === cur.length) return "current";
                              return "pending";
                            };
                            return (
                              <span
                                data-char-idx={spaceIdx}
                                class={cn(
                                  "relative inline-block min-w-[0.22em]",
                                  spState() === "wrong" && "text-rose-500",
                                )}
                              >
                                <Show when={spState() === "current"}>
                                  <span
                                    aria-hidden="true"
                                    class="pointer-events-none absolute top-[12%] -left-[1.5px] h-[76%] w-[2.5px] rounded-full bg-main"
                                  ></span>
                                </Show>
                              </span>
                            );
                          })()}
                        </Show>
                      </span>
                    )}
                  </For>
                </div>
              </div>

              <div class="mt-8 flex items-center gap-6 text-xs font-bold text-sub tabular-nums">
                <span>To&apos;g&apos;ri: {combinedTotals().correct}</span>
                <span class="text-rose-500">
                  Xato: {combinedTotals().errors}
                </span>
                <span>Minimal talab: 55+ WPM &amp; 940+ ball (94%)</span>
              </div>
            </main>
          </Show>
        </div>
      </Show>
    </Page>
  );
}
