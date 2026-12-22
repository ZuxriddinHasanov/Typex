// oxlint-disable react/no-unknown-property
import type { CertificateInfo } from "@typeuz/contracts/public";
import { createQuery } from "@tanstack/solid-query";
import { For, JSXElement, Show, createEffect, createSignal, onCleanup } from "solid-js";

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

const TIER_LADDER = [
  {
    name: "Standard",
    range: "< 45 WPM",
    badge: "border-slate-400/35 bg-slate-500/15 text-slate-500",
  },
  {
    name: "Intermediate",
    range: "45+ WPM",
    badge: "border-blue-500/35 bg-blue-500/15 text-blue-500",
  },
  {
    name: "Advanced",
    range: "70+ WPM",
    badge: "border-violet-500/35 bg-violet-500/15 text-violet-500",
  },
  {
    name: "Professional",
    range: "90+ WPM",
    badge: "border-emerald-500/35 bg-emerald-500/15 text-emerald-500",
  },
  {
    name: "Grandmaster",
    range: "110+ WPM",
    badge: "border-amber-500/40 bg-amber-500/15 text-amber-500",
  },
];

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

  // Audio & visual feedback controls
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

  // Countdown tick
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
      showErrorNotification(
        "Sertifikatga yoziladigan to'liq ism-familiyangizni kiriting",
      );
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
        // Proceed cleanly; submit check will report if network failed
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
        reason:
          "Imtihon to'liq 60 soniya davomida va kamida 25 ta belgi yozilgandagina qabul qilinadi.",
      });
      return;
    }

    if (score < PASSING_SCORE) {
      playFailTone(effVol);
      setExamFailResult({
        score,
        acc,
        wpm,
        correct,
        total,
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
          `Tabriklaymiz! ${score}/1000 ball bilan sertifikat berildi: ${res.body.data.id}`,
        );
        void certsQuery.refetch();
      } else {
        const msg =
          (res.body as { message?: string } | undefined)?.message ??
          "Sertifikatni saqlashda xatolik";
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
        reason: "Server bilan ulanishda xatolik yuz berdi",
      });
    } finally {
      setSubmittingExam(false);
    }
  };

  const exitExam = () => {
    setExamActive(false);
  };

  const examFontClass = () => {
    if (textScale() === "sm") return "text-lg sm:text-xl leading-relaxed";
    if (textScale() === "lg") return "text-2xl sm:text-3xl leading-loose";
    return "text-xl sm:text-2xl leading-relaxed";
  };

  return (
    <Page id="certificates">
      {/* PRESTIGIOUS MULTI-COLOR ACCREDITATION PORTAL */}
      <Show when={!examActive()}>
        <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-16">
          {/* Obsidian & Sapphire Royal Accreditation Header */}
          <div class="relative overflow-hidden rounded-3xl border border-blue-500/20 bg-gradient-to-br from-[#090e1c] via-[#101c3a] to-[#0f172a] p-6 text-white shadow-2xl sm:p-8">
            <div class="pointer-events-none absolute -top-24 -left-16 h-64 w-64 rounded-full bg-blue-600/20 blur-3xl"></div>
            <div class="pointer-events-none absolute -bottom-24 right-10 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl"></div>

            <div class="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
              <div class="max-w-2xl">
                <div class="mb-3 inline-flex items-center gap-2 rounded-full border border-blue-400/35 bg-blue-500/15 px-3.5 py-1 text-[11px] font-black tracking-wider text-blue-300 uppercase">
                  <Fa icon="fa-award" />
                  <span>TypeX · Rasmiy Attestatsiya Markazi</span>
                </div>
                <h1 class="text-2xl font-black tracking-tight text-white sm:text-4xl">
                  Xalqaro standartdagi WPM Malaka Sertifikati
                </h1>
                <p class="mt-2 text-sm leading-relaxed text-slate-300">
                  Sertifikat olish uchun{" "}
                  <strong class="text-cyan-300">
                    60 soniyalik nazorat imtihonidan
                  </strong>{" "}
                  kamida{" "}
                  <strong class="text-emerald-300">
                    900 / 1000 ball (90.0% aniqlik)
                  </strong>{" "}
                  to&apos;plashingiz shart. WPM tezligi chegaralanmagan — haqiqiy
                  natijangiz QR-kodli hujjatga muhrlanadi.
                </p>
              </div>

              {/* Navigation Tabs (Sapphire / Indigo / Emerald) */}
              <div class="inline-flex flex-wrap gap-1.5 rounded-2xl border border-white/15 bg-black/35 p-1.5 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => setTab("exam")}
                  class={cn(
                    "flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition-all",
                    tab() === "exam"
                      ? "bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/30"
                      : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                  )}
                >
                  <Fa icon="fa-keyboard" />
                  <span>Imtihon topshirish</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("list")}
                  class={cn(
                    "flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition-all",
                    tab() === "list"
                      ? "bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/25"
                      : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                  )}
                >
                  <Fa icon="fa-certificate" />
                  <span>
                    Sertifikatlarim ({certsQuery.data?.length ?? 0})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setTab("verify")}
                  class={cn(
                    "flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-black transition-all",
                    tab() === "verify"
                      ? "bg-gradient-to-r from-violet-600 to-purple-600 text-white shadow-lg shadow-violet-500/25"
                      : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                  )}
                >
                  <Fa icon="fa-shield-alt" />
                  <span>HR Tekshiruv</span>
                </button>
              </div>
            </div>

            {/* Credential Tiers Bar */}
            <div class="relative z-10 mt-6 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
              <span class="mr-1 text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                Malaka darajalari:
              </span>
              <For each={TIER_LADDER}>
                {(tier) => (
                  <span
                    class={cn(
                      "inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold",
                      tier.badge,
                    )}
                  >
                    <span>{tier.name}</span>
                    <span class="opacity-70">· {tier.range}</span>
                  </span>
                )}
              </For>
            </div>
          </div>

          {/* TAB 1: OFFICIAL EXAM START & RULES */}
          <Show when={tab() === "exam"}>
            <Show when={examFailResult()}>
              {(fail) => (
                <div class="flex flex-col justify-between gap-4 rounded-3xl border-2 border-rose-500/40 bg-rose-500/10 p-6 sm:flex-row sm:items-center">
                  <div class="flex items-start gap-4">
                    <div class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-600 text-xl text-white shadow-lg shadow-rose-500/30">
                      <Fa icon="fa-times-circle" />
                    </div>
                    <div>
                      <h2 class="text-lg font-black text-rose-500">
                        Imtihondan o&apos;ta olmadingiz
                      </h2>
                      <p class="mt-1 text-sm text-text">
                        {fail().reason ||
                          `Natijangiz: ${fail().score} / 1000 ball (${fail().acc}% aniqlik, ${fail().wpm} WPM). O'tish uchun kamida 900 / 1000 ball (90.0%) talab etiladi.`}
                      </p>
                      <div class="mt-2 flex flex-wrap gap-3 text-xs font-bold text-sub">
                        <span>To&apos;g&apos;ri harflar: {fail().correct}</span>
                        <span>·</span>
                        <span>Jami bosilgan: {fail().total}</span>
                        <span>·</span>
                        <span>Tezlik: {fail().wpm} WPM</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExamFailResult(null)}
                    class="shrink-0 rounded-xl bg-rose-600 px-5 py-2.5 text-xs font-black text-white"
                  >
                    Tushunarli
                  </button>
                </div>
              )}
            </Show>

            <div class="grid gap-6 lg:grid-cols-12">
              {/* Left: Rich Color-Coded Accreditation Checklist */}
              <div class="flex flex-col justify-between gap-5 rounded-3xl border border-sub/15 bg-bg/90 p-6 shadow-xl lg:col-span-5">
                <div>
                  <h2 class="text-lg font-black text-text">
                    Attestatsiya Mezonlari
                  </h2>
                  <p class="mt-1 text-xs text-sub">
                    Har bir hujjat quyidagi 3 bosqichli nazorat asosida
                    beriladi:
                  </p>

                  <div class="mt-5 space-y-3">
                    <div class="flex items-start gap-3.5 rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-4">
                      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-xs font-black text-white shadow-md shadow-indigo-500/25">
                        900+
                      </span>
                      <div>
                        <div class="text-xs font-black text-text">
                          O&apos;tish bali: 900 / 1000 (90.0%+ aniqlik)
                        </div>
                        <div class="mt-1 text-[11px] leading-relaxed text-sub">
                          Bosilgan harflardan kamida 90% to&apos;g&apos;ri
                          bo&apos;lishi shart, aks holda sertifikat rasmiylashtirilmaydi.
                        </div>
                      </div>
                    </div>

                    <div class="flex items-start gap-3.5 rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-xs font-black text-white shadow-md shadow-emerald-500/25">
                        WPM
                      </span>
                      <div>
                        <div class="text-xs font-black text-text">
                          Tezlik chegaralanmagan — real natija muhrlanadi
                        </div>
                        <div class="mt-1 text-[11px] leading-relaxed text-sub">
                          Oxirida nechchi WPM yozsangiz ham (35, 65 yoki 120 WPM)
                          haqiqiy tezlik va mos daraja yozib beriladi.
                        </div>
                      </div>
                    </div>

                    <div class="flex items-start gap-3.5 rounded-2xl border border-amber-500/20 bg-amber-500/5 p-4">
                      <span class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-500 to-orange-500 text-xs font-black text-white shadow-md shadow-amber-500/25">
                        60s
                      </span>
                      <div>
                        <div class="text-xs font-black text-text">
                          Yagona 60 soniyalik yopiq sessiya
                        </div>
                        <div class="mt-1 text-[11px] leading-relaxed text-sub">
                          Copy/Paste o&apos;chirilgan, xatoda tebranish va ovozli
                          ogohlantirish ishlaydi.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div class="rounded-2xl border border-cyan-500/25 bg-cyan-500/10 p-3.5 text-xs font-semibold text-text">
                  <Fa icon="fa-qrcode" class="mr-2 text-cyan-500" />
                  Unikal ID va{" "}
                  <span class="font-mono font-bold text-blue-500">
                    typex.uz/verify/...
                  </span>{" "}
                  QR-kodi bilan HR tekshiruvga tayyor.
                </div>
              </div>

              {/* Right: Sleek Multi-Color Candidate Enrollment Form */}
              <form
                onSubmit={(e) => void startExam(e)}
                class="flex flex-col justify-between gap-6 rounded-3xl border border-blue-500/20 bg-bg/95 p-6 shadow-xl sm:p-8 lg:col-span-7"
              >
                <div class="flex flex-col gap-5">
                  <div class="flex items-start justify-between gap-3 border-b border-sub/10 pb-4">
                    <div>
                      <span class="text-[11px] font-black tracking-wider text-blue-500 uppercase">
                        1-qadam · Nomzod ma&apos;lumotlari
                      </span>
                      <h2 class="mt-0.5 text-xl font-black text-text">
                        Sertifikat egasini kiriting
                      </h2>
                      <p class="mt-1 text-xs text-sub">
                        Bu ism-familiya rasmiy diplomatik hujjatga o&apos;zgarmas
                        bo&apos;lib yoziladi.
                      </p>
                    </div>
                    <div class="hidden h-11 w-11 shrink-0 place-items-center rounded-2xl bg-blue-500/15 text-lg text-blue-500 sm:grid">
                      <Fa icon="fa-user-check" />
                    </div>
                  </div>

                  <div>
                    <label class="mb-2 block text-xs font-black tracking-wide text-sub uppercase">
                      To&apos;liq Ism va Familiya (Sertifikat uchun) *
                    </label>
                    <div class="relative flex items-center">
                      <span class="pointer-events-none absolute left-4 text-sm text-blue-500">
                        <Fa icon="fa-id-card" />
                      </span>
                      <input
                        aria-label="To'liq ism va familiya"
                        required
                        minLength={2}
                        maxLength={60}
                        value={candidateName()}
                        onInput={(e) => setCandidateName(e.currentTarget.value)}
                        placeholder="Masalan: Zuxriddin Hasanov"
                        class="w-full rounded-2xl border-2 border-sub/20 bg-sub-alt/25 py-3.5 pr-4 pl-11 text-base font-bold text-text outline-none transition-all focus:border-blue-500 focus:bg-bg focus:ring-4 focus:ring-blue-500/15"
                      />
                    </div>
                  </div>

                  <div>
                    <label class="mb-2 block text-xs font-black tracking-wide text-sub uppercase">
                      Imtihon Tilini Tanlang
                    </label>
                    <div class="grid grid-cols-3 gap-2.5">
                      <For
                        each={[
                          { id: "uzbek" as const, label: "O'zbekcha", tag: "Lotin" },
                          { id: "english" as const, label: "English", tag: "QWERTY" },
                          { id: "russian" as const, label: "Русский", tag: "ЙЦУКЕН" },
                        ]}
                      >
                        {(l) => (
                          <button
                            type="button"
                            onClick={() => setExamLang(l.id)}
                            class={cn(
                              "flex flex-col items-center rounded-2xl border-2 py-3 text-center transition-all",
                              examLang() === l.id
                                ? "border-blue-500 bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/25"
                                : "border-sub/20 bg-sub-alt/20 text-text hover:border-blue-500/40",
                            )}
                          >
                            <span class="text-xs font-black sm:text-sm">
                              {l.label}
                            </span>
                            <span
                              class={cn(
                                "mt-0.5 text-[10px] font-semibold",
                                examLang() === l.id
                                  ? "text-blue-100"
                                  : "text-sub",
                              )}
                            >
                              {l.tag}
                            </span>
                          </button>
                        )}
                      </For>
                    </div>
                  </div>
                </div>

                <div class="border-t border-sub/10 pt-5">
                  <button
                    type="submit"
                    class="flex w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-500 px-6 py-4 text-base font-black text-white shadow-xl shadow-blue-600/25 transition-all hover:scale-[1.01] hover:opacity-95"
                  >
                    <Fa icon="fa-play" />
                    <span>60 Soniyalik Rasmiy Imtihonni Boshlash</span>
                  </button>
                </div>
              </form>
            </div>
          </Show>

          {/* TAB 2: MY CERTIFICATES */}
          <Show when={tab() === "list"}>
            <Show
              when={activeCert()}
              fallback={
                <div class="flex flex-col items-center gap-4 rounded-3xl border border-sub/15 bg-bg/90 p-10 text-center shadow-lg">
                  <div class="grid h-16 w-16 place-items-center rounded-2xl bg-emerald-500/15 text-3xl text-emerald-500">
                    <Fa icon="fa-certificate" />
                  </div>
                  <h2 class="text-xl font-black text-text">
                    Hali sertifikatingiz mavjud emas
                  </h2>
                  <p class="max-w-md text-xs leading-relaxed text-sub">
                    Birinchi tab orqali 60 soniyalik rasmiy imtihonni 900+ ball
                    (90%+ aniqlik) bilan topshirsangiz, sertifikatingiz shu
                    yerda paydo bo&apos;ladi.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab("exam")}
                    class="rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-3 text-xs font-black text-white shadow-md"
                  >
                    Imtihonga o&apos;tish →
                  </button>
                </div>
              }
            >
              {(cert) => (
                <div class="flex flex-col gap-5">
                  <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-500/20 bg-bg/90 px-5 py-3.5 shadow-sm">
                    <div class="text-xs font-bold text-text">
                      Faol sertifikat:{" "}
                      <span class="font-mono text-blue-500">{cert().id}</span>
                    </div>
                    <div class="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void downloadCertificatePng(cert())}
                        class="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2 text-xs font-black text-white hover:opacity-90"
                      >
                        <Fa icon="fa-download" />
                        <span>PNG yuklab olish</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-bold text-text hover:border-blue-500"
                      >
                        <Fa icon="fa-print" />
                        <span>Chop etish / PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            getVerifyUrl(cert().id),
                          );
                          showSuccessNotification(
                            "Tekshirish havolasi nusxalandi!",
                          );
                        }}
                        class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-bold text-text hover:border-blue-500"
                      >
                        <Fa icon="fa-copy" />
                        <span>Havolani nusxalash</span>
                      </button>
                    </div>
                  </div>

                  <CertificateCard cert={cert()} />

                  <Show when={(certsQuery.data ?? []).length > 1}>
                    <div class="rounded-3xl border border-sub/15 bg-bg/90 p-6 shadow-md">
                      <h3 class="mb-4 text-sm font-black text-text">
                        Barcha sertifikatlaringiz ({certsQuery.data?.length})
                      </h3>
                      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <For each={certsQuery.data}>
                          {(item) => (
                            <button
                              type="button"
                              onClick={() => setActiveCert(item)}
                              class={cn(
                                "flex flex-col gap-1.5 rounded-2xl border p-4 text-left transition-all",
                                activeCert()?.id === item.id
                                  ? "border-blue-500 bg-blue-500/10"
                                  : "border-sub/15 bg-sub-alt/20 hover:border-blue-500/40",
                              )}
                            >
                              <div class="flex items-center justify-between">
                                <span class="font-mono text-xs font-black text-blue-500">
                                  {item.id}
                                </span>
                                <span class="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                                  {item.tier ?? "Verified"}
                                </span>
                              </div>
                              <div class="truncate text-sm font-black text-text">
                                {item.recipientName}
                              </div>
                              <div class="flex items-center justify-between text-xs text-sub tabular-nums">
                                <span>
                                  <b class="text-text">
                                    {Math.round(item.wpm)} WPM
                                  </b>{" "}
                                  · {item.score ?? Math.round(item.acc * 10)}
                                  /1000
                                </span>
                                <span>
                                  {new Date(item.issuedAt).toLocaleDateString(
                                    "uz-UZ",
                                  )}
                                </span>
                              </div>
                            </button>
                          )}
                        </For>
                      </div>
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
              class="mx-auto flex w-full max-w-xl flex-col gap-4 rounded-3xl border border-violet-500/20 bg-bg/95 p-8 text-center shadow-xl"
            >
              <div class="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-violet-500/15 text-2xl text-violet-500">
                <Fa icon="fa-shield-alt" />
              </div>
              <h2 class="text-xl font-black text-text">
                Sertifikat Haqiqiyligini Tekshirish (HR / Kompaniya)
              </h2>
              <p class="text-xs text-sub">
                Nomzod taqdim etgan sertifikat seriya raqamini kiriting va uning
                real WPM hamda aniqlik balini tekshiring.
              </p>
              <div class="flex flex-col gap-2 sm:flex-row">
                <input
                  aria-label="Sertifikat kodi"
                  value={verifyCodeInput()}
                  onInput={(e) => setVerifyCodeInput(e.currentTarget.value)}
                  placeholder="Masalan: TX-2026-A1B2C3D4"
                  class="flex-1 rounded-xl border border-sub/20 bg-sub-alt/25 px-4 py-3 font-mono text-sm text-text outline-none focus:border-violet-500"
                />
                <button
                  type="submit"
                  class="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 px-6 py-3 text-sm font-black text-white shadow-md hover:opacity-90"
                >
                  Tekshirish →
                </button>
              </div>
            </form>
          </Show>
        </div>
      </Show>

      {/* FULLSCREEN DISTRACTION-FREE CERTIFICATION EXAM ARENA */}
      <Show when={examActive()}>
        <div
          class={cn(
            "fixed inset-0 z-[150] flex flex-col overflow-y-auto bg-bg text-text transition-colors duration-150",
            shakeActive() && "ring-8 ring-inset ring-rose-500/45",
          )}
        >
          {/* Top Proctored Exam Header */}
          <header class="sticky top-0 z-20 border-b border-sub/15 bg-bg/95 px-4 py-3 backdrop-blur-xl sm:px-6">
            <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-3">
                <button
                  type="button"
                  onClick={exitExam}
                  class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-sub-alt/40 px-3.5 py-2 text-xs font-bold text-sub hover:border-rose-500 hover:text-rose-500"
                >
                  <Fa icon="fa-times" />
                  <span>Bekor qilish</span>
                </button>
                <div>
                  <div class="text-[11px] font-black tracking-wider text-blue-500 uppercase">
                    Rasmiy Sertifikat Imtihoni · {candidateName()}
                  </div>
                  <div class="text-xs text-sub">
                    O&apos;tish sharti: <b>900+ / 1000 ball</b> (90%+ aniqlik)
                  </div>
                </div>
              </div>

              {/* Live Metrics: Clock, Ball / 1000, WPM */}
              <div class="flex flex-wrap items-center gap-2 tabular-nums">
                <div
                  class={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-black",
                    secondsLeft() <= 10
                      ? "animate-pulse border-rose-500 bg-rose-500/15 text-rose-500"
                      : "border-indigo-500/35 bg-indigo-500/10 text-indigo-500",
                  )}
                >
                  ⏱ {secondsLeft()}s
                </div>
                <div
                  class={cn(
                    "rounded-xl border px-3.5 py-2 text-xs font-black",
                    liveScore() < PASSING_SCORE
                      ? "border-rose-500/50 bg-rose-500/10 text-rose-500"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-500",
                  )}
                >
                  Ball: {liveScore()} / 1000 ({liveAcc()}%)
                </div>
                <div class="rounded-xl border border-blue-500/25 bg-blue-500/10 px-3.5 py-2 text-xs font-black text-blue-500">
                  {liveWpm()} WPM
                </div>
              </div>

              {/* Volume & Text Size Controls */}
              <div class="flex items-center gap-2">
                <div class="flex items-center gap-2 rounded-xl border border-sub/15 bg-sub-alt/30 px-2.5 py-1.5">
                  <button
                    aria-label={muted() ? "Ovozni yoqish" : "Ovozni o'chirish"}
                    type="button"
                    onClick={() => setMuted(!muted())}
                    class={cn(
                      "grid h-7 w-7 place-items-center rounded-lg text-xs",
                      muted()
                        ? "bg-rose-500/15 text-rose-500"
                        : "bg-blue-500/15 text-blue-500",
                    )}
                  >
                    <Fa
                      icon={
                        muted() || volume() <= 0.01
                          ? "fa-volume-mute"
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
                    class="h-1.5 w-16 cursor-pointer accent-blue-500"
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

          {/* Timer Progress Line */}
          <div class="h-1.5 w-full bg-sub/15">
            <div
              class="h-full bg-gradient-to-r from-blue-500 via-indigo-500 to-emerald-400 transition-all duration-200"
              style={{ width: `${(secondsLeft() / EXAM_DURATION_SEC) * 100}%` }}
            ></div>
          </div>

          {/* Exam Typing Box */}
          <div class="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 px-4 py-8 sm:px-8">
            <div
              onClick={() => examInputRef?.focus()}
              class={cn(
                "relative cursor-text rounded-3xl border-2 bg-sub-alt/20 p-6 sm:p-10 shadow-sm transition-colors",
                shakeActive()
                  ? "typex-error-shake border-rose-500 bg-rose-500/10 shadow-lg shadow-rose-500/20"
                  : inputFocused()
                    ? "border-blue-500/60 shadow-md shadow-blue-500/10"
                    : "border-sub/20",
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
                <div class="mb-4 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-1.5 text-xs font-black text-white shadow-sm">
                  <Fa icon="fa-keyboard" />
                  <span>
                    Birinchi harfni yozishingiz bilan 60 soniyalik imtihon
                    taymeri boshlanadi
                  </span>
                </div>
              </Show>

              <div
                class={cn(
                  "font-mono tracking-wide break-words select-none",
                  examFontClass(),
                )}
              >
                <For each={examText().split("")}>
                  {(char, idx) => {
                    const state = () => {
                      const cur = typed();
                      if (idx() < cur.length) {
                        return cur[idx()] === char ? "correct" : "wrong";
                      }
                      if (idx() === cur.length) return "current";
                      return "pending";
                    };
                    return (
                      <span
                        class={cn(
                          "rounded px-[1.5px] transition-colors",
                          state() === "correct" &&
                            "text-emerald-600 dark:text-emerald-400",
                          state() === "wrong" &&
                            "bg-rose-600 font-bold text-white",
                          state() === "current" &&
                            "bg-blue-500/20 font-bold text-blue-600 underline decoration-blue-500 decoration-2 dark:text-cyan-300",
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

            <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sub/15 bg-sub-alt/20 px-5 py-3 text-xs text-sub">
              <span>
                To&apos;g&apos;ri:{" "}
                <b class="text-emerald-500">{correctKeys()}</b> · Xato:{" "}
                <b class="text-rose-500">{errorKeys()}</b> · Jami:{" "}
                <b class="text-text">{totalKeys()}</b>
              </span>
              <span>
                Nusxalash (Paste) o&apos;chirilgan · Har bir xato -1 ball
                ta&apos;sir qiladi
              </span>
            </div>
          </div>
        </div>
      </Show>
    </Page>
  );
}
