// oxlint-disable react/no-unknown-property
import type { CertificateInfo } from "@typeuz/contracts/public";
import { createQuery } from "@tanstack/solid-query";
import {
  For,
  JSXElement,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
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
import {
  CertificateCard,
  downloadCertificatePng,
  getVerifyUrl,
} from "./CertificateCard";

const EXAM_DURATION_SEC = 60;
const PASSING_SCORE = 900; // 900 / 1000 = 90.0%
const PASSING_WPM = 30; // Minimum 30 WPM required

type ExamLineSlice = {
  text: string;
  start: number;
  end: number;
};

function buildExamLines(fullText: string, maxChars = 54): ExamLineSlice[] {
  const words = fullText.split(" ");
  const lines: ExamLineSlice[] = [];
  let lineText = "";
  let lineStart = 0;

  for (const rawWord of words) {
    const word = rawWord ?? "";
    const candidate = lineText ? `${lineText} ${word}` : word;
    if (candidate.length > maxChars && lineText.length > 0) {
      const sliceStr = `${lineText} `;
      lines.push({
        text: sliceStr,
        start: lineStart,
        end: lineStart + sliceStr.length,
      });
      lineStart += sliceStr.length;
      lineText = word;
    } else {
      lineText = candidate;
    }
  }
  if (lineText.length > 0) {
    lines.push({
      text: lineText,
      start: lineStart,
      end: lineStart + lineText.length,
    });
  }
  return lines;
}

export function CertificatesPage(): JSXElement {
  const [tab, setTab] = createSignal<"exam" | "list" | "verify">("exam");
  const [candidateName, setCandidateName] = createSignal(
    localStorage.getItem("guest_name") ?? "",
  );
  const [examLang, setExamLang] = createSignal<AcademyLanguage>("uzbek");

  // Exam Studio state
  const [examActive, setExamActive] = createSignal(false);
  const [examText, setExamText] = createSignal("");
  const [typed, setTyped] = createSignal("");
  const [examStartedAt, setExamStartedAt] = createSignal<number | null>(null);
  const [secondsLeft, setSecondsLeft] = createSignal(EXAM_DURATION_SEC);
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

  // Audio & UI scale
  const [muted, setMuted] = createSignal(false);
  const [volume, setVolume] = createSignal(0.75);
  const [textScale, setTextScale] = createSignal<"sm" | "md" | "lg">("md");
  const [shakeActive, setShakeActive] = createSignal(false);
  const [inputFocused, setInputFocused] = createSignal(false);

  // Issued certificates view
  const [activeCert, setActiveCert] = createSignal<CertificateInfo | null>(
    null,
  );
  const [verifyCodeInput, setVerifyCodeInput] = createSignal("");

  let examInputRef: HTMLInputElement | undefined;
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

  createEffect(() => {
    const start = examStartedAt();
    if (!examActive() || start === null) return;
    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      const rem = Math.max(0, EXAM_DURATION_SEC - elapsed);
      setSecondsLeft(rem);
      if (rem <= 0) {
        window.clearInterval(interval);
        void finishExam();
      }
    }, 200);
    onCleanup(() => window.clearInterval(interval));
  });

  const examLines = createMemo(() => buildExamLines(examText(), 52));

  // Sliding 3-line window centered on cursor (just like Monkeytype main typing test)
  const visibleThreeLines = createMemo(() => {
    const lines = examLines();
    const pos = typed().length;
    let activeLineIdx = lines.findIndex((ln) => pos < ln.end);
    if (activeLineIdx === -1) activeLineIdx = Math.max(0, lines.length - 1);
    const startIdx = Math.max(0, activeLineIdx - 1);
    return lines.slice(startIdx, startIdx + 3);
  });

  const liveScore = () => {
    const total = totalKeys();
    if (total === 0) return 1000;
    return Math.round((correctKeys() / total) * 1000);
  };

  const liveAcc = () => {
    const total = totalKeys();
    if (total === 0) return 100;
    return Math.round((correctKeys() / total) * 1000) / 10;
  };

  const liveWpm = () => {
    const start = examStartedAt();
    if (start === null) return 0;
    const elapsedMin = Math.max((Date.now() - start) / 60_000, 1 / 60);
    return Math.round(correctKeys() / 5 / elapsedMin);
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

    setExamText(pickExamText(examLang()));
    setTyped("");
    setExamStartedAt(null);
    setSecondsLeft(EXAM_DURATION_SEC);
    setTotalKeys(0);
    setCorrectKeys(0);
    setErrorKeys(0);
    setExamFailResult(null);
    setShakeActive(false);
    setExamActive(true);
    window.setTimeout(() => {
      if (examInputRef) {
        examInputRef.value = "";
        examInputRef.focus();
      }
    }, 60);
  };

  const triggerShake = () => {
    window.clearTimeout(shakeTimeout);
    setShakeActive(false);
    window.requestAnimationFrame(() => setShakeActive(true));
    shakeTimeout = window.setTimeout(() => setShakeActive(false), 360);
  };

  const handleExamInput = (rawValue: string) => {
    if (!examActive() || submittingExam()) return;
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

    if (clipped.length >= text.length) {
      void finishExam();
    }
  };

  const finishExam = async () => {
    if (!examActive() || submittingExam()) return;

    const total = totalKeys();
    const correct = correctKeys();
    const incorrect = errorKeys();
    const elapsedSec = Math.max(
      1,
      examStartedAt() !== null
        ? Math.round((Date.now() - (examStartedAt() ?? Date.now())) / 1000)
        : 0,
    );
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

    if (elapsedSec < 55 || total < 25) {
      playFailTone(effVol);
      setExamFailResult({
        score,
        acc,
        wpm,
        correct,
        total,
        reason: "Imtihon to'liq 60 soniya davomida topshirilishi shart.",
      });
      return;
    }

    // Check BOTH >= 900 score AND >= 30 WPM locally first, or submit to server to record attempt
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
          "Sertifikat shartlari bajarilmadi (30+ WPM va 900+ ball)";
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
            ? `Ball yetarli emas: ${score}/1000 (Min 900/1000).`
            : wpm < PASSING_WPM
              ? `Tezlik yetarli emas: ${wpm} WPM (Min 30 WPM).`
              : "Server bilan ulanishda xatolik",
      });
    } finally {
      setSubmittingExam(false);
    }
  };

  const exitExam = () => {
    setExamActive(false);
  };

  const examFontClass = () => {
    if (textScale() === "sm") return "text-xl sm:text-2xl";
    if (textScale() === "lg") return "text-3xl sm:text-4xl";
    return "text-2xl sm:text-3xl";
  };

  return (
    <Page id="certificates">
      {/* OFFICIAL MINIMALIST EXECUTIVE CREDENTIAL CENTER (NO RAINBOW CLUTTER / NO TEXT WALLS) */}
      <Show when={!examActive()}>
        <div class="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-16">
          {/* Disciplined Deep Navy Header */}
          <div class="flex flex-col justify-between gap-5 rounded-3xl border border-slate-800 bg-[#090e1b] p-6 text-white shadow-2xl sm:p-8 lg:flex-row lg:items-center">
            <div>
              <div class="mb-2 inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-800/70 px-3 py-1 text-[10px] font-black tracking-wider text-slate-300 uppercase">
                <Fa icon="fa-award" class="text-blue-400" />
                <span>TypeX · Rasmiy Attestatsiya</span>
              </div>
              <h1 class="text-2xl font-black tracking-tight text-white sm:text-3xl">
                Rasmiy WPM Sertifikat Imtihoni
              </h1>
            </div>

            <div class="inline-flex rounded-xl border border-white/10 bg-black/40 p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setTab("exam")}
                class={cn(
                  "flex items-center gap-2 rounded-lg px-4 py-2 transition-all",
                  tab() === "exam"
                    ? "bg-blue-600 font-black text-white"
                    : "bg-transparent! text-slate-300 hover:text-white",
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
                    ? "bg-blue-600 font-black text-white"
                    : "bg-transparent! text-slate-300 hover:text-white",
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
                    ? "bg-blue-600 font-black text-white"
                    : "bg-transparent! text-slate-300 hover:text-white",
                )}
              >
                <Fa icon="fa-shield-alt" />
                <span>Tekshiruv</span>
              </button>
            </div>
          </div>

          {/* TAB 1: CONCISE EXAM LAUNCHER */}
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

            {/* Concise 4-Metric Criteria Strip (No Bloated Text Paragraphs) */}
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div class="rounded-2xl border border-sub/15 bg-bg p-4 text-center shadow-xs">
                <div class="text-lg font-black text-blue-600">30+ WPM</div>
                <div class="mt-0.5 text-[11px] font-semibold text-sub">
                  Minimal tezlik
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg p-4 text-center shadow-xs">
                <div class="text-lg font-black text-emerald-600">900+ / 1000</div>
                <div class="mt-0.5 text-[11px] font-semibold text-sub">
                  Minimal ball (90%)
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg p-4 text-center shadow-xs">
                <div class="text-lg font-black text-text">60 soniya</div>
                <div class="mt-0.5 text-[11px] font-semibold text-sub">
                  Imtihon vaqti
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg p-4 text-center shadow-xs">
                <div class="text-lg font-black text-text">QR Kodli</div>
                <div class="mt-0.5 text-[11px] font-semibold text-sub">
                  Rasmiy tasdiq
                </div>
              </div>
            </div>

            {/* Clean Candidate Enrollment Card */}
            <form
              onSubmit={(e) => void startExam(e)}
              class="flex flex-col gap-5 rounded-3xl border border-sub/15 bg-bg p-6 shadow-xl sm:p-8"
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
                    class="w-full rounded-xl border border-sub/25 bg-sub-alt/20 px-4 py-3 text-sm font-bold text-text outline-none focus:border-blue-600 focus:bg-bg"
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
                              ? "border-blue-600 bg-blue-600 text-white"
                              : "border-sub/20 bg-sub-alt/20 text-text hover:border-blue-500/40",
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
                class="flex w-full items-center justify-center gap-3 rounded-2xl bg-blue-600 px-6 py-4 text-sm font-black text-white shadow-lg shadow-blue-600/20 transition-colors hover:bg-blue-500"
              >
                <Fa icon="fa-play" />
                <span>60 Soniyalik Rasmiy Imtihonni Boshlash</span>
              </button>
            </form>
          </Show>

          {/* TAB 2: MY CERTIFICATES */}
          <Show when={tab() === "list"}>
            <Show
              when={activeCert()}
              fallback={
                <div class="flex flex-col items-center gap-4 rounded-3xl border border-sub/15 bg-bg p-10 text-center shadow-sm">
                  <Fa icon="fa-certificate" class="text-4xl text-blue-600" />
                  <h2 class="text-lg font-black text-text">
                    Hali sertifikatingiz yo&apos;q
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab("exam")}
                    class="rounded-xl bg-blue-600 px-6 py-2.5 text-xs font-black text-white"
                  >
                    Imtihonga o&apos;tish →
                  </button>
                </div>
              }
            >
              {(cert) => (
                <div class="flex flex-col gap-5">
                  <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sub/15 bg-bg px-5 py-3.5 shadow-sm">
                    <div class="font-mono text-xs font-black text-blue-600">
                      {cert().id}
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void downloadCertificatePng(cert())}
                        class="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-black text-white"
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
                                ? "border-blue-600 bg-blue-500/10"
                                : "border-sub/15 bg-bg hover:border-blue-500/40",
                            )}
                          >
                            <div class="flex items-center justify-between text-xs font-black">
                              <span class="font-mono text-blue-600">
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
              class="mx-auto flex w-full max-w-lg flex-col gap-4 rounded-3xl border border-sub/15 bg-bg p-8 text-center shadow-lg"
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
                  class="flex-1 rounded-xl border border-sub/25 bg-sub-alt/20 px-4 py-3 font-mono text-sm text-text outline-none focus:border-blue-600"
                />
                <button
                  type="submit"
                  class="rounded-xl bg-blue-600 px-6 py-3 text-sm font-black text-white"
                >
                  Tekshirish
                </button>
              </div>
            </form>
          </Show>
        </div>
      </Show>

      {/* ================================================================= */}
      {/* FULLSCREEN TYPING-STYLE 3-LINE CENTERED EXAM ARENA                */}
      {/* ================================================================= */}
      <Show when={examActive()}>
        <div
          class={cn(
            "fixed inset-0 z-[150] flex flex-col bg-bg text-text transition-colors duration-150",
            shakeActive() && "ring-8 ring-inset ring-rose-500/45",
          )}
        >
          {/* Minimalist Executive Header */}
          <header class="border-b border-sub/15 bg-bg/95 px-4 py-3 sm:px-8">
            <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  onClick={exitExam}
                  class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-sub-alt/30 px-3.5 py-2 text-xs font-bold text-sub hover:border-rose-500 hover:text-rose-500"
                >
                  <Fa icon="fa-times" />
                  <span>Chiqish</span>
                </button>
                <span class="text-xs font-black tracking-wide text-text uppercase">
                  {candidateName()}
                </span>
              </div>

              {/* Clean Live Threshold Gauges: Timer, Score>=900, WPM>=30 */}
              <div class="flex flex-wrap items-center gap-2 tabular-nums">
                <div
                  class={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-black",
                    secondsLeft() <= 10
                      ? "animate-pulse border-rose-500 bg-rose-500/15 text-rose-500"
                      : "border-slate-300 bg-slate-100 text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white",
                  )}
                >
                  ⏱ {secondsLeft()}s
                </div>
                <div
                  class={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-black",
                    liveWpm() < PASSING_WPM
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-600"
                      : "border-blue-500/40 bg-blue-500/10 text-blue-600",
                  )}
                >
                  {liveWpm()} WPM{" "}
                  <span class="opacity-65">(min {PASSING_WPM})</span>
                </div>
                <div
                  class={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-black",
                    liveScore() < PASSING_SCORE
                      ? "border-rose-500/50 bg-rose-500/10 text-rose-500"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-600",
                  )}
                >
                  {liveScore()} / 1000{" "}
                  <span class="opacity-65">({liveAcc()}%)</span>
                </div>
              </div>

              {/* Audio & Text Size */}
              <div class="flex items-center gap-2">
                <div class="flex items-center gap-2 rounded-xl border border-sub/15 bg-sub-alt/30 px-2.5 py-1.5">
                  <button
                    aria-label={muted() ? "Ovozni yoqish" : "Ovozni o'chirish"}
                    type="button"
                    onClick={() => setMuted(!muted())}
                    class="grid h-7 w-7 place-items-center rounded-lg bg-blue-500/15 text-xs text-blue-600"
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
                    class="h-1.5 w-16 cursor-pointer accent-blue-600"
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
                            ? "bg-blue-600 text-white"
                            : "text-sub hover:text-text",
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

          {/* Timer Bar */}
          <div class="h-1 w-full bg-sub/15">
            <div
              class="h-full bg-blue-600 transition-all duration-200"
              style={{ width: `${(secondsLeft() / EXAM_DURATION_SEC) * 100}%` }}
            ></div>
          </div>

          {/* CENTERED 3-LINE SMOOTH-SCROLLING MONKEYTYPE-STYLE EXAM TAPE */}
          <main
            onClick={() => examInputRef?.focus()}
            class={cn(
              "relative mx-auto flex w-full max-w-4xl flex-1 cursor-text flex-col items-center justify-center px-6 py-10 transition-transform",
              shakeActive() && "typex-error-shake",
            )}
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

            <Show when={!inputFocused() && typed().length === 0}>
              <div class="mb-6 rounded-full bg-blue-600 px-4 py-1.5 text-xs font-black text-white shadow-sm">
                Yozishni boshlang — 60s taymer avtomatik ketadi
              </div>
            </Show>

            {/* Centered 3 Lines Only — Never Intimidating Text Wall */}
            <div
              class={cn(
                "flex w-full flex-col gap-3 font-mono tracking-wide select-none",
                examFontClass(),
              )}
            >
              <For each={visibleThreeLines()}>
                {(line) => (
                  <div class="whitespace-pre-wrap text-left leading-relaxed">
                    <For each={line.text.split("")}>
                      {(char, localIdx) => {
                        const globalIdx = () => line.start + localIdx();
                        const state = () => {
                          const cur = typed();
                          const g = globalIdx();
                          if (g < cur.length) {
                            return cur[g] === char ? "correct" : "wrong";
                          }
                          if (g === cur.length) return "current";
                          return "pending";
                        };
                        return (
                          <span
                            class={cn(
                              "rounded px-[1px] transition-colors",
                              state() === "correct" && "text-text",
                              state() === "wrong" &&
                                "bg-rose-600 font-bold text-white",
                              state() === "current" &&
                                "border-l-2 border-blue-600 bg-blue-500/15 font-bold text-blue-600",
                              state() === "pending" && "text-sub/40",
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
                )}
              </For>
            </div>

            <div class="mt-10 flex items-center gap-6 text-xs font-bold text-sub tabular-nums">
              <span>To&apos;g&apos;ri: {correctKeys()}</span>
              <span class="text-rose-500">Xato: {errorKeys()}</span>
              <span>Shart: 30+ WPM &amp; 900+ ball</span>
            </div>
          </main>
        </div>
      </Show>
    </Page>
  );
}
