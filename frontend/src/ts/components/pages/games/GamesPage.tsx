// oxlint-disable react/no-unknown-property
import {
  For,
  JSXElement,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onCleanup,
  untrack,
} from "solid-js";

import { type AcademyLanguage } from "../../../constants/academy-lessons";
import {
  BOSS_STAGES,
  RACE_TRACK_TEXTS,
} from "../../../constants/game-texts";
import { getActivePage } from "../../../states/core";
import { cn } from "../../../utils/cn";
import {
  playBoostWhoosh,
  playDamageHeart,
  playLaserHit,
  playSuccessChime,
  playVictoryFanfare,
} from "../../../utils/typing-sfx";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";
import { BossDefenseScene } from "./BossDefenseScene";
import { CyberRaceScene } from "./CyberRaceScene";

type GameMode = "boss" | "race";
type Difficulty = "easy" | "normal" | "hard";

const HEART_PRESETS: Record<Difficulty, { hearts: number; chargeMs: number; label: string }> = {
  easy: { hearts: 6, chargeMs: 14000, label: "Oson (6 ❤️)" },
  normal: { hearts: 5, chargeMs: 10000, label: "O'rta (5 ❤️)" },
  hard: { hearts: 3, chargeMs: 7000, label: "Qiyin (3 ❤️)" },
};

const BOT_WPMS: Record<Difficulty, [number, number, number]> = {
  easy: [28, 45, 62],
  normal: [42, 68, 92],
  hard: [58, 86, 114],
};

export function GamesPage(): JSXElement {
  const [mode, setMode] = createSignal<GameMode>("boss");
  const [lang, setLang] = createSignal<AcademyLanguage>("uzbek");
  const [difficulty, setDifficulty] = createSignal<Difficulty>("normal");

  // Shared audio & input state
  const [muted, setMuted] = createSignal(false);
  const [volume, setVolume] = createSignal(0.75);
  const [shakeActive, setShakeActive] = createSignal(false);
  const [inputFocused, setInputFocused] = createSignal(false);

  // Boss Battle State
  const [bossStageIdx, setBossStageIdx] = createSignal(0);
  const [hearts, setHearts] = createSignal(5);
  const [maxHearts, setMaxHearts] = createSignal(5);
  const [bossTyped, setBossTyped] = createSignal("");
  const [bossStartedAt, setBossStartedAt] = createSignal<number | null>(null);
  const [bossCombo, setBossCombo] = createSignal(0);
  const [bossErrors, setBossErrors] = createSignal(0);
  const [bossTotalKeys, setBossTotalKeys] = createSignal(0);
  const [bossDanger, setBossDanger] = createSignal(0); // 0..100
  const [bossOutcome, setBossOutcome] = createSignal<
    null | { won: boolean; wpm: number; acc: number }
  >(null);
  const [heartPulse, setHeartPulse] = createSignal(false);

  // Cyber Race State
  const [raceTextIdx, setRaceTextIdx] = createSignal(0);
  const [raceTyped, setRaceTyped] = createSignal("");
  const [raceStartedAt, setRaceStartedAt] = createSignal<number | null>(null);
  const [raceNow, setRaceNow] = createSignal(Date.now());
  const [raceCombo, setRaceCombo] = createSignal(0);
  const [raceErrors, setRaceErrors] = createSignal(0);
  const [raceTotalKeys, setRaceTotalKeys] = createSignal(0);
  const [raceNitro, setRaceNitro] = createSignal(false);
  const [raceFinishedRank, setRaceFinishedRank] = createSignal<number | null>(
    null,
  );
  const [botProgress, setBotProgress] = createSignal<[number, number, number]>([
    0, 0, 0,
  ]);
  const [errorJitter, setErrorJitter] = createSignal(0);

  let bossContainerRef: HTMLDivElement | undefined;
  let raceContainerRef: HTMLDivElement | undefined;
  let bossInputRef: HTMLInputElement | undefined;
  let raceInputRef: HTMLInputElement | undefined;
  let bossScene: BossDefenseScene | undefined;
  let raceScene: CyberRaceScene | undefined;
  let lastHeartDamageAt = 0;
  let shakeTimer = 0;

  const currentStage = createMemo(() => {
    const stages = BOSS_STAGES[lang()];
    return stages[bossStageIdx() % stages.length] ?? stages[0] ?? BOSS_STAGES.uzbek[0] as NonNullable<(typeof stages)[number]>;
  });

  const currentRaceText = createMemo(() => {
    const list = RACE_TRACK_TEXTS[lang()];
    return list[raceTextIdx() % list.length] ?? list[0] ?? "typing race";
  });

  const triggerShake = () => {
    window.clearTimeout(shakeTimer);
    setShakeActive(false);
    window.requestAnimationFrame(() => setShakeActive(true));
    shakeTimer = window.setTimeout(() => setShakeActive(false), 350);
  };

  const resetBossGame = (stageIndex = bossStageIdx()) => {
    const preset = HEART_PRESETS[difficulty()];
    setBossStageIdx(stageIndex);
    setMaxHearts(preset.hearts);
    setHearts(preset.hearts);
    setBossTyped("");
    setBossStartedAt(null);
    setBossCombo(0);
    setBossErrors(0);
    setBossTotalKeys(0);
    setBossDanger(0);
    setBossOutcome(null);
    lastHeartDamageAt = 0;
    bossScene?.reset();
    if (bossInputRef) {
      bossInputRef.value = "";
      bossInputRef.focus();
    }
  };

  const resetRaceGame = () => {
    setRaceTyped("");
    setRaceStartedAt(null);
    setRaceNow(Date.now());
    setRaceCombo(0);
    setRaceErrors(0);
    setRaceTotalKeys(0);
    setRaceNitro(false);
    setRaceFinishedRank(null);
    setBotProgress([0, 0, 0]);
    setErrorJitter(0);
    if (raceInputRef) {
      raceInputRef.value = "";
      raceInputRef.focus();
    }
  };

  // Mount Three.js Boss Defense Scene when mode === "boss" and page is active
  createEffect(() => {
    if (getActivePage() !== "games" || mode() !== "boss") return;
    if (!bossContainerRef) return;

    const scene = new BossDefenseScene(bossContainerRef);
    bossScene = scene;
    onCleanup(() => {
      scene.dispose();
      if (bossScene === scene) bossScene = undefined;
    });
  });

  // Mount Three.js Cyber Race Scene when mode === "race" and page is active
  createEffect(() => {
    if (getActivePage() !== "games" || mode() !== "race") return;
    if (!raceContainerRef) return;

    const scene = new CyberRaceScene(raceContainerRef);
    raceScene = scene;
    onCleanup(() => {
      scene.dispose();
      if (raceScene === scene) raceScene = undefined;
    });
  });

  // Reset stage state safely when difficulty or language changes
  createEffect(() => {
    void difficulty();
    void lang();
    resetBossGame(0);
    resetRaceGame();
  });

  // Boss villain charge loop
  createEffect(() => {
    if (
      getActivePage() !== "games" ||
      mode() !== "boss" ||
      bossStartedAt() === null ||
      bossOutcome() !== null
    ) {
      return;
    }

    const stepMs = 150;
    const chargePerTick =
      (stepMs / HEART_PRESETS[difficulty()].chargeMs) * 100;

    const id = window.setInterval(() => {
      untrack(() => {
        setBossDanger((prev) => {
          const next = prev + chargePerTick;
          if (next >= 100) {
            const effVol = muted() ? 0 : volume();
            playDamageHeart(effVol);
            bossScene?.triggerBossAttack();
            triggerShake();
            setHearts((h) => {
              const rem = Math.max(0, h - 1);
              if (rem === 0) {
                const elapsedMin = Math.max(
                  (Date.now() - (bossStartedAt() ?? Date.now())) / 60_000,
                  1 / 60,
                );
                const wpm = Math.round(bossTyped().length / 5 / elapsedMin);
                const total = bossTotalKeys();
                const acc =
                  total > 0
                    ? Math.round(((total - bossErrors()) / total) * 100)
                    : 0;
                setBossOutcome({ won: false, wpm, acc });
              }
              return rem;
            });
            return 0;
          }
          return next;
        });
        const textLen = Math.max(1, currentStage().text.length);
        bossScene?.setState(bossTyped().length / textLen, bossDanger() / 100);
      });
    }, stepMs);

    onCleanup(() => window.clearInterval(id));
  });

  // Race simulation loop (AI racers + live telemetry)
  createEffect(() => {
    if (
      getActivePage() !== "games" ||
      mode() !== "race" ||
      raceStartedAt() === null
    ) {
      return;
    }

    const id = window.setInterval(() => {
      untrack(() => {
        const now = Date.now();
        setRaceNow(now);
        const start = raceStartedAt() ?? now;
        const elapsedMin = Math.max((now - start) / 60_000, 0);
        const textLen = Math.max(1, currentRaceText().length);
        const wpms = BOT_WPMS[difficulty()];

        const nextBots: [number, number, number] = [
          Math.min(1, (wpms[0] * 5 * elapsedMin) / textLen),
          Math.min(1, (wpms[1] * 5 * elapsedMin) / textLen),
          Math.min(1, (wpms[2] * 5 * elapsedMin) / textLen),
        ];
        setBotProgress(nextBots);
        setErrorJitter((j) => Math.max(0, j * 0.72));

        const playerProg = Math.min(1, raceTyped().length / textLen);
        const raceElapsed = Math.max(elapsedMin, 1 / 60);
        const curWpm = Math.round(raceTyped().length / 5 / raceElapsed);

        raceScene?.updateState({
          playerProgress: playerProg,
          botsProgress: nextBots,
          wpm: curWpm,
          nitroActive: raceNitro(),
          errorJitter: errorJitter(),
        });
      });
    }, 100);

    onCleanup(() => window.clearInterval(id));
  });

  const handleBossInput = (raw: string) => {
    const stage = currentStage();
    if (bossOutcome() !== null) return;

    const clipped = raw.slice(0, stage.text.length);
    const prev = bossTyped();
    if (bossStartedAt() === null && clipped.length > 0) {
      setBossStartedAt(Date.now());
    }

    const effVol = muted() ? 0 : volume();

    if (clipped.length > prev.length) {
      const added = clipped.slice(prev.length);
      let hadError = false;
      for (let i = 0; i < added.length; i++) {
        const idx = prev.length + i;
        const ok = added[i] === stage.text[idx];
        setBossTotalKeys((c) => c + 1);
        if (!ok) {
          setBossErrors((c) => c + 1);
          hadError = true;
        }
      }

      if (hadError) {
        setBossCombo(0);
        triggerShake();
        const now = Date.now();
        if (now - lastHeartDamageAt > 450) {
          lastHeartDamageAt = now;
          playDamageHeart(effVol);
          bossScene?.triggerBossAttack();
          setHearts((h) => {
            const rem = Math.max(0, h - 1);
            if (rem === 0) {
              const elapsedMin = Math.max(
                (Date.now() - (bossStartedAt() ?? Date.now())) / 60_000,
                1 / 60,
              );
              const wpm = Math.round(clipped.length / 5 / elapsedMin);
              const total = bossTotalKeys();
              const acc =
                total > 0
                  ? Math.round(((total - bossErrors()) / total) * 100)
                  : 0;
              setBossOutcome({ won: false, wpm, acc });
            }
            return rem;
          });
        }
      } else {
        playLaserHit(effVol);
        bossScene?.firePlayerLaser();
        setBossDanger((d) => Math.max(0, d - 6));
        setBossCombo((c) => {
          const next = c + added.length;
          if (next > 0 && next % 18 === 0) {
            setHearts((h) => {
              if (h < maxHearts()) {
                setHeartPulse(true);
                window.setTimeout(() => setHeartPulse(false), 500);
                playSuccessChime(effVol * 0.6);
                return h + 1;
              }
              return h;
            });
          }
          return next;
        });
      }
    }

    setBossTyped(clipped);
    bossScene?.setState(clipped.length / Math.max(1, stage.text.length), bossDanger() / 100);

    if (clipped.length >= stage.text.length && hearts() > 0) {
      playVictoryFanfare(effVol);
      bossScene?.triggerVictoryExplosion();
      const elapsedMin = Math.max(
        (Date.now() - (bossStartedAt() ?? Date.now())) / 60_000,
        1 / 60,
      );
      let correct = 0;
      for (let i = 0; i < stage.text.length; i++) {
        if (clipped[i] === stage.text[i]) correct++;
      }
      const wpm = Math.round(correct / 5 / elapsedMin);
      const total = Math.max(1, bossTotalKeys());
      const acc = Math.max(
        0,
        Math.min(100, Math.round(((total - bossErrors()) / total) * 100)),
      );
      setBossOutcome({ won: true, wpm, acc });
    }
  };

  const handleRaceInput = (raw: string) => {
    const target = currentRaceText();
    if (raceFinishedRank() !== null) return;

    const clipped = raw.slice(0, target.length);
    const prev = raceTyped();
    if (raceStartedAt() === null && clipped.length > 0) {
      const now = Date.now();
      setRaceStartedAt(now);
      setRaceNow(now);
    }

    const effVol = muted() ? 0 : volume();

    if (clipped.length > prev.length) {
      const added = clipped.slice(prev.length);
      let hadError = false;
      for (let i = 0; i < added.length; i++) {
        const idx = prev.length + i;
        const ok = added[i] === target[idx];
        setRaceTotalKeys((c) => c + 1);
        if (!ok) {
          setRaceErrors((c) => c + 1);
          hadError = true;
        }
      }

      if (hadError) {
        setRaceCombo(0);
        setRaceNitro(false);
        setErrorJitter(1);
        triggerShake();
        playDamageHeart(effVol * 0.7);
      } else {
        playLaserHit(effVol * 0.65);
        setRaceCombo((c) => {
          const next = c + added.length;
          if (next >= 12 && !raceNitro()) {
            setRaceNitro(true);
            playBoostWhoosh(effVol);
          }
          return next;
        });
      }
    }

    setRaceTyped(clipped);

    if (clipped.length >= target.length) {
      const playerProg = 1;
      const aheadBots = botProgress().filter((b) => b >= playerProg).length;
      const rank = aheadBots + 1;
      setRaceFinishedRank(rank);
      playVictoryFanfare(effVol);
      raceScene?.updateState({
        playerProgress: 1,
        botsProgress: botProgress(),
        wpm: liveRaceWpm(),
        nitroActive: true,
        errorJitter: 0,
      });
    }
  };

  const liveBossWpm = () => {
    const start = bossStartedAt();
    if (start === null) return 0;
    const min = Math.max((Date.now() - start) / 60_000, 1 / 60);
    return Math.round(bossTyped().length / 5 / min);
  };

  const liveRaceWpm = () => {
    const start = raceStartedAt();
    if (start === null) return 0;
    const min = Math.max((raceNow() - start) / 60_000, 1 / 60);
    return Math.round(raceTyped().length / 5 / min);
  };

  const liveRaceRank = () => {
    const fin = raceFinishedRank();
    if (fin !== null) return fin;
    const p = raceTyped().length / Math.max(1, currentRaceText().length);
    return botProgress().filter((b) => b > p).length + 1;
  };

  return (
    <Page id="games">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-16">
        {/* Vibrant Multi-Color 3D Arcade Header */}
        <div class="relative overflow-hidden rounded-3xl border border-cyan-500/25 bg-gradient-to-br from-slate-950 via-[#111936] to-[#1e1035] p-6 text-white shadow-2xl sm:p-8">
          <div class="pointer-events-none absolute -top-20 -left-16 h-64 w-64 rounded-full bg-rose-500/20 blur-3xl"></div>
          <div class="pointer-events-none absolute top-6 right-12 h-60 w-60 rounded-full bg-cyan-500/20 blur-3xl"></div>
          <div class="pointer-events-none absolute -bottom-24 right-1/3 h-64 w-64 rounded-full bg-emerald-500/15 blur-3xl"></div>

          <div class="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
            <div class="max-w-2xl">
              <div class="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-3.5 py-1 text-[11px] font-black tracking-wider text-emerald-300 uppercase">
                <Fa icon="fa-gamepad" />
                <span>Three.js 3D Interactive Arena</span>
              </div>
              <h1 class="text-2xl font-black tracking-tight text-white sm:text-4xl">
                3D Yozuv O&apos;yinlari &amp; Kiber Poyga
              </h1>
              <p class="mt-2 text-sm leading-relaxed text-slate-300">
                Yovuz kuchni yengish uchun yurakchalaringizni saqlab matnni yakunlang
                yoki Three.js 3D neon trassasida raqib mashinalardan o&apos;zib
                marra chizig&apos;ini birinchi kesib o&apos;ting.
              </p>
            </div>

            {/* Game Mode Tabs */}
            <div class="flex flex-wrap gap-2.5 rounded-2xl border border-white/15 bg-black/35 p-1.5 backdrop-blur-md">
              <button
                type="button"
                onClick={() => setMode("boss")}
                class={cn(
                  "flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs font-black transition-all sm:text-sm",
                  mode() === "boss"
                    ? "bg-gradient-to-r from-rose-600 via-fuchsia-600 to-indigo-600 text-white shadow-lg shadow-rose-500/30"
                    : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                )}
              >
                <Fa icon="fa-dragon" />
                <span>Yovuz Matn (❤️ Jon)</span>
              </button>

              <button
                type="button"
                onClick={() => setMode("race")}
                class={cn(
                  "flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-xs font-black transition-all sm:text-sm",
                  mode() === "race"
                    ? "bg-gradient-to-r from-emerald-500 via-cyan-500 to-blue-600 text-white shadow-lg shadow-cyan-500/30"
                    : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                )}
              >
                <Fa icon="fa-flag-checkered" />
                <span>3D Kiber Poyga</span>
              </button>
            </div>
          </div>

          {/* Language, Difficulty & Sound Controls */}
          <div class="relative z-10 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
            <div class="flex flex-wrap items-center gap-2">
              <div class="inline-flex rounded-xl border border-white/10 bg-black/30 p-0.5 text-xs font-bold">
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
                      onClick={() => setLang(l.id)}
                      class={cn(
                        "rounded-lg px-3 py-1.5 transition-colors",
                        lang() === l.id
                          ? "bg-cyan-500 text-slate-950 font-black"
                          : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                      )}
                    >
                      {l.label}
                    </button>
                  )}
                </For>
              </div>

              <div class="inline-flex rounded-xl border border-white/10 bg-black/30 p-0.5 text-xs font-bold">
                <For
                  each={[
                    { id: "easy" as const, label: "Oson" },
                    { id: "normal" as const, label: "O'rta" },
                    { id: "hard" as const, label: "Qiyin" },
                  ]}
                >
                  {(d) => (
                    <button
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      class={cn(
                        "rounded-lg px-3 py-1.5 transition-colors",
                        difficulty() === d.id
                          ? "bg-violet-500 text-white font-black"
                          : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                      )}
                    >
                      {d.label}
                    </button>
                  )}
                </For>
              </div>
            </div>

            <div class="flex items-center gap-3 rounded-xl border border-white/15 bg-black/30 px-3 py-1.5">
              <button
                type="button"
                aria-label={muted() ? "Ovozni yoqish" : "Ovozni o'chirish"}
                onClick={() => setMuted(!muted())}
                class={cn(
                  "grid h-7 w-7 place-items-center rounded-lg text-xs",
                  muted()
                    ? "bg-rose-500/25 text-rose-300"
                    : "bg-cyan-500/25 text-cyan-300",
                )}
              >
                <Fa icon={muted() ? "fa-volume-mute" : "fa-volume-up"} />
              </button>
              <input
                aria-label="O'yin ovozi"
                type="range"
                min="0"
                max="100"
                value={muted() ? 0 : Math.round(volume() * 100)}
                onInput={(e) => {
                  const v = Number(e.currentTarget.value) / 100;
                  setVolume(v);
                  if (v > 0 && muted()) setMuted(false);
                }}
                class="h-1.5 w-20 cursor-pointer accent-cyan-400"
              />
            </div>
          </div>
        </div>

        {/* MODE 1: YOVUZ MATN HUJUMI (THREE.JS BOSS + HEARTS) */}
        <Show when={mode() === "boss"}>
          <div class="flex flex-col gap-5">
            {/* 3D WebGL Boss Canvas with Live Hearts & Boss HP HUD */}
            <div class="relative overflow-hidden rounded-3xl border border-rose-500/30 bg-[#070913] shadow-2xl">
              <div
                ref={(el) => {
                  bossContainerRef = el;
                }}
                class="h-[270px] w-full sm:h-[320px]"
              ></div>

              {/* Top-left: Hearts (Jon) Display */}
              <div class="pointer-events-none absolute top-4 left-4 flex flex-col gap-2">
                <div
                  class={cn(
                    "flex items-center gap-2 rounded-2xl border border-white/15 bg-slate-950/80 px-4 py-2 backdrop-blur-md",
                    heartPulse() && "typex-heart-pulse border-emerald-400",
                  )}
                >
                  <span class="text-xs font-black tracking-wider text-slate-300 uppercase">
                    Jon:
                  </span>
                  <div class="flex items-center gap-1.5 text-lg">
                    <For each={Array.from({ length: maxHearts() })}>
                      {(_, idx) => (
                        <Fa
                          icon="fa-heart"
                          class={
                            idx() < hearts()
                              ? "text-rose-500 drop-shadow-[0_0_8px_rgba(244,63,94,0.85)] transition-transform"
                              : "text-slate-700"
                          }
                        />
                      )}
                    </For>
                  </div>
                  <span class="ml-1 text-xs font-black text-rose-300 tabular-nums">
                    {hearts()}/{maxHearts()}
                  </span>
                </div>

                <Show when={bossCombo() >= 5}>
                  <div class="inline-flex w-fit items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-3 py-1 text-xs font-black text-cyan-200 backdrop-blur-md">
                    <Fa icon="fa-bolt" />
                    <span>{bossCombo()}x Combo (18x = +1 ❤️)</span>
                  </div>
                </Show>
              </div>

              {/* Top-right: Boss HP & Villain Charge Meter */}
              <div class="pointer-events-none absolute top-4 right-4 flex w-56 flex-col gap-2 sm:w-64">
                <div class="rounded-2xl border border-rose-500/30 bg-slate-950/80 p-3 backdrop-blur-md">
                  <div class="flex items-center justify-between text-xs font-black">
                    <span class="text-rose-300">{currentStage().bossName}</span>
                    <span class="text-white tabular-nums">
                      {Math.max(
                        0,
                        100 -
                          Math.round(
                            (bossTyped().length /
                              Math.max(1, currentStage().text.length)) *
                              100,
                          ),
                      )}
                      % HP
                    </span>
                  </div>
                  <div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      class="h-full bg-gradient-to-r from-rose-500 via-fuchsia-500 to-amber-400 transition-all duration-150"
                      style={{
                        width: `${Math.max(
                          0,
                          100 -
                            (bossTyped().length /
                              Math.max(1, currentStage().text.length)) *
                              100,
                        )}%`,
                      }}
                    ></div>
                  </div>
                  <div class="mt-2 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span>Yovuz hujum quvvati</span>
                    <span
                      class={
                        bossDanger() > 75 ? "text-rose-400" : "text-amber-300"
                      }
                    >
                      {Math.round(bossDanger())}%
                    </span>
                  </div>
                  <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      class={cn(
                        "h-full transition-all duration-150",
                        bossDanger() > 75 ? "bg-rose-500" : "bg-amber-400",
                      )}
                      style={{ width: `${Math.min(100, bossDanger())}%` }}
                    ></div>
                  </div>
                </div>
              </div>

              {/* Bottom-left: Stage & Live WPM */}
              <div class="pointer-events-none absolute bottom-4 left-4 flex items-center gap-2">
                <span class="rounded-xl border border-indigo-400/30 bg-slate-950/80 px-3 py-1.5 text-xs font-black text-indigo-200 backdrop-blur-md">
                  {currentStage().title}
                </span>
                <span class="rounded-xl border border-emerald-400/30 bg-slate-950/80 px-3 py-1.5 text-xs font-black text-emerald-300 tabular-nums backdrop-blur-md">
                  {liveBossWpm()} WPM
                </span>
              </div>

              {/* Outcome Overlay inside 3D Arena */}
              <Show when={bossOutcome()}>
                {(out) => (
                  <div class="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-slate-950/85 p-6 text-center backdrop-blur-md">
                    <div
                      class={cn(
                        "grid h-16 w-16 place-items-center rounded-2xl text-3xl text-white shadow-lg",
                        out().won
                          ? "bg-gradient-to-br from-emerald-500 to-cyan-500"
                          : "bg-gradient-to-br from-rose-600 to-amber-600",
                      )}
                    >
                      <Fa icon={out().won ? "fa-trophy" : "fa-heart-broken"} />
                    </div>
                    <div>
                      <h2 class="text-2xl font-black text-white">
                        {out().won
                          ? "G'alaba! Yovuz kuch mag'lub etildi!"
                          : "Jon tugadi — Yovuz matn g'olib chiqdi!"}
                      </h2>
                      <p class="mt-1 text-sm text-slate-300">
                        Tezlik: <strong class="text-cyan-300">{out().wpm} WPM</strong>{" "}
                        · Aniqlik:{" "}
                        <strong class="text-emerald-300">{out().acc}%</strong>
                      </p>
                    </div>
                    <div class="flex flex-wrap justify-center gap-3">
                      <Show when={out().won}>
                        <button
                          type="button"
                          onClick={() =>
                            resetBossGame(
                              (bossStageIdx() + 1) % BOSS_STAGES[lang()].length,
                            )
                          }
                          class="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-6 py-3 text-sm font-black text-slate-950 shadow-lg"
                        >
                          Keyingi Bosqich →
                        </button>
                      </Show>
                      <button
                        type="button"
                        onClick={() => resetBossGame(bossStageIdx())}
                        class="rounded-xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-bold text-white hover:bg-white/20"
                      >
                        Qayta jang qilish
                      </button>
                    </div>
                  </div>
                )}
              </Show>
            </div>

            {/* Boss Villain Text Typing Prompt */}
            <div
              onClick={() => bossInputRef?.focus()}
              class={cn(
                "relative cursor-text rounded-3xl border-2 bg-bg/95 p-6 shadow-xl sm:p-8 transition-colors",
                shakeActive()
                  ? "typex-error-shake border-rose-500 bg-rose-500/10"
                  : inputFocused()
                    ? "border-indigo-500 shadow-indigo-500/15"
                    : "border-sub/20",
              )}
            >
              <input
                ref={(el) => {
                  bossInputRef = el;
                }}
                aria-label="Yovuz matnni terish maydoni"
                type="text"
                value={bossTyped()}
                onInput={(e) => handleBossInput(e.currentTarget.value)}
                onPaste={(e) => e.preventDefault()}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
                class="pointer-events-none absolute inset-0 h-full w-full opacity-0"
              />

              <Show when={!inputFocused() && bossOutcome() === null}>
                <div class="mb-3 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-rose-600 to-indigo-600 px-3.5 py-1 text-xs font-black text-white shadow-sm">
                  <Fa icon="fa-keyboard" />
                  <span>Jangni boshlash uchun matnni tering (xato = -1 ❤️)</span>
                </div>
              </Show>

              <div class="font-mono text-xl leading-relaxed tracking-wide break-words select-none sm:text-2xl">
                <For each={currentStage().text.split("")}>
                  {(char, idx) => {
                    const st = () => {
                      const cur = bossTyped();
                      if (idx() < cur.length) {
                        return cur[idx()] === char ? "correct" : "wrong";
                      }
                      if (idx() === cur.length) return "current";
                      return "pending";
                    };
                    return (
                      <span
                        class={cn(
                          "rounded px-[1.5px]",
                          st() === "correct" &&
                            "text-emerald-500 font-semibold",
                          st() === "wrong" && "bg-rose-600 font-bold text-white",
                          st() === "current" &&
                            "bg-cyan-500/25 font-black text-cyan-500 underline decoration-2",
                          st() === "pending" && "text-sub/50",
                        )}
                      >
                        <Show
                          when={char === " " && st() === "wrong"}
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
          </div>
        </Show>

        {/* MODE 2: 3D KIBER POYGA (THREE.JS RACING HIGHWAY) */}
        <Show when={mode() === "race"}>
          <div class="flex flex-col gap-5">
            {/* 3D WebGL Highway Canvas + Live Race HUD */}
            <div class="relative overflow-hidden rounded-3xl border border-cyan-500/30 bg-[#060b19] shadow-2xl">
              <div
                ref={(el) => {
                  raceContainerRef = el;
                }}
                class="h-[280px] w-full sm:h-[340px]"
              ></div>

              {/* Top-left: Live Position & Speedometer */}
              <div class="pointer-events-none absolute top-4 left-4 flex items-center gap-2.5">
                <div class="rounded-2xl border border-cyan-400/40 bg-slate-950/85 px-4 py-2 backdrop-blur-md">
                  <div class="text-[10px] font-bold text-slate-400 uppercase">
                    O&apos;rningiz
                  </div>
                  <div class="text-2xl font-black text-cyan-300 tabular-nums">
                    {liveRaceRank()}-o&apos;rin{" "}
                    <span class="text-xs text-slate-400">/ 4</span>
                  </div>
                </div>
                <div class="rounded-2xl border border-indigo-400/40 bg-slate-950/85 px-4 py-2 backdrop-blur-md">
                  <div class="text-[10px] font-bold text-slate-400 uppercase">
                    Tezlik
                  </div>
                  <div class="text-2xl font-black text-white tabular-nums">
                    {liveRaceWpm()}{" "}
                    <span class="text-xs text-indigo-300">WPM</span>
                  </div>
                </div>
                <Show when={raceNitro()}>
                  <div class="animate-pulse rounded-2xl border border-amber-400/50 bg-amber-500/20 px-3.5 py-2 text-xs font-black text-amber-300 backdrop-blur-md">
                    ⚡ NITRO TURBO! ({raceCombo()}x)
                  </div>
                </Show>
              </div>

              {/* Top-right: Mini Track Progress Bars for All 4 Cars */}
              <div class="pointer-events-none absolute top-4 right-4 hidden w-60 flex-col gap-1.5 rounded-2xl border border-white/15 bg-slate-950/85 p-3 text-[11px] font-bold backdrop-blur-md sm:flex">
                <div class="flex items-center justify-between text-cyan-300">
                  <span>Siz (Kiber-Bolit)</span>
                  <span>
                    {Math.round(
                      (raceTyped().length /
                        Math.max(1, currentRaceText().length)) *
                        100,
                    )}
                    %
                  </span>
                </div>
                <div class="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    class="h-full bg-cyan-400 transition-all duration-100"
                    style={{
                      width: `${Math.min(
                        100,
                        (raceTyped().length /
                          Math.max(1, currentRaceText().length)) *
                          100,
                      )}%`,
                    }}
                  ></div>
                </div>

                <For
                  each={[
                    { name: "Shadow Bot", color: "bg-amber-400", i: 0 },
                    { name: "Viper Bot", color: "bg-emerald-400", i: 1 },
                    { name: "Phantom Bot", color: "bg-rose-500", i: 2 },
                  ]}
                >
                  {(b) => (
                    <>
                      <div class="mt-1 flex items-center justify-between text-slate-300">
                        <span>{b.name}</span>
                        <span>
                          {Math.round((botProgress()[b.i] ?? 0) * 100)}%
                        </span>
                      </div>
                      <div class="h-1 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          class={cn("h-full transition-all duration-100", b.color)}
                          style={{
                            width: `${Math.round((botProgress()[b.i] ?? 0) * 100)}%`,
                          }}
                        ></div>
                      </div>
                    </>
                  )}
                </For>
              </div>

              {/* Race Finish Podium Overlay */}
              <Show when={raceFinishedRank() !== null}>
                <div class="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-slate-950/85 p-6 text-center backdrop-blur-md">
                  <div class="grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-amber-400 via-emerald-400 to-cyan-500 text-3xl text-slate-950 shadow-xl">
                    <Fa icon="fa-flag-checkered" />
                  </div>
                  <div>
                    <h2 class="text-2xl font-black text-white">
                      {raceFinishedRank() === 1
                        ? "Chempion! 1-o'rin bilan finishga yetdingiz!"
                        : `Poyga yakunlandi — ${raceFinishedRank()}-o'rin!`}
                    </h2>
                    <p class="mt-1 text-sm text-slate-300">
                      Tezlik:{" "}
                      <strong class="text-cyan-300">{liveRaceWpm()} WPM</strong>{" "}
                      · Aniqlik:{" "}
                      <strong class="text-emerald-300">
                        {raceTotalKeys() > 0
                          ? Math.round(
                              ((raceTotalKeys() - raceErrors()) /
                                raceTotalKeys()) *
                                100,
                            )
                          : 100}
                        %
                      </strong>
                    </p>
                  </div>
                  <div class="flex flex-wrap gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setRaceTextIdx((i) => i + 1);
                        resetRaceGame();
                      }}
                      class="rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 px-6 py-3 text-sm font-black text-slate-950 shadow-lg"
                    >
                      Yangi Trassa →
                    </button>
                    <button
                      type="button"
                      onClick={resetRaceGame}
                      class="rounded-xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-bold text-white"
                    >
                      Qayta Poyga
                    </button>
                  </div>
                </div>
              </Show>
            </div>

            {/* Race Prompt Box */}
            <div
              onClick={() => raceInputRef?.focus()}
              class={cn(
                "relative cursor-text rounded-3xl border-2 bg-bg/95 p-6 shadow-xl sm:p-8 transition-colors",
                shakeActive()
                  ? "typex-error-shake border-rose-500 bg-rose-500/10"
                  : inputFocused()
                    ? "border-cyan-500 shadow-cyan-500/15"
                    : "border-sub/20",
              )}
            >
              <input
                ref={(el) => {
                  raceInputRef = el;
                }}
                aria-label="Poyga matnini terish maydoni"
                type="text"
                value={raceTyped()}
                onInput={(e) => handleRaceInput(e.currentTarget.value)}
                onPaste={(e) => e.preventDefault()}
                onFocus={() => setInputFocused(true)}
                onBlur={() => setInputFocused(false)}
                autocomplete="off"
                autocapitalize="off"
                spellcheck={false}
                class="pointer-events-none absolute inset-0 h-full w-full opacity-0"
              />

              <Show when={!inputFocused() && raceFinishedRank() === null}>
                <div class="mb-3 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 to-cyan-500 px-3.5 py-1 text-xs font-black text-slate-950 shadow-sm">
                  <Fa icon="fa-tachometer-alt" />
                  <span>Poygani boshlash uchun klaviaturada yozishni boshlang!</span>
                </div>
              </Show>

              <div class="font-mono text-xl leading-relaxed tracking-wide break-words select-none sm:text-2xl">
                <For each={currentRaceText().split("")}>
                  {(char, idx) => {
                    const st = () => {
                      const cur = raceTyped();
                      if (idx() < cur.length) {
                        return cur[idx()] === char ? "correct" : "wrong";
                      }
                      if (idx() === cur.length) return "current";
                      return "pending";
                    };
                    return (
                      <span
                        class={cn(
                          "rounded px-[1.5px]",
                          st() === "correct" &&
                            "text-emerald-500 font-semibold",
                          st() === "wrong" && "bg-rose-600 font-bold text-white",
                          st() === "current" &&
                            "bg-cyan-500/25 font-black text-cyan-500 underline decoration-2",
                          st() === "pending" && "text-sub/50",
                        )}
                      >
                        <Show
                          when={char === " " && st() === "wrong"}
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
          </div>
        </Show>
      </div>
    </Page>
  );
}
