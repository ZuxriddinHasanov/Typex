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
  METEOR_WORDS,
  RACE_TRACK_TEXTS,
} from "../../../constants/game-texts";
import { getActivePage } from "../../../states/core";
import { cn } from "../../../utils/cn";
import {
  playBoostWhoosh,
  playDamageHeart,
  playExplosion8D,
  playLaserHit,
  playSuccessChime,
  playVictoryFanfare,
} from "../../../utils/typing-sfx";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";
import { BossDefenseScene } from "./BossDefenseScene";
import { CyberRaceScene } from "./CyberRaceScene";
import {
  type AsteroidProjection,
  MeteorDefenseScene,
} from "./MeteorDefenseScene";

type GameId = "boss" | "race" | "meteor";
type Difficulty = "easy" | "normal" | "hard";

const HEART_PRESETS: Record<
  Difficulty,
  { hearts: number; chargeMs: number; meteorSpeed: number; meteorInterval: number; label: string }
> = {
  easy: {
    hearts: 6,
    chargeMs: 15000,
    meteorSpeed: 0.8,
    meteorInterval: 2.3,
    label: "Oson (6 ❤️)",
  },
  normal: {
    hearts: 5,
    chargeMs: 10500,
    meteorSpeed: 1.05,
    meteorInterval: 1.8,
    label: "O'rta (5 ❤️)",
  },
  hard: {
    hearts: 3,
    chargeMs: 7500,
    meteorSpeed: 1.4,
    meteorInterval: 1.35,
    label: "Qiyin (3 ❤️)",
  },
};

const BOT_WPMS: Record<Difficulty, [number, number, number]> = {
  easy: [30, 48, 66],
  normal: [45, 72, 96],
  hard: [62, 90, 118],
};

export function GamesPage(): JSXElement {
  const [activeGame, setActiveGame] = createSignal<GameId | null>(null);
  const [lang, setLang] = createSignal<AcademyLanguage>("uzbek");
  const [difficulty, setDifficulty] = createSignal<Difficulty>("normal");

  // 8D Sound & Screen Effects
  const [muted, setMuted] = createSignal(false);
  const [volume, setVolume] = createSignal(0.8);
  const [shakeActive, setShakeActive] = createSignal(false);
  const [inputFocused, setInputFocused] = createSignal(false);

  // --- BOSS MODE STATE ---
  const [bossStageIdx, setBossStageIdx] = createSignal(0);
  const [hearts, setHearts] = createSignal(5);
  const [maxHearts, setMaxHearts] = createSignal(5);
  const [bossTyped, setBossTyped] = createSignal("");
  const [bossStartedAt, setBossStartedAt] = createSignal<number | null>(null);
  const [bossCombo, setBossCombo] = createSignal(0);
  const [bossErrors, setBossErrors] = createSignal(0);
  const [bossTotalKeys, setBossTotalKeys] = createSignal(0);
  const [bossDanger, setBossDanger] = createSignal(0);
  const [bossOutcome, setBossOutcome] = createSignal<
    null | { won: boolean; wpm: number; acc: number }
  >(null);
  const [heartPulse, setHeartPulse] = createSignal(false);

  // --- CYBER RACE MODE STATE ---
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

  // --- METEOR SHOWER MODE STATE ---
  const [meteorAsteroids, setMeteorAsteroids] = createSignal<
    AsteroidProjection[]
  >([]);
  const [meteorScore, setMeteorScore] = createSignal(0);
  const [meteorDestroyed, setMeteorDestroyed] = createSignal(0);
  const [meteorTotalWave, setMeteorTotalWave] = createSignal(18);
  const [meteorHearts, setMeteorHearts] = createSignal(5);
  const [meteorCombo, setMeteorCombo] = createSignal(0);
  const [meteorOutcome, setMeteorOutcome] = createSignal<
    null | { won: boolean; score: number; destroyed: number }
  >(null);

  let bossContainerRef: HTMLDivElement | undefined;
  let raceContainerRef: HTMLDivElement | undefined;
  let meteorContainerRef: HTMLDivElement | undefined;
  let bossInputRef: HTMLInputElement | undefined;
  let raceInputRef: HTMLInputElement | undefined;
  let meteorInputRef: HTMLInputElement | undefined;

  let bossScene: BossDefenseScene | undefined;
  let raceScene: CyberRaceScene | undefined;
  let meteorScene: MeteorDefenseScene | undefined;
  let lastHeartDamageAt = 0;
  let shakeTimer = 0;

  const currentStage = createMemo(() => {
    const stages = BOSS_STAGES[lang()];
    return (
      stages[bossStageIdx() % stages.length] ??
      stages[0] ??
      (BOSS_STAGES.uzbek[0] as NonNullable<(typeof stages)[number]>)
    );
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

  const resetBossGame = (stageIndex = 0) => {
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
    window.setTimeout(() => {
      if (bossInputRef) {
        bossInputRef.value = "";
        bossInputRef.focus();
      }
    }, 60);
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
    window.setTimeout(() => {
      if (raceInputRef) {
        raceInputRef.value = "";
        raceInputRef.focus();
      }
    }, 60);
  };

  const resetMeteorGame = () => {
    const preset = HEART_PRESETS[difficulty()];
    const words = METEOR_WORDS[lang()];
    setMaxHearts(preset.hearts);
    setMeteorHearts(preset.hearts);
    setMeteorScore(0);
    setMeteorDestroyed(0);
    setMeteorTotalWave(words.length);
    setMeteorCombo(0);
    setMeteorOutcome(null);
    meteorScene?.startWave(words, preset.meteorSpeed, preset.meteorInterval);
    window.setTimeout(() => {
      if (meteorInputRef) {
        meteorInputRef.value = "";
        meteorInputRef.focus();
      }
    }, 60);
  };

  const launchGame = (id: GameId) => {
    setActiveGame(id);
    if (id === "boss") resetBossGame(0);
    if (id === "race") resetRaceGame();
    if (id === "meteor") resetMeteorGame();
  };

  const exitGame = () => {
    setActiveGame(null);
  };

  // Exit fullscreen game automatically if navigating away from /games
  createEffect(() => {
    if (getActivePage() !== "games") {
      setActiveGame(null);
    }
  });

  // Mount Three.js Boss Defense Scene when activeGame === "boss"
  createEffect(() => {
    if (getActivePage() !== "games" || activeGame() !== "boss") return;
    if (!bossContainerRef) return;
    const scene = new BossDefenseScene(bossContainerRef);
    bossScene = scene;
    onCleanup(() => {
      scene.dispose();
      if (bossScene === scene) bossScene = undefined;
    });
  });

  // Mount Three.js Cyber Race Scene when activeGame === "race"
  createEffect(() => {
    if (getActivePage() !== "games" || activeGame() !== "race") return;
    if (!raceContainerRef) return;
    const scene = new CyberRaceScene(raceContainerRef);
    raceScene = scene;
    onCleanup(() => {
      scene.dispose();
      if (raceScene === scene) raceScene = undefined;
    });
  });

  // Mount Three.js Meteor Defense Scene when activeGame === "meteor"
  createEffect(() => {
    if (getActivePage() !== "games" || activeGame() !== "meteor") return;
    if (!meteorContainerRef) return;

    const preset = untrack(() => HEART_PRESETS[difficulty()]);
    const words = untrack(() => METEOR_WORDS[lang()]);

    const scene = new MeteorDefenseScene(
      meteorContainerRef,
      (_word, pan) => {
        untrack(() => {
          const effVol = muted() ? 0 : volume();
          playDamageHeart(effVol, pan);
          triggerShake();
          setMeteorCombo(0);
          setMeteorHearts((h) => {
            const rem = Math.max(0, h - 1);
            if (rem === 0) {
              scene.stop();
              setMeteorOutcome({
                won: false,
                score: meteorScore(),
                destroyed: meteorDestroyed(),
              });
            }
            return rem;
          });
        });
      },
      (items) => {
        setMeteorAsteroids(items);
      },
    );
    meteorScene = scene;
    scene.startWave(words, preset.meteorSpeed, preset.meteorInterval);

    onCleanup(() => {
      scene.dispose();
      if (meteorScene === scene) meteorScene = undefined;
    });
  });

  // Boss villain charge loop
  createEffect(() => {
    if (
      getActivePage() !== "games" ||
      activeGame() !== "boss" ||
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
            playDamageHeart(effVol, 0);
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

  // Race simulation loop
  createEffect(() => {
    if (
      getActivePage() !== "games" ||
      activeGame() !== "race" ||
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
          playDamageHeart(effVol, 0);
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
        const pan = bossScene?.firePlayerLaser() ?? 0;
        playLaserHit(effVol, pan);
        setBossDanger((d) => Math.max(0, d - 6.5));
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
    bossScene?.setState(
      clipped.length / Math.max(1, stage.text.length),
      bossDanger() / 100,
    );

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
        playDamageHeart(effVol * 0.75, -0.35);
      } else {
        playLaserHit(effVol * 0.55, (Math.random() - 0.5) * 0.5);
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
      const aheadBots = botProgress().filter((b) => b >= 1).length;
      setRaceFinishedRank(aheadBots + 1);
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

  const handleMeteorCharInput = (raw: string) => {
    if (!meteorScene || meteorOutcome() !== null || raw.length === 0) return;
    const ch = raw[raw.length - 1] ?? "";
    if (!ch || ch === " ") {
      if (meteorInputRef) meteorInputRef.value = "";
      return;
    }

    const effVol = muted() ? 0 : volume();
    const res = meteorScene.typeChar(ch);
    if (res.hit) {
      if (res.destroyed) {
        playExplosion8D(effVol, res.pan);
        const combo = meteorCombo() + 1;
        setMeteorCombo(combo);
        setMeteorScore((s) => s + 100 + combo * 10);
        setMeteorDestroyed((d) => d + 1);
        if (res.remainingCount === 0 && meteorHearts() > 0) {
          playVictoryFanfare(effVol);
          meteorScene.stop();
          setMeteorOutcome({
            won: true,
            score: meteorScore(),
            destroyed: meteorDestroyed(),
          });
        }
      } else {
        playLaserHit(effVol, res.pan);
      }
    } else {
      setMeteorCombo(0);
      triggerShake();
      playDamageHeart(effVol * 0.55, res.pan);
    }
    if (meteorInputRef) meteorInputRef.value = "";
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
      {/* AAA GAME LAUNCHER LOBBY (Each game runs in its own Dedicated 100% Fullscreen 3D World) */}
      <Show when={activeGame() === null}>
        <div class="mx-auto flex w-full max-w-6xl flex-col gap-7 pb-16">
          {/* Arcade Hub Header */}
          <div class="relative overflow-hidden rounded-3xl border border-cyan-500/25 bg-gradient-to-br from-[#050814] via-[#0e1733] to-[#1a0d30] p-6 text-white shadow-2xl sm:p-9">
            <div class="pointer-events-none absolute -top-24 left-1/4 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl"></div>
            <div class="pointer-events-none absolute -bottom-24 right-1/4 h-72 w-72 rounded-full bg-rose-500/15 blur-3xl"></div>

            <div class="relative z-10 flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
              <div>
                <div class="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-400/35 bg-cyan-400/10 px-3.5 py-1 text-[11px] font-black tracking-wider text-cyan-300 uppercase">
                  <Fa icon="fa-vr-cardboard" />
                  <span>Three.js 3D · 8D Stereo Audio Arena</span>
                </div>
                <h1 class="text-3xl font-black tracking-tight text-white sm:text-5xl">
                  3D Yozuv O&apos;yinlari Markazi
                </h1>
                <p class="mt-2.5 max-w-2xl text-sm leading-relaxed text-slate-300">
                  Har bir o&apos;yin alohida{" "}
                  <strong class="text-cyan-300">to&apos;liq ekranli 3D WebGL olam</strong>{" "}
                  va{" "}
                  <strong class="text-emerald-300">
                    8D fazoviy stereo ovoz
                  </strong>{" "}
                  bilan ishlaydi. O&apos;zingizga yoqqan o&apos;yinni tanlang va
                  jangni boshlang!
                </p>
              </div>

              {/* Language & Difficulty Controls */}
              <div class="flex flex-wrap items-center gap-2.5">
                <div class="inline-flex rounded-xl border border-white/15 bg-black/40 p-1 text-xs font-bold">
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
                          "rounded-lg px-3 py-1.5 transition-all",
                          lang() === l.id
                            ? "bg-cyan-500 font-black text-slate-950 shadow-md"
                            : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                        )}
                      >
                        {l.label}
                      </button>
                    )}
                  </For>
                </div>

                <div class="inline-flex rounded-xl border border-white/15 bg-black/40 p-1 text-xs font-bold">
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
                          "rounded-lg px-3 py-1.5 transition-all",
                          difficulty() === d.id
                            ? "bg-violet-500 font-black text-white shadow-md"
                            : "bg-transparent! text-slate-200 hover:bg-white/10! hover:text-white",
                        )}
                      >
                        {d.label}
                      </button>
                    )}
                  </For>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Dedicated AAA Fullscreen Game Portals */}
          <div class="grid gap-6 lg:grid-cols-3">
            {/* GAME 1: 3D CYBER DRIFT POYGA */}
            <div class="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-cyan-500/30 bg-gradient-to-b from-[#081329] via-[#070d1f] to-[#040712] p-6 text-white shadow-2xl transition-all hover:-translate-y-1 hover:border-cyan-400">
              <div class="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-cyan-500/25 blur-2xl transition-transform group-hover:scale-125"></div>
              <div>
                <div class="mb-4 flex items-center justify-between">
                  <span class="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-xl text-slate-950 shadow-lg shadow-cyan-500/30">
                    <Fa icon="fa-flag-checkered" />
                  </span>
                  <span class="rounded-full border border-cyan-400/40 bg-cyan-500/15 px-3 py-1 text-[10px] font-black tracking-wider text-cyan-300 uppercase">
                    3D Superkar Poygasi
                  </span>
                </div>
                <h2 class="text-2xl font-black text-white">
                  Cyber Drift: 3D Poyga
                </h2>
                <p class="mt-2 text-xs leading-relaxed text-slate-300">
                  Neon shahar osmono&apos;par binolari orasidagi ho&apos;l
                  trassada 3 ta raqib superkar bilan poyga! WPM tezligingiz
                  dvigatel quvvatini oshiradi va 12x kombo Nitro Turbo yoqadi.
                </p>
                <div class="mt-4 flex flex-wrap gap-1.5 text-[10px] font-bold text-cyan-200">
                  <span class="rounded-md bg-white/10 px-2 py-1">4 ta 3D Superkar</span>
                  <span class="rounded-md bg-white/10 px-2 py-1">8D Stereo Turbo</span>
                  <span class="rounded-md bg-white/10 px-2 py-1">FOV Tezlik Effekti</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => launchGame("race")}
                class="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600 py-3.5 text-sm font-black text-white shadow-xl shadow-cyan-500/25 transition-all hover:opacity-95"
              >
                <Fa icon="fa-play" />
                <span>Poygani Boshlash →</span>
              </button>
            </div>

            {/* GAME 2: YOVUZ KUCH QAMALI (3D BOSS + HEARTS) */}
            <div class="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-rose-500/30 bg-gradient-to-b from-[#1f0a1c] via-[#13091f] to-[#070510] p-6 text-white shadow-2xl transition-all hover:-translate-y-1 hover:border-rose-400">
              <div class="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-rose-500/25 blur-2xl transition-transform group-hover:scale-125"></div>
              <div>
                <div class="mb-4 flex items-center justify-between">
                  <span class="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-rose-500 to-purple-600 text-xl text-white shadow-lg shadow-rose-500/30">
                    <Fa icon="fa-dragon" />
                  </span>
                  <span class="rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 text-[10px] font-black tracking-wider text-rose-300 uppercase">
                    ❤️ Yurakchali 3D Jang
                  </span>
                </div>
                <h2 class="text-2xl font-black text-white">
                  Yovuz Matn: 3D Qamal
                </h2>
                <p class="mt-2 text-xs leading-relaxed text-slate-300">
                  Kosmik kemangiz bilan bahaybat zirhli Yovuz Dron-Boss ga qarshi
                  jang qiling. Har bir aniq harf lazer otadi; xato qilish esa
                  yurakchangizni (❤️) yo&apos;qotadi.
                </p>
                <div class="mt-4 flex flex-wrap gap-1.5 text-[10px] font-bold text-rose-200">
                  <span class="rounded-md bg-white/10 px-2 py-1">Kosmik Kema & Boss</span>
                  <span class="rounded-md bg-white/10 px-2 py-1">18x Kombo = +1 ❤️</span>
                  <span class="rounded-md bg-white/10 px-2 py-1">8D Plazma Zarbalari</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => launchGame("boss")}
                class="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-500 via-fuchsia-600 to-purple-600 py-3.5 text-sm font-black text-white shadow-xl shadow-rose-500/25 transition-all hover:opacity-95"
              >
                <Fa icon="fa-crosshairs" />
                <span>Jangga Kirish →</span>
              </button>
            </div>

            {/* GAME 3: 3D METEORIT YOMG'IRI */}
            <div class="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-b from-[#061d1c] via-[#07131e] to-[#040710] p-6 text-white shadow-2xl transition-all hover:-translate-y-1 hover:border-emerald-400">
              <div class="pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full bg-emerald-500/25 blur-2xl transition-transform group-hover:scale-125"></div>
              <div>
                <div class="mb-4 flex items-center justify-between">
                  <span class="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-xl text-slate-950 shadow-lg shadow-emerald-500/30">
                    <Fa icon="fa-meteor" />
                  </span>
                  <span class="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-[10px] font-black tracking-wider text-emerald-300 uppercase">
                    Orbital Himoya 3D
                  </span>
                </div>
                <h2 class="text-2xl font-black text-white">
                  Meteorit Yomg&apos;iri 3D
                </h2>
                <p class="mt-2 text-xs leading-relaxed text-slate-300">
                  Koinotdan qalqon tomon uchib kelayotgan 3D meteoritlarni
                  ustidagi so&apos;zlarni tez terib havoda portlatib yuboring —
                  birortasi yerga tushmasin!
                </p>
                <div class="mt-4 flex flex-wrap gap-1.5 text-[10px] font-bold text-emerald-200">
                  <span class="rounded-md bg-white/10 px-2 py-1">Jonli 3D Tracking</span>
                  <span class="rounded-md bg-white/10 px-2 py-1">8D Chap/O&apos;ng Portlash</span>
                  <span class="rounded-md bg-white/10 px-2 py-1">To&apos;lqinli Hujum</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => launchGame("meteor")}
                class="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-400 via-teal-500 to-cyan-600 py-3.5 text-sm font-black text-slate-950 shadow-xl shadow-emerald-500/25 transition-all hover:opacity-95"
              >
                <Fa icon="fa-shield-alt" />
                <span>Qalqonni Himoya Qilish →</span>
              </button>
            </div>
          </div>
        </div>
      </Show>

      {/* ================================================================= */}
      {/* 100% FULLSCREEN DEDICATED 3D GAME VIEWPORTS                       */}
      {/* ================================================================= */}
      <Show when={activeGame() !== null}>
        <div
          class={cn(
            "fixed inset-0 z-[150] overflow-hidden bg-[#040611] text-white select-none",
            shakeActive() && "ring-8 ring-inset ring-rose-500/70 typex-error-shake",
          )}
        >
          {/* FULLSCREEN THREE.JS CANVAS LAYER */}
          <Show when={activeGame() === "boss"}>
            <div
              ref={(el) => {
                bossContainerRef = el;
              }}
              class="absolute inset-0 h-full w-full"
            ></div>
          </Show>

          <Show when={activeGame() === "race"}>
            <div
              ref={(el) => {
                raceContainerRef = el;
              }}
              class="absolute inset-0 h-full w-full"
            ></div>
          </Show>

          <Show when={activeGame() === "meteor"}>
            <div
              ref={(el) => {
                meteorContainerRef = el;
              }}
              class="absolute inset-0 h-full w-full"
            ></div>
          </Show>

          {/* FLOATING TOP TELEMETRY BAR OVER 3D CANVAS */}
          <header class="pointer-events-auto absolute top-4 right-4 left-4 z-30 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <button
                type="button"
                onClick={exitGame}
                class="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/75 px-3.5 py-2 text-xs font-black text-white backdrop-blur-md transition-colors hover:border-cyan-400"
              >
                <Fa icon="fa-arrow-left" />
                <span>O&apos;yinlar</span>
              </button>

              {/* Game-Specific Left Telemetry */}
              <Show when={activeGame() === "boss"}>
                <div
                  class={cn(
                    "flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/75 px-3.5 py-2 backdrop-blur-md",
                    heartPulse() && "typex-heart-pulse border-emerald-400",
                  )}
                >
                  <span class="text-[11px] font-black text-slate-300 uppercase">
                    Jon:
                  </span>
                  <div class="flex items-center gap-1 text-base">
                    <For each={Array.from({ length: maxHearts() })}>
                      {(_, idx) => (
                        <Fa
                          icon="fa-heart"
                          class={
                            idx() < hearts()
                              ? "text-rose-500 drop-shadow-[0_0_8px_rgba(244,63,94,0.9)]"
                              : "text-slate-700"
                          }
                        />
                      )}
                    </For>
                  </div>
                  <span class="text-xs font-black text-rose-300 tabular-nums">
                    {hearts()}/{maxHearts()}
                  </span>
                </div>
                <Show when={bossCombo() >= 3}>
                  <div class="rounded-xl border border-cyan-400/40 bg-cyan-500/20 px-3 py-1.5 text-xs font-black text-cyan-200 backdrop-blur-md">
                    ⚡ {bossCombo()}x
                  </div>
                </Show>
              </Show>

              <Show when={activeGame() === "race"}>
                <div class="flex items-center gap-2">
                  <div class="rounded-xl border border-cyan-400/40 bg-slate-950/80 px-3.5 py-1.5 backdrop-blur-md">
                    <span class="text-[10px] font-bold text-slate-400 uppercase">
                      O&apos;rin:{" "}
                    </span>
                    <span class="text-lg font-black text-cyan-300 tabular-nums">
                      {liveRaceRank()}/4
                    </span>
                  </div>
                  <div class="rounded-xl border border-indigo-400/40 bg-slate-950/80 px-3.5 py-1.5 backdrop-blur-md">
                    <span class="text-lg font-black text-white tabular-nums">
                      {liveRaceWpm()}{" "}
                    </span>
                    <span class="text-[10px] font-bold text-indigo-300">WPM</span>
                  </div>
                  <Show when={raceNitro()}>
                    <div class="animate-pulse rounded-xl border border-amber-400/50 bg-amber-500/25 px-3 py-1.5 text-xs font-black text-amber-300 backdrop-blur-md">
                      ⚡ NITRO ({raceCombo()}x)
                    </div>
                  </Show>
                </div>
              </Show>

              <Show when={activeGame() === "meteor"}>
                <div class="flex items-center gap-2">
                  <div class="flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-slate-950/80 px-3.5 py-2 backdrop-blur-md">
                    <For each={Array.from({ length: maxHearts() })}>
                      {(_, idx) => (
                        <Fa
                          icon="fa-heart"
                          class={
                            idx() < meteorHearts()
                              ? "text-rose-500"
                              : "text-slate-700"
                          }
                        />
                      )}
                    </For>
                  </div>
                  <div class="rounded-xl border border-emerald-400/35 bg-slate-950/80 px-3.5 py-2 text-xs font-black text-emerald-300 tabular-nums backdrop-blur-md">
                    Ball: {meteorScore()} · {meteorDestroyed()}/{meteorTotalWave()}
                  </div>
                </div>
              </Show>
            </div>

            {/* Right Controls: Boss HP / Rivals + 8D Audio Slider */}
            <div class="flex items-center gap-2.5">
              <Show when={activeGame() === "boss"}>
                <div class="w-48 rounded-xl border border-rose-500/35 bg-slate-950/80 px-3.5 py-2 backdrop-blur-md sm:w-60">
                  <div class="flex items-center justify-between text-[11px] font-black">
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
                      % HP · {liveBossWpm()} WPM
                    </span>
                  </div>
                  <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      class="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-150"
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
                </div>
              </Show>

              <Show when={activeGame() === "race"}>
                <div class="hidden items-center gap-3 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 text-[11px] font-bold backdrop-blur-md md:flex">
                  <span class="text-cyan-300">
                    Siz{" "}
                    {Math.round(
                      (raceTyped().length /
                        Math.max(1, currentRaceText().length)) *
                        100,
                    )}
                    %
                  </span>
                  <span class="text-amber-300">
                    Shadow {Math.round((botProgress()[0] ?? 0) * 100)}%
                  </span>
                  <span class="text-emerald-300">
                    Viper {Math.round((botProgress()[1] ?? 0) * 100)}%
                  </span>
                  <span class="text-rose-400">
                    Phantom {Math.round((botProgress()[2] ?? 0) * 100)}%
                  </span>
                </div>
              </Show>

              {/* 8D Sound Mute & Volume */}
              <div class="flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/80 px-3 py-1.5 backdrop-blur-md">
                <button
                  type="button"
                  aria-label="8D Ovozni yoqish/o'chirish"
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
                <span class="hidden text-[10px] font-black text-cyan-300 sm:inline">
                  8D
                </span>
                <input
                  aria-label="8D Ovoz balandligi"
                  type="range"
                  min="0"
                  max="100"
                  value={muted() ? 0 : Math.round(volume() * 100)}
                  onInput={(e) => {
                    const v = Number(e.currentTarget.value) / 100;
                    setVolume(v);
                    if (v > 0 && muted()) setMuted(false);
                  }}
                  class="h-1.5 w-16 cursor-pointer accent-cyan-400"
                />
              </div>
            </div>
          </header>

          {/* 3D ASTEROID WORD LABELS PROJECTED OVER LIVE WEBGL CANVAS */}
          <Show when={activeGame() === "meteor"}>
            <div class="pointer-events-none absolute inset-0 z-20">
              <For each={meteorAsteroids()}>
                {(ast) => (
                  <div
                    style={{
                      left: `${ast.screenX}%`,
                      top: `${ast.screenY}%`,
                    }}
                    class={cn(
                      "absolute -translate-x-1/2 -translate-y-full rounded-xl border px-3 py-1 font-mono text-sm font-black shadow-xl backdrop-blur-md transition-colors",
                      ast.locked
                        ? "border-cyan-300 bg-cyan-950/95 text-white ring-2 ring-cyan-400/60"
                        : "border-amber-400/65 bg-slate-950/90 text-amber-200",
                    )}
                  >
                    <span class="text-emerald-400">
                      {ast.word.slice(0, ast.typedLen)}
                    </span>
                    <span>{ast.word.slice(ast.typedLen)}</span>
                  </div>
                )}
              </For>
            </div>
          </Show>

          {/* FLOATING COCKPIT GLASS VISOR AT BOTTOM OF 3D SCENE */}
          <div class="pointer-events-auto absolute right-4 bottom-5 left-4 z-30 mx-auto max-w-4xl">
            <Show when={activeGame() === "boss" && bossOutcome() === null}>
              <div
                onClick={() => bossInputRef?.focus()}
                class={cn(
                  "relative cursor-text rounded-2xl border bg-slate-950/82 p-5 shadow-2xl backdrop-blur-xl transition-colors",
                  inputFocused()
                    ? "border-cyan-400/60"
                    : "border-white/20",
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
                <div class="font-mono text-lg leading-relaxed tracking-wide break-words select-none sm:text-xl">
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
                            st() === "correct" && "text-emerald-400 font-semibold",
                            st() === "wrong" && "bg-rose-600 font-bold text-white",
                            st() === "current" &&
                              "bg-cyan-500/35 font-black text-cyan-200 underline decoration-cyan-400 decoration-2",
                            st() === "pending" && "text-slate-400",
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
            </Show>

            <Show when={activeGame() === "race" && raceFinishedRank() === null}>
              <div
                onClick={() => raceInputRef?.focus()}
                class={cn(
                  "relative cursor-text rounded-2xl border bg-slate-950/82 p-5 shadow-2xl backdrop-blur-xl transition-colors",
                  inputFocused()
                    ? "border-cyan-400/60"
                    : "border-white/20",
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
                <div class="font-mono text-lg leading-relaxed tracking-wide break-words select-none sm:text-xl">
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
                            st() === "correct" && "text-emerald-400 font-semibold",
                            st() === "wrong" && "bg-rose-600 font-bold text-white",
                            st() === "current" &&
                              "bg-cyan-500/35 font-black text-cyan-200 underline decoration-cyan-400 decoration-2",
                            st() === "pending" && "text-slate-400",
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
            </Show>

            <Show when={activeGame() === "meteor" && meteorOutcome() === null}>
              <div
                onClick={() => meteorInputRef?.focus()}
                class="relative flex cursor-text items-center justify-between gap-4 rounded-2xl border border-emerald-400/35 bg-slate-950/82 px-5 py-3.5 backdrop-blur-xl"
              >
                <input
                  ref={(el) => {
                    meteorInputRef = el;
                  }}
                  aria-label="Meteorit so'zlarini terish maydoni"
                  type="text"
                  onInput={(e) => handleMeteorCharInput(e.currentTarget.value)}
                  onPaste={(e) => e.preventDefault()}
                  autocomplete="off"
                  autocapitalize="off"
                  spellcheck={false}
                  class="pointer-events-none absolute inset-0 h-full w-full opacity-0"
                />
                <div class="flex items-center gap-2.5 text-xs font-bold text-emerald-300">
                  <Fa icon="fa-crosshairs" />
                  <span>
                    Uchayotgan meteoritlardagi so&apos;zni to&apos;g&apos;ridan-to&apos;g&apos;ri
                    klaviaturada tering — lazer avtomatik nishonga oladi!
                  </span>
                </div>
                <span class="rounded-lg bg-emerald-500/20 px-3 py-1 text-xs font-black text-emerald-300">
                  Kombo: {meteorCombo()}x
                </span>
              </div>
            </Show>
          </div>

          {/* FULLSCREEN GAME OVER / VICTORY MODALS */}
          <Show when={activeGame() === "boss" && bossOutcome()}>
            {(out) => (
              <div class="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-slate-950/85 p-6 text-center backdrop-blur-lg">
                <div
                  class={cn(
                    "grid h-20 w-20 place-items-center rounded-3xl text-4xl text-white shadow-2xl",
                    out().won
                      ? "bg-gradient-to-br from-emerald-400 to-cyan-500"
                      : "bg-gradient-to-br from-rose-600 to-amber-500",
                  )}
                >
                  <Fa icon={out().won ? "fa-trophy" : "fa-heart-broken"} />
                </div>
                <div>
                  <h2 class="text-3xl font-black text-white">
                    {out().won
                      ? "G'alaba! Yovuz Boss yo'q qilindi!"
                      : "Jon tugadi — Qalqon sinib ketdi!"}
                  </h2>
                  <p class="mt-2 text-base text-slate-300">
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
                      class="rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 px-7 py-3.5 text-sm font-black text-slate-950 shadow-xl"
                    >
                      Keyingi Bosqich →
                    </button>
                  </Show>
                  <button
                    type="button"
                    onClick={() => resetBossGame(bossStageIdx())}
                    class="rounded-2xl bg-white/15 px-7 py-3.5 text-sm font-black text-white hover:bg-white/25"
                  >
                    Qayta Jang Qilish
                  </button>
                  <button
                    type="button"
                    onClick={exitGame}
                    class="rounded-2xl border border-white/20 bg-transparent! px-6 py-3.5 text-sm font-bold text-slate-300 hover:text-white"
                  >
                    O&apos;yinlar Markazi
                  </button>
                </div>
              </div>
            )}
          </Show>

          <Show when={activeGame() === "race" && raceFinishedRank() !== null}>
            <div class="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-slate-950/85 p-6 text-center backdrop-blur-lg">
              <div class="grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-amber-400 via-emerald-400 to-cyan-500 text-4xl text-slate-950 shadow-2xl">
                <Fa icon="fa-flag-checkered" />
              </div>
              <div>
                <h2 class="text-3xl font-black text-white">
                  {raceFinishedRank() === 1
                    ? "Chempion! 1-o'rin bilan finishga yetdingiz!"
                    : `Finish! ${raceFinishedRank()}-o'rinni egalladingiz!`}
                </h2>
                <p class="mt-2 text-base text-slate-300">
                  Tezlik:{" "}
                  <strong class="text-cyan-300">{liveRaceWpm()} WPM</strong> ·
                  Aniqlik:{" "}
                  <strong class="text-emerald-300">
                    {raceTotalKeys() > 0
                      ? Math.round(
                          ((raceTotalKeys() - raceErrors()) / raceTotalKeys()) *
                            100,
                        )
                      : 100}
                    %
                  </strong>
                </p>
              </div>
              <div class="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setRaceTextIdx((i) => i + 1);
                    resetRaceGame();
                  }}
                  class="rounded-2xl bg-gradient-to-r from-cyan-400 to-blue-600 px-7 py-3.5 text-sm font-black text-white shadow-xl"
                >
                  Yangi Trassa →
                </button>
                <button
                  type="button"
                  onClick={resetRaceGame}
                  class="rounded-2xl bg-white/15 px-7 py-3.5 text-sm font-black text-white hover:bg-white/25"
                >
                  Qayta Poyga
                </button>
                <button
                  type="button"
                  onClick={exitGame}
                  class="rounded-2xl border border-white/20 bg-transparent! px-6 py-3.5 text-sm font-bold text-slate-300 hover:text-white"
                >
                  O&apos;yinlar Markazi
                </button>
              </div>
            </div>
          </Show>

          <Show when={activeGame() === "meteor" && meteorOutcome()}>
            {(out) => (
              <div class="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-slate-950/85 p-6 text-center backdrop-blur-lg">
                <div
                  class={cn(
                    "grid h-20 w-20 place-items-center rounded-3xl text-4xl text-white shadow-2xl",
                    out().won
                      ? "bg-gradient-to-br from-emerald-400 to-teal-500"
                      : "bg-gradient-to-br from-rose-600 to-orange-500",
                  )}
                >
                  <Fa icon={out().won ? "fa-shield-alt" : "fa-meteor"} />
                </div>
                <div>
                  <h2 class="text-3xl font-black text-white">
                    {out().won
                      ? "Orbital Qalqon Saqlab Qolindi!"
                      : "Qalqon Quladi — Meteoritlar Yerni Urdi!"}
                  </h2>
                  <p class="mt-2 text-base text-slate-300">
                    Ball:{" "}
                    <strong class="text-emerald-300">{out().score}</strong> ·
                    Yo&apos;q qilingan meteoritlar:{" "}
                    <strong class="text-cyan-300">{out().destroyed}</strong>
                  </p>
                </div>
                <div class="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetMeteorGame}
                    class="rounded-2xl bg-gradient-to-r from-emerald-400 to-cyan-500 px-7 py-3.5 text-sm font-black text-slate-950 shadow-xl"
                  >
                    Qayta O&apos;ynash
                  </button>
                  <button
                    type="button"
                    onClick={exitGame}
                    class="rounded-2xl border border-white/20 bg-transparent! px-6 py-3.5 text-sm font-bold text-slate-300 hover:text-white"
                  >
                    O&apos;yinlar Markazi
                  </button>
                </div>
              </div>
            )}
          </Show>
        </div>
      </Show>
    </Page>
  );
}
