// oxlint-disable react/no-unknown-property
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
import {
  CODE_LANGUAGES,
  CODE_SNIPPETS,
  type CodeLanguageId,
  type CodeLanguageMeta,
  type CodeSnippet,
  type TokenKind,
  classifyCodeCharacters,
  getLanguageMeta,
} from "../../../constants/code-snippets";
import { getSnapshot } from "../../../db";
import { getConfig } from "../../../config/store";
import { getActivePage } from "../../../states/core";
import { cn } from "../../../utils/cn";
import {
  playMechanicalClick,
  playSuccessChime,
  playTypingErrorSound,
} from "../../../utils/typing-sfx";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";
import { TypeXAdSlot } from "../../common/TypeXAdSlot";

type Phase = "select" | "typing" | "result";
type CategoryFilter = "all" | "Web & UI" | "Dasturlash" | "Tizim & Backend";

const DIFFICULTY_LABELS: Record<CodeSnippet["difficulty"], string> = {
  beginner: "Boshlang'ich",
  intermediate: "O'rta",
  advanced: "Murakkab",
};

const DIFFICULTY_BADGE: Record<CodeSnippet["difficulty"], string> = {
  beginner: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
  intermediate: "bg-amber-500/15 text-amber-500 border-amber-500/30",
  advanced: "bg-rose-500/15 text-rose-500 border-rose-500/30",
};

function tokenColorClass(kind: TokenKind, isDark: boolean): string {
  switch (kind) {
    case "keyword":
      return isDark ? "text-purple-400" : "text-purple-700";
    case "string":
      return isDark ? "text-emerald-400" : "text-emerald-700";
    case "comment":
      return "text-sub italic";
    case "number":
      return isDark ? "text-amber-300" : "text-amber-700";
    case "tag":
      return isDark ? "text-orange-400" : "text-orange-700";
    case "attr":
      return isDark ? "text-sky-300" : "text-sky-700";
    case "punct":
      return isDark ? "text-cyan-300" : "text-sky-800";
    default:
      return isDark ? "text-slate-100" : "text-slate-900";
  }
}

export function CodeTypingPage(): JSXElement {
  const [category, setCategory] = createSignal<CategoryFilter>("all");
  const [selectedLangId, setSelectedLangId] =
    createSignal<CodeLanguageId>("html");
  const defaultSnippet: CodeSnippet = CODE_SNIPPETS[0] ?? {
    id: "fallback",
    language: "html",
    title: "HTML5",
    filename: "index.html",
    difficulty: "beginner",
    description: "",
    code: "<div>Hello TypeX</div>",
  };
  const [selectedSnippet, setSelectedSnippet] =
    createSignal<CodeSnippet>(defaultSnippet);
  const [phase, setPhase] = createSignal<Phase>("select");

  // Typing Settings
  const [smartIndent, setSmartIndent] = createSignal(true);
  const [soundEnabled, setSoundEnabled] = createSignal(true);
  const [showLivePreview, setShowLivePreview] = createSignal(true);
  const [previewMode, setPreviewMode] = createSignal<"auto" | "target" | "typed">(
    "auto",
  );
  const isDarkTheme = createMemo(() => getConfig.theme !== "typeuz_light");
  let hiddenInputRef: HTMLInputElement | undefined = undefined;

  // Typing Runtime State
  const [typedText, setTypedText] = createSignal("");
  const [errorCount, setErrorCount] = createSignal(0);
  const [totalKeystrokes, setTotalKeystrokes] = createSignal(0);
  const [missedKeys, setMissedKeys] = createSignal<Record<string, number>>({});
  const [startedAt, setStartedAt] = createSignal<number | null>(null);
  const [elapsedMs, setElapsedMs] = createSignal(0);
  const [tickNow, setTickNow] = createSignal(Date.now());
  const [lastErrorShake, setLastErrorShake] = createSignal(false);

  // Admin synced public config (disabled languages + custom snippets)
  const codeConfigQuery = createQuery(() => ({
    queryKey: ["public", "codeConfig"],
    queryFn: async () => {
      try {
        const res = await Ape.public.getCodeConfig();
        if (res.status === 200) return res.body.data;
      } catch {
        // fallback gracefully to built-in catalog
      }
      return { disabledLanguages: [] as string[], customSnippets: [] };
    },
    staleTime: 60_000,
  }));

  const availableLanguages = createMemo<CodeLanguageMeta[]>(() => {
    const disabled = new Set(codeConfigQuery.data?.disabledLanguages ?? []);
    const active = CODE_LANGUAGES.filter((l) => !disabled.has(l.id));
    return active.length > 0 ? active : CODE_LANGUAGES;
  });

  const filteredLanguages = createMemo<CodeLanguageMeta[]>(() => {
    const cat = category();
    const list = availableLanguages();
    return cat === "all" ? list : list.filter((l) => l.category === cat);
  });

  // Ensure selectedLangId stays valid if admin disables current language
  createEffect(() => {
    const list = availableLanguages();
    if (!list.some((l) => l.id === selectedLangId()) && list[0]) {
      setSelectedLangId(list[0].id);
    }
  });

  const allSnippets = createMemo<CodeSnippet[]>(() => {
    const custom = (codeConfigQuery.data?.customSnippets ?? []).map(
      (s): CodeSnippet => ({
        id: s.id,
        language: (CODE_LANGUAGES.some((l) => l.id === s.language)
          ? s.language
          : "javascript") as CodeLanguageId,
        title: s.title,
        filename: s.filename,
        difficulty: s.difficulty,
        description: s.description,
        code: s.code,
        isCustom: true,
      }),
    );
    return [...custom, ...CODE_SNIPPETS];
  });

  const languageSnippets = createMemo<CodeSnippet[]>(() =>
    allSnippets().filter((s) => s.language === selectedLangId()),
  );

  // Keep selectedSnippet synced with active language when browsing in lobby
  createEffect(() => {
    if (phase() !== "select") return;
    const list = languageSnippets();
    const first = list[0];
    if (
      first !== undefined &&
      !list.some((s) => s.id === selectedSnippet().id)
    ) {
      setSelectedSnippet(first);
    }
  });

  const activeLanguageMeta = createMemo(() =>
    getLanguageMeta(selectedSnippet().language),
  );

  const targetCode = createMemo(() => selectedSnippet().code.replace(/\r\n/g, "\n"));
  const tokenKinds = createMemo(() =>
    classifyCodeCharacters(targetCode(), selectedSnippet().language),
  );

  // Build line-by-line index slices for clean IDE line numbers
  const codeLines = createMemo(() => {
    const code = targetCode();
    const rawLines = code.split("\n");
    const result: Array<{
      lineNumber: number;
      startIndex: number;
      endIndex: number;
      text: string;
    }> = [];
    let offset = 0;
    for (let i = 0; i < rawLines.length; i++) {
      const text = rawLines[i] ?? "";
      result.push({
        lineNumber: i + 1,
        startIndex: offset,
        endIndex: offset + text.length,
        text,
      });
      offset += text.length + 1;
    }
    return result;
  });

  // Live ticker while typing
  createEffect(() => {
    if (phase() !== "typing" || startedAt() === null) return;
    const id = window.setInterval(() => {
      setTickNow(Date.now());
    }, 200);
    onCleanup(() => window.clearInterval(id));
  });

  const currentElapsedMs = createMemo(() => {
    if (phase() === "result") return elapsedMs();
    const start = startedAt();
    if (start === null) return 0;
    return Math.max(0, tickNow() - start);
  });

  const correctChars = createMemo(() => {
    const target = targetCode();
    const typed = typedText();
    let ok = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === target[i]) ok++;
    }
    return ok;
  });

  const liveWpm = createMemo(() => {
    const mins = Math.max(currentElapsedMs() / 60000, 1 / 60);
    if (correctChars() === 0) return 0;
    return Math.round(correctChars() / 5 / mins);
  });

  const liveCpm = createMemo(() => {
    const mins = Math.max(currentElapsedMs() / 60000, 1 / 60);
    if (correctChars() === 0) return 0;
    return Math.round(correctChars() / mins);
  });

  const liveAccuracy = createMemo(() => {
    const total = totalKeystrokes();
    if (total === 0) return 100;
    const pct = Math.round(((total - errorCount()) / total) * 1000) / 10;
    return Math.max(0, Math.min(100, pct));
  });

  const progressPct = createMemo(() => {
    const len = targetCode().length;
    if (len === 0) return 0;
    return Math.min(100, Math.round((typedText().length / len) * 100));
  });

  const topMissedSymbols = createMemo(() =>
    Object.entries(missedKeys())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5),
  );

  const nextExpectedHint = createMemo(() => {
    const ch = targetCode()[typedText().length];
    if (ch === undefined) return "Yakunlandi";
    if (ch === "\n") return "Enter ↵";
    if (ch === " ") return "Bo'sh joy (Space)";
    if (ch === "\t") return "Tab →";
    return ch;
  });

  // Live HTML & CSS Preview srcDoc (never leaves user staring at an empty black box)
  const previewSrcDoc = createMemo(() => {
    const snip = selectedSnippet();
    if (snip.language !== "html" && snip.language !== "css") return "";
    const typed = typedText();
    const useTarget =
      previewMode() === "target" ||
      (previewMode() === "auto" && typed.length < 35);
    const activeSource = useTarget ? snip.code : typed;
    const dark = isDarkTheme();
    const canvasBg = dark ? "#111827" : "#f8fafc";
    const canvasFg = dark ? "#f8fafc" : "#0f172a";

    if (snip.language === "html") {
      return `<!doctype html><html><head><style>body{margin:0;padding:16px;background:${canvasBg};color:${canvasFg};font-family:system-ui,sans-serif}${snip.previewCss ?? ""}</style></head><body>${activeSource}</body></html>`;
    }
    const sampleBody =
      snip.previewHtml ??
      `<div class="card"><b>TypeX CSS Preview</b><span>Jonli uslub ko'rinishi</span></div>`;
    return `<!doctype html><html><head><style>body{margin:0;padding:16px;background:${canvasBg};color:${canvasFg};font-family:system-ui,sans-serif}${activeSource}</style></head><body>${sampleBody}</body></html>`;
  });

  const resetSession = (): void => {
    setTypedText("");
    setErrorCount(0);
    setTotalKeystrokes(0);
    setMissedKeys({});
    setStartedAt(null);
    setElapsedMs(0);
    setTickNow(Date.now());
  };

  const startSnippet = (snip: CodeSnippet): void => {
    setSelectedLangId(snip.language);
    setSelectedSnippet(snip);
    resetSession();
    setPhase("typing");
    window.scrollTo({ top: 0, behavior: "instant" });
  };

  const finishSession = (finalDurationMs: number): void => {
    setElapsedMs(finalDurationMs);
    setPhase("result");
    if (soundEnabled()) {
      playSuccessChime();
    }

    const mins = Math.max(finalDurationMs / 60000, 1 / 60);
    const targetLen = targetCode().length;
    const wpm = Math.round(targetLen / 5 / mins);
    const cpm = Math.round(targetLen / mins);
    const total = totalKeystrokes();
    const acc =
      total > 0
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round(((total - errorCount()) / total) * 1000) / 10,
            ),
          )
        : 100;

    const snap = getSnapshot();
    const guestName = localStorage.getItem("guest_name")?.trim();
    const playerName =
      snap?.name ?? (guestName && guestName.length > 0 ? guestName : "Dasturchi");

    void Ape.public.submitCodeScore({
      body: {
        language: selectedSnippet().language,
        snippetId: selectedSnippet().id,
        snippetTitle: selectedSnippet().title,
        playerName,
        wpm,
        cpm,
        acc,
        timeMs: Math.round(finalDurationMs),
      },
    });
  };

  const handleCharacterAdvance = (nextSlice: string): void => {
    const start = startedAt() ?? Date.now();
    if (startedAt() === null) {
      setStartedAt(start);
    }
    setTypedText(nextSlice);
    if (nextSlice.length >= targetCode().length) {
      finishSession(Math.max(500, Date.now() - start));
    }
  };

  // Global keyboard handler while typing
  createEffect(() => {
    if (getActivePage() !== "code" || phase() !== "typing") return;

    const onKeyDown = (e: KeyboardEvent): void => {
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        targetEl !== hiddenInputRef &&
        (targetEl.tagName === "INPUT" ||
          targetEl.tagName === "TEXTAREA" ||
          targetEl.tagName === "SELECT")
      ) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = targetCode();
      const typed = typedText();
      const idx = typed.length;
      if (idx >= target.length) return;

      if (e.key === "Escape") {
        e.preventDefault();
        resetSession();
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        if (typed.length > 0) {
          setTypedText(typed.slice(0, -1));
        }
        return;
      }

      if (e.key === "Tab") {
        e.preventDefault();
        let consumed = "";
        let scan = idx;
        while (
          scan < target.length &&
          (target[scan] === " " || target[scan] === "\t") &&
          consumed.length < 4
        ) {
          consumed += target[scan];
          scan++;
        }
        if (consumed.length > 0) {
          setTotalKeystrokes((n) => n + consumed.length);
          if (soundEnabled()) playMechanicalClick();
          handleCharacterAdvance(typed + consumed);
        }
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        if (target[idx] === "\n") {
          let append = "\n";
          if (smartIndent()) {
            let scan = idx + 1;
            while (
              scan < target.length &&
              (target[scan] === " " || target[scan] === "\t")
            ) {
              append += target[scan];
              scan++;
            }
          }
          setTotalKeystrokes((n) => n + 1);
          if (soundEnabled()) playMechanicalClick();
          handleCharacterAdvance(typed + append);
        } else {
          setTotalKeystrokes((n) => n + 1);
          setErrorCount((c) => c + 1);
          if (soundEnabled()) playTypingErrorSound();
          setLastErrorShake(true);
          setTimeout(() => setLastErrorShake(false), 180);
        }
        return;
      }

      if (e.key.length === 1) {
        e.preventDefault();
        const expected = target[idx] ?? "";
        setTotalKeystrokes((n) => n + 1);
        if (e.key === expected) {
          if (soundEnabled()) playMechanicalClick();
        } else {
          setErrorCount((c) => c + 1);
          const label =
            expected === "\n"
              ? "Enter"
              : expected === " "
                ? "Space"
                : expected;
          setMissedKeys((prev) => ({
            ...prev,
            [label]: (prev[label] ?? 0) + 1,
          }));
          if (soundEnabled()) playTypingErrorSound();
          setLastErrorShake(true);
          setTimeout(() => setLastErrorShake(false), 180);
        }
        handleCharacterAdvance(typed + e.key);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    onCleanup(() => window.removeEventListener("keydown", onKeyDown));
  });

  // Determine current active line number for subtle highlighting
  const activeLineNumber = createMemo(() => {
    const pos = typedText().length;
    const found = codeLines().find(
      (l) => pos >= l.startIndex && pos <= l.endIndex,
    );
    return found?.lineNumber ?? 1;
  });

  const nextSnippetInLang = (): void => {
    const list = languageSnippets();
    if (list.length === 0) return;
    const idx = list.findIndex((s) => s.id === selectedSnippet().id);
    const next = list[(idx + 1) % list.length] ?? list[0];
    if (next) startSnippet(next);
  };

  return (
    <Page id="code">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-6 sm:px-6 lg:py-8">
        {/* PHASE 1: LANGUAGE & SNIPPET SELECTION LOBBY */}
        <Show when={phase() === "select"}>
          <div class="flex flex-col gap-6">
            {/* Hero Banner */}
            <div class="rounded-3xl border border-sub/20 bg-sub-alt p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div class="flex flex-col gap-2 max-w-2xl">
                <div class="inline-flex w-fit items-center gap-2 rounded-full border border-main/30 bg-main/15 px-3 py-1 text-xs font-extrabold text-main uppercase tracking-wider">
                  <Fa icon="fa-code" />
                  <span>Code Typing Studio · 12 ta Til</span>
                </div>
                <h1 class="text-2xl sm:text-3xl font-black tracking-tight text-text">
                  Dasturlash tillarida tez yozishni o&apos;rganing
                </h1>
                <p class="text-sm text-sub leading-relaxed">
                  Boshlashdan oldin o&apos;zingiz xohlagan tilni tanlang: HTML, CSS (jonli ko&apos;rish bilan), JavaScript, TypeScript, Python, SQL, C++, C#, Java, Go, Rust yoki PHP.
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setSmartIndent(!smartIndent())}
                  class={cn(
                    "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors",
                    smartIndent()
                      ? "bg-main/15 border-main/40 text-main"
                      : "bg-transparent! border-sub/25 text-sub hover:text-text",
                  )}
                >
                  <Fa icon="fa-indent" />
                  <span>Smart Indent: {smartIndent() ? "ON" : "OFF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled())}
                  class={cn(
                    "inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors",
                    soundEnabled()
                      ? "bg-main/15 border-main/40 text-main"
                      : "bg-transparent! border-sub/25 text-sub hover:text-text",
                  )}
                >
                  <Fa icon={soundEnabled() ? "fa-volume-up" : "fa-volume-mute"} />
                  <span>Tovush: {soundEnabled() ? "ON" : "OFF"}</span>
                </button>
              </div>
            </div>

            {/* Category Filter Pills */}
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap gap-1.5 rounded-2xl border border-sub/20 bg-sub-alt p-1.5">
                <For
                  each={
                    [
                      { id: "all", label: "Barcha tillar" },
                      { id: "Web & UI", label: "Web & UI" },
                      { id: "Dasturlash", label: "Dasturlash" },
                      { id: "Tizim & Backend", label: "Tizim & Backend" },
                    ] as const
                  }
                >
                  {(cat) => (
                    <button
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      class={cn(
                        "rounded-xl px-4 py-1.5 text-xs font-bold transition-colors",
                        category() === cat.id
                          ? "bg-main! text-bg!"
                          : "bg-transparent! text-sub hover:text-text",
                      )}
                    >
                      {cat.label}
                    </button>
                  )}
                </For>
              </div>

              <span class="text-xs font-semibold text-sub">
                Faol tillar: {availableLanguages().length} ta
              </span>
            </div>

            {/* Language Selector Cards */}
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              <For each={filteredLanguages()}>
                {(lang) => {
                  const active = () => selectedLangId() === lang.id;
                  const count = () =>
                    allSnippets().filter((s) => s.language === lang.id).length;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedLangId(lang.id);
                        const first = allSnippets().find(
                          (s) => s.language === lang.id,
                        );
                        if (first) setSelectedSnippet(first);
                      }}
                      class={cn(
                        "group text-left rounded-2xl border p-4 transition-all flex flex-col gap-2.5",
                        active()
                          ? "bg-main/10! border-main shadow-md shadow-main/10"
                          : "bg-sub-alt! border-sub/20 hover:border-main/50",
                      )}
                    >
                      <div class="flex items-center justify-between gap-2">
                        <span
                          class="flex h-10 w-10 items-center justify-center rounded-xl text-lg font-bold"
                          style={{
                            "background-color": `${lang.accent}22`,
                            color: lang.accent,
                          }}
                        >
                          <Fa
                            variant={lang.icon.variant}
                            icon={lang.icon.icon as never}
                          />
                        </span>
                        <div class="flex items-center gap-1.5">
                          <Show when={lang.supportsPreview}>
                            <span class="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                              LIVE UI
                            </span>
                          </Show>
                          <span class="rounded-md bg-bg px-2 py-0.5 text-[11px] font-mono font-bold text-sub">
                            {count()}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div class="text-sm font-extrabold text-text group-hover:text-main transition-colors">
                          {lang.name}
                        </div>
                        <div class="text-[11px] text-sub line-clamp-1 mt-0.5">
                          {lang.tagline}
                        </div>
                      </div>
                    </button>
                  );
                }}
              </For>
            </div>

            {/* Selected Language Snippets Drawer */}
            <div class="rounded-3xl border border-sub/20 bg-sub-alt p-5 sm:p-6 flex flex-col gap-4">
              <div class="flex flex-wrap items-center justify-between gap-3 border-b border-sub/15 pb-3">
                <div class="flex items-center gap-3">
                  <span
                    class="flex h-9 w-9 items-center justify-center rounded-xl text-base"
                    style={{
                      "background-color": `${getLanguageMeta(selectedLangId()).accent}22`,
                      color: getLanguageMeta(selectedLangId()).accent,
                    }}
                  >
                    <Fa
                      variant={getLanguageMeta(selectedLangId()).icon.variant}
                      icon={getLanguageMeta(selectedLangId()).icon.icon as never}
                    />
                  </span>
                  <div>
                    <h2 class="text-base font-extrabold text-text">
                      {getLanguageMeta(selectedLangId()).name} mashqlari
                    </h2>
                    <p class="text-xs text-sub">
                      Mashqni tanlang va darhol IDE rejimida kod yozishni boshlang
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => startSnippet(selectedSnippet())}
                  class="inline-flex items-center gap-2 rounded-xl bg-main! text-bg! px-5 py-2.5 text-sm font-black shadow-md shadow-main/20 hover:opacity-90 transition-opacity"
                >
                  <Fa icon="fa-play" />
                  <span>Tanlanganni boshlash</span>
                </button>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <For each={languageSnippets()}>
                  {(snip) => {
                    const isPicked = () => selectedSnippet().id === snip.id;
                    return (
                      <div
                        class={cn(
                          "rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all",
                          isPicked()
                            ? "border-main bg-bg shadow-sm"
                            : "border-sub/20 bg-bg/50 hover:border-main/40",
                        )}
                      >
                        <div class="flex flex-col gap-2">
                          <div class="flex items-center justify-between gap-2">
                            <span
                              class={cn(
                                "rounded-lg border px-2 py-0.5 text-[10px] font-bold uppercase",
                                DIFFICULTY_BADGE[snip.difficulty],
                              )}
                            >
                              {DIFFICULTY_LABELS[snip.difficulty]}
                            </span>
                            <span class="text-[11px] font-mono text-sub truncate">
                              {snip.filename}
                            </span>
                          </div>
                          <div class="text-sm font-bold text-text">
                            {snip.title}
                          </div>
                          <p class="text-xs text-sub line-clamp-2">
                            {snip.description}
                          </p>
                        </div>

                        <div class="flex items-center justify-between gap-2 pt-2 border-t border-sub/10">
                          <span class="text-[11px] font-mono text-sub">
                            {snip.code.split("\n").length} qator ·{" "}
                            {snip.code.length} belgi
                          </span>
                          <button
                            type="button"
                            onClick={() => startSnippet(snip)}
                            class="inline-flex items-center gap-1.5 rounded-lg bg-main! text-bg! px-3 py-1.5 text-xs font-bold hover:opacity-90"
                          >
                            <Fa icon="fa-play" />
                            <span>Boshlash</span>
                          </button>
                        </div>
                      </div>
                    );
                  }}
                </For>
              </div>
            </div>

            {/* Monetization Ad Slot in Lobby */}
            <TypeXAdSlot slotId="ad-code" class="w-full" />
          </div>
        </Show>

        {/* PHASE 2: ACTIVE IDE TYPING WORKSPACE */}
        <Show when={phase() === "typing"}>
          <div class="flex flex-col gap-4">
            {/* Quick 1-Click Language Switcher Strip */}
            <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
              <For each={availableLanguages()}>
                {(lang) => {
                  const isCurrent = () =>
                    selectedSnippet().language === lang.id;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        const first = allSnippets().find(
                          (s) => s.language === lang.id,
                        );
                        if (first) startSnippet(first);
                      }}
                      class={cn(
                        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold transition-all shrink-0",
                        isCurrent()
                          ? "bg-main! text-bg! border-main shadow-sm"
                          : "bg-sub-alt! text-sub border-sub/20 hover:border-main/50 hover:text-text",
                      )}
                    >
                      <span>{lang.shortLabel}</span>
                    </button>
                  );
                }}
              </For>
            </div>

            {/* Compact Workspace Header */}
            <div class="rounded-2xl border border-main/25 bg-sub-alt px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setPhase("select")}
                  class="inline-flex items-center gap-1.5 rounded-xl bg-bg! border border-sub/25 px-3 py-1.5 text-xs font-bold text-text hover:border-main hover:text-main transition-colors"
                >
                  <span>&larr; Bosh sahifa</span>
                </button>

                <span class="inline-flex items-center gap-1.5 rounded-xl bg-main/15 border border-main/30 px-3 py-1.5 text-xs font-extrabold text-main">
                  <Fa
                    variant={activeLanguageMeta().icon.variant}
                    icon={activeLanguageMeta().icon.icon as never}
                  />
                  <span>{activeLanguageMeta().name}</span>
                </span>

                <span class="hidden sm:inline text-xs font-mono font-semibold text-sub">
                  {selectedSnippet().filename}
                </span>
              </div>

              {/* Live Metrics */}
              <div class="flex flex-wrap items-center gap-3 sm:gap-5">
                <div class="flex items-baseline gap-1">
                  <span class="text-lg font-black font-mono text-main">
                    {liveWpm()}
                  </span>
                  <span class="text-[11px] font-bold text-sub">WPM</span>
                </div>
                <div class="flex items-baseline gap-1">
                  <span class="text-lg font-black font-mono text-text">
                    {liveCpm()}
                  </span>
                  <span class="text-[11px] font-bold text-sub">CPM</span>
                </div>
                <div class="flex items-baseline gap-1">
                  <span class="text-lg font-black font-mono text-emerald-600">
                    {liveAccuracy()}%
                  </span>
                  <span class="text-[11px] font-bold text-sub">ANIQLIK</span>
                </div>
                <div class="inline-flex items-center gap-1 rounded-lg bg-main/15 px-2.5 py-0.5 text-xs font-black font-mono text-main">
                  {progressPct()}%
                </div>
              </div>

              {/* Controls */}
              <div class="flex items-center gap-1.5">
                <Show when={activeLanguageMeta().supportsPreview}>
                  <button
                    type="button"
                    onClick={() => setShowLivePreview(!showLivePreview())}
                    class={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors",
                      showLivePreview()
                        ? "bg-main! text-bg! border-main"
                        : "bg-transparent! border-sub/25 text-sub hover:text-text",
                    )}
                  >
                    <Fa icon="fa-eye" />
                    <span class="hidden sm:inline">Live UI</span>
                  </button>
                </Show>

                <button
                  type="button"
                  onClick={() => setSmartIndent(!smartIndent())}
                  title="Enter bosilganda keyingi qator bo'sh joylarini avtomatik o'tkazish"
                  class={cn(
                    "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-bold transition-colors",
                    smartIndent()
                      ? "bg-main/15 border-main/40 text-main"
                      : "bg-transparent! border-sub/25 text-sub",
                  )}
                >
                  <Fa icon="fa-indent" />
                </button>

                <button
                  type="button"
                  onClick={() => setSoundEnabled(!soundEnabled())}
                  class="inline-flex items-center justify-center rounded-xl bg-transparent! border border-sub/25 px-2.5 py-1.5 text-xs text-text hover:border-main"
                  aria-label="Tovush"
                >
                  <Fa icon={soundEnabled() ? "fa-volume-up" : "fa-volume-mute"} />
                </button>

                <button
                  type="button"
                  onClick={() => resetSession()}
                  class="inline-flex items-center gap-1.5 rounded-xl bg-bg! border border-sub/25 px-3 py-1.5 text-xs font-bold text-text hover:border-main hover:text-main"
                >
                  <Fa icon="fa-redo" />
                  <span class="hidden sm:inline">Qayta</span>
                </button>
              </div>
            </div>

            {/* Editor + Optional HTML/CSS Live Preview */}
            <div
              class={cn(
                "grid grid-cols-1 gap-4 items-stretch",
                activeLanguageMeta().supportsPreview && showLivePreview()
                  ? "lg:grid-cols-12"
                  : "",
              )}
            >
              {/* Theme-Synced Crisp IDE Code Panel */}
              <div
                onClick={() => hiddenInputRef?.focus()}
                class={cn(
                  "cursor-text rounded-2xl border-2 bg-bg shadow-lg overflow-hidden flex flex-col transition-transform",
                  lastErrorShake()
                    ? "border-error translate-x-0.5"
                    : "border-main/30",
                  activeLanguageMeta().supportsPreview && showLivePreview()
                    ? "lg:col-span-7"
                    : "w-full",
                )}
              >
                {/* Hidden input for touch/mobile typing fallback */}
                <input
                  ref={(el) => {
                    hiddenInputRef = el;
                  }}
                  type="text"
                  aria-label="Kod yozish maydoni"
                  class="sr-only"
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck={false}
                  onInput={(e) => {
                    const val = e.currentTarget.value;
                    e.currentTarget.value = "";
                    if (!val) return;
                    for (const ch of val) {
                      const target = targetCode();
                      const typed = typedText();
                      const idx = typed.length;
                      if (idx >= target.length) break;
                      setTotalKeystrokes((n) => n + 1);
                      if (ch === target[idx]) {
                        if (soundEnabled()) playMechanicalClick();
                      } else {
                        setErrorCount((c) => c + 1);
                        if (soundEnabled()) playTypingErrorSound();
                      }
                      handleCharacterAdvance(typed + ch);
                    }
                  }}
                />

                {/* IDE Tab Bar with Next Key Helper */}
                <div class="flex flex-wrap items-center justify-between gap-2 border-b border-sub/20 bg-sub-alt px-4 py-2.5">
                  <div class="flex items-center gap-2">
                    <span class="h-2.5 w-2.5 rounded-full bg-main"></span>
                    <span class="font-mono text-xs font-extrabold text-text">
                      {selectedSnippet().filename}
                    </span>
                    <span class="hidden sm:inline rounded-md bg-bg px-2 py-0.5 text-[10px] font-bold text-sub border border-sub/20">
                      Tab = indent · Enter = yangi qator
                    </span>
                  </div>

                  <div class="inline-flex items-center gap-1.5 rounded-xl bg-main/15 border border-main/35 px-3 py-1 text-xs font-bold text-main">
                    <span class="text-[11px] opacity-85">Keyingi:</span>
                    <kbd class="rounded bg-main px-1.5 py-0.5 font-mono text-xs font-black text-bg">
                      {nextExpectedHint()}
                    </kbd>
                  </div>
                </div>

                {/* Progress Thin Orange Bar */}
                <div class="h-1.5 w-full bg-sub/15">
                  <div
                    class="h-full bg-main transition-all duration-150"
                    style={{ width: `${progressPct()}%` }}
                  ></div>
                </div>

                {/* Code Lines Canvas */}
                <div class="p-4 sm:p-5 font-mono text-[15px] sm:text-[16px] leading-8 overflow-x-auto select-none">
                  <For each={codeLines()}>
                    {(line) => {
                      const isActiveLine = () =>
                        activeLineNumber() === line.lineNumber;
                      const chars = () => Array.from(line.text);
                      const newlineIndex = line.endIndex;
                      const typed = () => typedText();
                      const target = targetCode();

                      return (
                        <div
                          class={cn(
                            "flex items-start rounded-lg px-2 -mx-1 transition-colors",
                            isActiveLine()
                              ? "bg-main/10 ring-1 ring-main/25"
                              : "",
                          )}
                        >
                          <span
                            class={cn(
                              "w-8 shrink-0 select-none text-right pr-3 text-xs leading-8 font-mono font-bold",
                              isActiveLine() ? "text-main" : "text-sub/60",
                            )}
                          >
                            {line.lineNumber}
                          </span>
                          <div class="whitespace-pre flex-1">
                            <For each={chars()}>
                              {(ch, colIdx) => {
                                const globalIdx = () =>
                                  line.startIndex + colIdx();
                                const state = ():
                                  | "untyped"
                                  | "correct"
                                  | "wrong"
                                  | "cursor" => {
                                  const t = typed();
                                  const gi = globalIdx();
                                  if (gi === t.length) return "cursor";
                                  if (gi > t.length) return "untyped";
                                  return t[gi] === ch ? "correct" : "wrong";
                                };
                                const kind = () =>
                                  tokenKinds()[globalIdx()] ?? "plain";
                                const isCursor = () => state() === "cursor";
                                const isWrong = () => state() === "wrong";
                                const isUntyped = () => state() === "untyped";
                                const displayChar = ch === " " ? "\u00A0" : ch;

                                return (
                                  <span
                                    class={cn(
                                      "relative inline-block rounded-[3px] transition-colors",
                                      isUntyped()
                                        ? cn(
                                            tokenColorClass(
                                              kind(),
                                              isDarkTheme(),
                                            ),
                                            "opacity-75",
                                          )
                                        : state() === "correct"
                                          ? cn(
                                              tokenColorClass(
                                                kind(),
                                                isDarkTheme(),
                                              ),
                                              "font-semibold",
                                            )
                                          : isWrong()
                                            ? "bg-rose-500/25 text-rose-600 underline decoration-2 decoration-rose-500 font-bold"
                                            : "bg-main text-bg font-black ring-2 ring-main/50 shadow-xs",
                                    )}
                                  >
                                    <Show when={isCursor()}>
                                      <span class="pointer-events-none"></span>
                                    </Show>
                                    {displayChar}
                                  </span>
                                );
                              }}
                            </For>

                            {/* End-of-line Enter symbol indicator */}
                            <Show when={newlineIndex < target.length}>
                              <span
                                class={cn(
                                  "inline-block rounded px-1 text-xs align-middle ml-0.5",
                                  typed().length === newlineIndex
                                    ? "bg-main text-bg font-black animate-pulse"
                                    : typed().length > newlineIndex
                                      ? "text-main font-bold"
                                      : "text-sub/50",
                                )}
                              >
                                ↵
                              </span>
                            </Show>
                          </div>
                        </div>
                      );
                    }}
                  </For>
                </div>
              </div>

              {/* HTML/CSS Live Visual Preview Frame */}
              <Show when={activeLanguageMeta().supportsPreview && showLivePreview()}>
                <div class="lg:col-span-5 rounded-2xl border-2 border-main/25 bg-bg shadow-lg overflow-hidden flex flex-col">
                  <div class="flex flex-wrap items-center justify-between gap-2 border-b border-sub/20 bg-sub-alt px-4 py-2.5">
                    <div class="flex items-center gap-2 text-xs font-extrabold text-text">
                      <span class="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span>HTML / CSS Jonli Natija</span>
                    </div>

                    <div class="flex gap-1 rounded-xl bg-bg p-0.5 border border-sub/20">
                      <button
                        type="button"
                        onClick={() => setPreviewMode("auto")}
                        class={cn(
                          "rounded-lg px-2.5 py-0.5 text-[11px] font-bold transition-colors",
                          previewMode() === "auto"
                            ? "bg-main! text-bg!"
                            : "bg-transparent! text-sub hover:text-text",
                        )}
                      >
                        Aqlli
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode("typed")}
                        class={cn(
                          "rounded-lg px-2.5 py-0.5 text-[11px] font-bold transition-colors",
                          previewMode() === "typed"
                            ? "bg-main! text-bg!"
                            : "bg-transparent! text-sub hover:text-text",
                        )}
                      >
                        Siz yozgan
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode("target")}
                        class={cn(
                          "rounded-lg px-2.5 py-0.5 text-[11px] font-bold transition-colors",
                          previewMode() === "target"
                            ? "bg-main! text-bg!"
                            : "bg-transparent! text-sub hover:text-text",
                        )}
                      >
                        Namuna
                      </button>
                    </div>
                  </div>

                  <iframe
                    title="HTML CSS Live Preview"
                    sandbox=""
                    srcdoc={previewSrcDoc()}
                    class="w-full flex-1 min-h-[280px] border-0 bg-bg"
                  ></iframe>
                </div>
              </Show>
            </div>
          </div>
        </Show>

        {/* PHASE 3: COMPLETION RESULT VIEW */}
        <Show when={phase() === "result"}>
          <div class="rounded-3xl border border-sub/20 bg-sub-alt p-6 sm:p-8 flex flex-col gap-6">
            <div class="flex flex-wrap items-center justify-between gap-4 border-b border-sub/15 pb-4">
              <div>
                <div class="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-extrabold text-emerald-500">
                  <Fa icon="fa-check-circle" />
                  <span>Kod mashqi yakunlandi!</span>
                </div>
                <h2 class="mt-2 text-2xl font-black text-text">
                  {selectedSnippet().title} ({activeLanguageMeta().name})
                </h2>
              </div>

              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setPhase("select")}
                  class="rounded-xl bg-transparent! border border-sub/25 px-4 py-2 text-xs font-bold text-text hover:border-main"
                >
                  Tilni almashtirish
                </button>
                <button
                  type="button"
                  onClick={() => startSnippet(selectedSnippet())}
                  class="inline-flex items-center gap-2 rounded-xl bg-transparent! border border-main/40 px-4 py-2 text-xs font-bold text-main hover:bg-main/10!"
                >
                  <Fa icon="fa-redo" />
                  <span>Qayta urinish</span>
                </button>
                <button
                  type="button"
                  onClick={() => nextSnippetInLang()}
                  class="inline-flex items-center gap-2 rounded-xl bg-main! text-bg! px-5 py-2 text-xs font-black hover:opacity-90"
                >
                  <Fa icon="fa-play" />
                  <span>Keyingi mashq &rarr;</span>
                </button>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div class="rounded-2xl border border-sub/20 bg-bg p-4">
                <div class="text-xs font-semibold text-sub">WPM (Tezlik)</div>
                <div class="mt-1 text-3xl font-black font-mono text-main">
                  {liveWpm()}
                </div>
              </div>
              <div class="rounded-2xl border border-sub/20 bg-bg p-4">
                <div class="text-xs font-semibold text-sub">
                  CPM (Belgilar / min)
                </div>
                <div class="mt-1 text-3xl font-black font-mono text-text">
                  {liveCpm()}
                </div>
              </div>
              <div class="rounded-2xl border border-sub/20 bg-bg p-4">
                <div class="text-xs font-semibold text-sub">Aniqlik</div>
                <div class="mt-1 text-3xl font-black font-mono text-emerald-500">
                  {liveAccuracy()}%
                </div>
              </div>
              <div class="rounded-2xl border border-sub/20 bg-bg p-4">
                <div class="text-xs font-semibold text-sub">Sarflangan vaqt</div>
                <div class="mt-1 text-3xl font-black font-mono text-text">
                  {(currentElapsedMs() / 1000).toFixed(1)}s
                </div>
              </div>
            </div>

            <Show when={topMissedSymbols().length > 0}>
              <div class="rounded-2xl border border-sub/20 bg-bg p-4 flex flex-col gap-2">
                <div class="text-xs font-bold text-sub uppercase tracking-wider">
                  Ko&apos;p xato qilingan belgilar / sintaksis:
                </div>
                <div class="flex flex-wrap gap-2">
                  <For each={topMissedSymbols()}>
                    {([sym, cnt]) => (
                      <span class="inline-flex items-center gap-2 rounded-xl border border-error/30 bg-error/10 px-3 py-1 text-xs font-mono font-bold text-error">
                        <span>{sym}</span>
                        <span class="opacity-70">&times;{cnt}</span>
                      </span>
                    )}
                  </For>
                </div>
              </div>
            </Show>

            <TypeXAdSlot slotId="ad-code" class="w-full" />
          </div>
        </Show>
      </div>
    </Page>
  );
}
