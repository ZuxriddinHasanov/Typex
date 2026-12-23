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
  untrack,
} from "solid-js";

import Ape from "../../../ape";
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
  startEngine8D,
  stopEngine8D,
  updateEngine8D,
} from "../../../utils/typing-sfx";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";
import { TypeXAdSlot } from "../../common/TypeXAdSlot";
import { BossDefenseScene } from "./BossDefenseScene";
import { CyberRaceScene } from "./CyberRaceScene";
import {
  type AsteroidProjection,
  MeteorDefenseScene,
} from "./MeteorDefenseScene";

type GameId = "boss" | "race" | "meteor";
type Difficulty = "easy" | "normal" | "hard";

const DEFAULT_GAMES = [
  {
    id: "race",
    slug: "race",
    title: "Cyber Drift: 3D Poyga",
    subtitle: "Burilishli trassada 3D superkarlar poygasi",
    badge: "3D Superkar",
    isEnabled: true,
    sortOrder: 1,
  },
  {
    id: "boss",
    slug: "boss",
    title: "Yovuz Matn: 3D Qamal",
    subtitle: "Zirhli kosmik Boss ga qarshi ❤️ jang",
    badge: "Yurakchali 3D",
    isEnabled: true,
    sortOrder: 2,
  },
  {
    id: "meteor",
    slug: "meteor",
    title: "Meteorit Yomg'iri 3D",
    subtitle: "Orbital qalqonni uchuvchi meteorlardan asrang",
    badge: "Orbital 3D",
    isEnabled: true,
    sortOrder: 3,
  },
];

const HEART_PRESETS: Record<
  Difficulty,
  {
    hearts: number;
    chargeMs: number;
    meteorSpeed: number;
    meteorInterval: number;
    meteorMaxActive: number;
    meteorWaveSize: number;
    label: string;
  }
> = {
  easy: {
    hearts: 6,
    chargeMs: 15000,
    meteorSpeed: 0.42,
    meteorInterval: 3.4,
    meteorMaxActive: 2,
    meteorWaveSize: 10,
    label: "Oson",
  },
  normal: {
    hearts: 5,
    chargeMs: 11000,
    meteorSpeed: 0.56,
    meteorInterval: 2.6,
    meteorMaxActive: 3,
    meteorWaveSize: 12,
    label: "O'rta",
  },
  hard: {
    hearts: 4,
    chargeMs: 8000,
    meteorSpeed: 0.78,
    meteorInterval: 1.9,
    meteorMaxActive: 4,
    meteorWaveSize: 15,
    label: "Qiyin",
  },
};

const BOT_WPMS: Record<Difficulty, [number, number, number]> = {
  easy: [30, 48, 66],
  normal: [45, 72, 96],
  hard: [62, 90, 118],
};

function getPlayerLabel(): string {
  return (localStorage.getItem("guest_name") || "Mehmon").trim() || "Mehmon";
}

export function GamesPage(): JSXElement {
  const [activeGame, setActiveGame] = createSignal<GameId | null>(null);
  const [lang, setLang] = createSignal<AcademyLanguage>("uzbek");
  const [difficulty, setDifficulty] = createSignal<Difficulty>("normal");

  const gamesQuery = createQuery(() => ({
    queryKey: ["public", "games"],
    queryFn: async () => {
      const r = await Ape.public.getGames();
      return r.status === 200 ? r.body.data : DEFAULT_GAMES;
    },
  }));

  const visibleGames = createMemo(() => {
    const list = gamesQuery.data;
    if (list && list.length > 0) return list.filter((g) => g.isEnabled);
    return DEFAULT_GAMES;
  });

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

  const recordScore = (
    gameId: string,
    wpm: number,
    score: number,
    won: boolean,
    rankOrStage: string,
  ) => {
    void Ape.public
      .submitGameScore({
        body: {
          gameId,
          playerName: getPlayerLabel(),
          wpm: Math.max(0, Math.round(wpm)),
          score: Math.max(0, Math.round(score)),
          won,
          rankOrStage,
          language: lang(),
        },
      })
      .catch(() => undefined);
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

  let cataclysmTimer = 0;
  const clearMeteorLossTimer = () => window.clearTimeout(cataclysmTimer);
  const showMeteorLossOverlay = (snapScore: number, snapDestroyed: number) => {
    window.clearTimeout(cataclysmTimer);
    cataclysmTimer = window.setTimeout(
      () =>
        setMeteorOutcome({
          won: false,
          score: snapScore,
          destroyed: snapDestroyed,
        }),
      950,
    );
  };

  const resetMeteorGame = () => {
    clearMeteorLossTimer();
    const preset = HEART_PRESETS[difficulty()];
    const waveWords = METEOR_WORDS[lang()].slice(0, preset.meteorWaveSize);
    setMaxHearts(preset.hearts);
    setMeteorHearts(preset.hearts);
    setMeteorScore(0);
    setMeteorDestroyed(0);
    setMeteorTotalWave(waveWords.length);
    setMeteorCombo(0);
    setMeteorOutcome(null);
    meteorScene?.startWave(
      waveWords,
      preset.meteorSpeed,
      preset.meteorInterval,
      preset.meteorMaxActive,
    );
    window.setTimeout(() => {
      if (meteorInputRef) {
        meteorInputRef.value = "";
        meteorInputRef.focus();
      }
    }, 60);
  };

  const launchGame = (id: GameId) => {
    setActiveGame(id);
    startEngine8D(muted() ? 0 : volume());
    if (id === "boss") resetBossGame(0);
    if (id === "race") resetRaceGame();
    if (id === "meteor") resetMeteorGame();
  };

  const exitGame = () => {
    stopEngine8D();
    setActiveGame(null);
  };

  createEffect(() => {
    if (getActivePage() !== "games") {
      stopEngine8D();
      setActiveGame(null);
    }
  });

  onCleanup(() => stopEngine8D());

  // Mount Three.js Boss Defense Scene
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

  // Mount Three.js Cyber Race Scene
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

  // Mount Three.js Meteor Defense Scene
  createEffect(() => {
    if (getActivePage() !== "games" || activeGame() !== "meteor") return;
    if (!meteorContainerRef) return;

    const preset = untrack(() => HEART_PRESETS[difficulty()]);
    const allWords = untrack(() => METEOR_WORDS[lang()]);
    const waveWords = allWords.slice(0, preset.meteorWaveSize);
    untrack(() => setMeteorTotalWave(waveWords.length));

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
              const snapScore = meteorScore();
              const snapDestroyed = meteorDestroyed();
              const snapWave = meteorTotalWave();
              scene.triggerCityCataclysm();
              playExplosion8D(effVol, 0);
              recordScore(
                "meteor",
                snapDestroyed * 5,
                snapScore,
                false,
                `${snapDestroyed}/${snapWave}`,
              );
              showMeteorLossOverlay(snapScore, snapDestroyed);
            }
            return rem;
          });
        });
      },
      (items) => setMeteorAsteroids(items),
    );
    meteorScene = scene;
    scene.startWave(
      waveWords,
      preset.meteorSpeed,
      preset.meteorInterval,
      preset.meteorMaxActive,
    );

    onCleanup(() => {
      clearMeteorLossTimer();
      scene.dispose();
      if (meteorScene === scene) meteorScene = undefined;
    });
  });

  // Boss villain loop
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
                recordScore(
                  "boss",
                  wpm,
                  acc * 10,
                  false,
                  currentStage().title,
                );
              }
              return rem;
            });
            return 0;
          }
          return next;
        });
        const textLen = Math.max(1, currentStage().text.length);
        bossScene?.setState(bossTyped().length / textLen, bossDanger() / 100);
        updateEngine8D(
          liveBossWpm(),
          bossCombo() >= 10,
          Math.sin(performance.now() * 0.002) * 0.45,
          muted() ? 0 : volume(),
        );
      });
    }, stepMs);

    onCleanup(() => window.clearInterval(id));
  });

  // Race simulation + 8D Engine Sweep along road turns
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

        updateEngine8D(
          curWpm,
          raceNitro(),
          raceScene?.getTurnPan() ?? 0,
          muted() ? 0 : volume(),
        );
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
              recordScore("boss", wpm, acc * 10, false, stage.title);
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
      recordScore("boss", wpm, acc * 10, true, stage.title);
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
        playLaserHit(effVol * 0.55, raceScene?.getTurnPan() ?? 0);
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
      const rank = aheadBots + 1;
      setRaceFinishedRank(rank);
      playVictoryFanfare(effVol);
      const finalWpm = liveRaceWpm();
      raceScene?.updateState({
        playerProgress: 1,
        botsProgress: botProgress(),
        wpm: finalWpm,
        nitroActive: true,
        errorJitter: 0,
      });
      recordScore("race", finalWpm, finalWpm * 10, rank === 1, `${rank}-o'rin`);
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
        const nextScore = meteorScore() + 100 + combo * 10;
        const nextDestroyed = meteorDestroyed() + 1;
        setMeteorScore(nextScore);
        setMeteorDestroyed(nextDestroyed);
        if (res.remainingCount === 0 && meteorHearts() > 0) {
          playVictoryFanfare(effVol);
          meteorScene.stop();
          setMeteorOutcome({
            won: true,
            score: nextScore,
            destroyed: nextDestroyed,
          });
          recordScore(
            "meteor",
            nextDestroyed * 6,
            nextScore,
            true,
            `${nextDestroyed}/${meteorTotalWave()}`,
          );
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

  const liveRaceKmh = () => Math.min(360, Math.round(liveRaceWpm() * 2.85));

  const liveRaceRank = () => {
    const fin = raceFinishedRank();
    if (fin !== null) return fin;
    const p = raceTyped().length / Math.max(1, currentRaceText().length);
    return botProgress().filter((b) => b > p).length + 1;
  };

  const gameMeta = (id: string) =>
    visibleGames().find((g) => g.id === id || g.slug === id);

  return (
    <Page id="games">
      {/* THEME-UNIFIED 3D GAME LAUNCHER */}
      <Show when={activeGame() === null}>
        <div class="mx-auto flex w-full max-w-6xl flex-col gap-6 pb-16">
          <div class="flex flex-col justify-between gap-5 rounded-3xl border border-sub/15 bg-sub-alt/40 p-6 shadow-sm sm:p-8 lg:flex-row lg:items-center">
            <div>
              <div class="mb-2 inline-flex items-center gap-2 rounded-full border border-main/25 bg-main/10 px-3 py-1 text-[10px] font-black tracking-wider text-main uppercase">
                <Fa icon="fa-vr-cardboard" />
                <span>3D WebGL · 8D Stereo</span>
              </div>
              <h1 class="text-2xl font-black tracking-tight text-text sm:text-4xl">
                3D Yozuv O&apos;yinlari
              </h1>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <div class="inline-flex rounded-xl border border-sub/15 bg-bg p-1 text-xs font-bold">
                <For
                  each={[
                    { id: "uzbek" as const, label: "O'zbek" },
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
                          ? "bg-main font-black text-bg shadow-xs"
                          : "bg-transparent! text-sub hover:text-text",
                      )}
                    >
                      {l.label}
                    </button>
                  )}
                </For>
              </div>

              <div class="inline-flex rounded-xl border border-sub/15 bg-bg p-1 text-xs font-bold">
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
                          ? "bg-text font-black text-bg shadow-xs"
                          : "bg-transparent! text-sub hover:text-text",
                      )}
                    >
                      {d.label}
                    </button>
                  )}
                </For>
              </div>
            </div>
          </div>

          <div class="grid gap-5 lg:grid-cols-3">
            <For each={visibleGames()}>
              {(g) => {
                const icon = () =>
                  g.slug === "race"
                    ? "fa-flag-checkered"
                    : g.slug === "boss"
                      ? "fa-dragon"
                      : "fa-meteor";
                const ctaLabel = () =>
                  g.slug === "race"
                    ? "Poygani boshlash →"
                    : g.slug === "boss"
                      ? "Jangga kirish →"
                      : "O'yinni boshlash →";
                const gid = () =>
                  (g.slug === "boss" || g.slug === "meteor"
                    ? g.slug
                    : "race") as GameId;

                return (
                  <div class="flex flex-col justify-between rounded-3xl border border-sub/15 bg-sub-alt/35 p-6 shadow-sm transition-all hover:-translate-y-1 hover:border-main/40">
                    <div>
                      <div class="mb-4 flex items-center justify-between">
                        <span class="grid h-11 w-11 place-items-center rounded-xl bg-main/15 text-lg text-main">
                          <Fa icon={icon()} />
                        </span>
                        <span class="rounded-full border border-sub/15 bg-bg px-3 py-1 text-[10px] font-bold text-sub uppercase">
                          {g.badge}
                        </span>
                      </div>
                      <h2 class="text-xl font-black text-text">{g.title}</h2>
                      <p class="mt-1.5 text-xs text-sub">{g.subtitle}</p>
                    </div>

                    <button
                      type="button"
                      onClick={() => launchGame(gid())}
                      class="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-main py-3 text-sm font-black text-bg shadow-sm transition-opacity hover:opacity-90"
                    >
                      <Fa icon="fa-play" />
                      <span>{ctaLabel()}</span>
                    </button>
                  </div>
                );
              }}
            </For>
          </div>

          <TypeXAdSlot slotId="ad-games" class="mt-2 w-full" />
        </div>
      </Show>

      {/* ================================================================= */}
      {/* 100% FULLSCREEN DEDICATED 3D GAME VIEWPORTS                       */}
      {/* ================================================================= */}
      <Show when={activeGame() !== null}>
        <div
          class={cn(
            "fixed inset-0 z-[150] overflow-hidden bg-[#03050d] text-white select-none",
            shakeActive() && "ring-8 ring-inset ring-rose-500/70 typex-error-shake",
          )}
        >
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

          {/* FLOATING HUD */}
          <header class="pointer-events-auto absolute top-4 right-4 left-4 z-30 mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <button
                type="button"
                onClick={exitGame}
                class="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/80 px-3.5 py-2 text-xs font-black text-white backdrop-blur-md hover:border-blue-400"
              >
                <Fa icon="fa-arrow-left" />
                <span>O&apos;yinlar</span>
              </button>

              <Show when={activeGame() === "boss"}>
                <div
                  class={cn(
                    "flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 backdrop-blur-md",
                    heartPulse() && "typex-heart-pulse border-emerald-400",
                  )}
                >
                  <div class="flex items-center gap-1 text-base">
                    <For each={Array.from({ length: maxHearts() })}>
                      {(_, idx) => (
                        <Fa
                          icon="fa-heart"
                          class={
                            idx() < hearts() ? "text-rose-500" : "text-slate-700"
                          }
                        />
                      )}
                    </For>
                  </div>
                  <span class="text-xs font-black text-slate-200 tabular-nums">
                    {hearts()}/{maxHearts()}
                  </span>
                </div>
                <Show when={bossCombo() >= 3}>
                  <div class="rounded-xl border border-blue-400/40 bg-slate-950/80 px-3 py-1.5 text-xs font-black text-blue-300 backdrop-blur-md">
                    {bossCombo()}x
                  </div>
                </Show>
              </Show>

              <Show when={activeGame() === "race"}>
                <div class="flex items-center gap-2 tabular-nums">
                  <div class="rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-1.5 backdrop-blur-md">
                    <span class="text-[10px] font-bold text-slate-400 uppercase">
                      O&apos;rin{" "}
                    </span>
                    <span class="text-base font-black text-white">
                      {liveRaceRank()}/4
                    </span>
                  </div>
                  <div class="rounded-xl border border-blue-400/35 bg-slate-950/80 px-3.5 py-1.5 backdrop-blur-md">
                    <span class="text-lg font-black text-blue-300">
                      {liveRaceKmh()}
                    </span>
                    <span class="ml-1 text-[10px] font-bold text-slate-400">
                      km/h
                    </span>
                    <span class="ml-2 text-xs font-bold text-slate-300">
                      ({liveRaceWpm()} WPM)
                    </span>
                  </div>
                  <Show when={raceNitro()}>
                    <div class="rounded-xl border border-amber-400/50 bg-amber-500/20 px-3 py-1.5 text-xs font-black text-amber-300 backdrop-blur-md">
                      NITRO ({raceCombo()}x)
                    </div>
                  </Show>
                </div>
              </Show>

              <Show when={activeGame() === "meteor"}>
                <div class="flex items-center gap-2">
                  <div class="flex items-center gap-1 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 backdrop-blur-md">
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
                  <div class="rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 text-xs font-black text-slate-200 tabular-nums backdrop-blur-md">
                    {meteorScore()} · {meteorDestroyed()}/{meteorTotalWave()}
                  </div>
                </div>
              </Show>
            </div>

            <div class="flex items-center gap-2.5">
              <Show when={activeGame() === "boss"}>
                <div class="w-48 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 backdrop-blur-md sm:w-56">
                  <div class="flex items-center justify-between text-[11px] font-black">
                    <span class="text-slate-200">{currentStage().bossName}</span>
                    <span class="text-rose-400 tabular-nums">
                      {Math.max(
                        0,
                        100 -
                          Math.round(
                            (bossTyped().length /
                              Math.max(1, currentStage().text.length)) *
                              100,
                          ),
                      )}
                      % · {liveBossWpm()} WPM
                    </span>
                  </div>
                  <div class="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      class="h-full bg-rose-500 transition-all duration-150"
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
                <div class="hidden items-center gap-3 rounded-xl border border-white/15 bg-slate-950/80 px-3.5 py-2 text-[11px] font-bold text-slate-200 tabular-nums backdrop-blur-md md:flex">
                  <span class="text-blue-300">
                    Siz{" "}
                    {Math.round(
                      (raceTyped().length /
                        Math.max(1, currentRaceText().length)) *
                        100,
                    )}
                    %
                  </span>
                  <span>
                    Shadow {Math.round((botProgress()[0] ?? 0) * 100)}%
                  </span>
                  <span>
                    Viper {Math.round((botProgress()[1] ?? 0) * 100)}%
                  </span>
                  <span>
                    Phantom {Math.round((botProgress()[2] ?? 0) * 100)}%
                  </span>
                </div>
              </Show>

              <div class="flex items-center gap-2 rounded-xl border border-white/20 bg-slate-950/80 px-3 py-1.5 backdrop-blur-md">
                <button
                  type="button"
                  aria-label="8D Ovozni yoqish/o'chirish"
                  onClick={() => {
                    const nextMuted = !muted();
                    setMuted(nextMuted);
                    updateEngine8D(
                      liveRaceWpm(),
                      false,
                      0,
                      nextMuted ? 0 : volume(),
                    );
                  }}
                  class="grid h-7 w-7 place-items-center rounded-lg bg-white/10 text-xs text-white"
                >
                  <Fa icon={muted() ? "fa-volume-mute" : "fa-volume-up"} />
                </button>
                <span class="text-[10px] font-black text-blue-300">8D</span>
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
                  class="h-1.5 w-16 cursor-pointer accent-blue-500"
                />
              </div>
            </div>
          </header>

          {/* LEFT SIDE CITY INTEGRITY HUD BAR FOR METEOR */}
          <Show when={activeGame() === "meteor"}>
            <aside class="pointer-events-none absolute top-1/2 left-4 z-30 flex -translate-y-1/2 flex-col items-center gap-2.5 rounded-2xl border border-white/15 bg-slate-950/85 px-2.5 py-3.5 shadow-2xl backdrop-blur-md">
              <Fa
                icon="fa-shield-alt"
                class={cn(
                  "text-sm",
                  meteorHearts() <= 1
                    ? "text-rose-500 animate-pulse"
                    : "text-cyan-400",
                )}
              />
              <div class="relative flex h-36 w-3 flex-col justify-end overflow-hidden rounded-full border border-white/10 bg-slate-900">
                <div
                  class={cn(
                    "w-full rounded-full transition-all duration-300",
                    meteorHearts() / Math.max(1, maxHearts()) > 0.5
                      ? "bg-gradient-to-t from-cyan-500 to-emerald-400"
                      : meteorHearts() / Math.max(1, maxHearts()) > 0.25
                        ? "bg-gradient-to-t from-orange-500 to-amber-400"
                        : "bg-gradient-to-t from-rose-600 to-red-400",
                  )}
                  style={{
                    height: `${Math.round(
                      (meteorHearts() / Math.max(1, maxHearts())) * 100,
                    )}%`,
                  }}
                ></div>
              </div>
              <span class="font-mono text-[10px] font-black text-white tabular-nums">
                {Math.round(
                  (meteorHearts() / Math.max(1, maxHearts())) * 100,
                )}
                %
              </span>
              <span class="text-[8px] font-bold tracking-wider text-slate-400 uppercase">
                Qalqon
              </span>
            </aside>
          </Show>

          {/* PROJECTED METEOR WORD LABELS */}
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
                        ? "border-blue-400 bg-slate-950/95 text-white ring-2 ring-blue-500/50"
                        : "border-white/25 bg-slate-950/90 text-slate-200",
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

          {/* FLOATING COCKPIT TYPING VISOR */}
          <div class="pointer-events-auto absolute right-4 bottom-4 left-4 z-30 mx-auto max-w-4xl">
            <Show when={activeGame() === "boss" && bossOutcome() === null}>
              <div
                onClick={() => bossInputRef?.focus()}
                class={cn(
                  "relative cursor-text rounded-2xl border bg-slate-950/82 p-4 shadow-2xl backdrop-blur-xl transition-colors sm:p-5",
                  inputFocused() ? "border-main/60" : "border-white/20",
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
                <div class="font-mono text-lg leading-relaxed tracking-wide break-words select-none">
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
                              "bg-main/35 font-black text-white underline decoration-main decoration-2",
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
                  "relative cursor-text rounded-2xl border bg-slate-950/82 p-4 shadow-2xl backdrop-blur-xl transition-colors sm:p-5",
                  inputFocused() ? "border-main/60" : "border-white/20",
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
                <div class="font-mono text-lg leading-relaxed tracking-wide break-words select-none">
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
                              "bg-main/35 font-black text-white underline decoration-main decoration-2",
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
                class="relative flex cursor-text items-center justify-between gap-4 rounded-2xl border border-white/20 bg-slate-950/82 px-5 py-3.5 backdrop-blur-xl"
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
                <div class="flex items-center gap-2 text-xs font-bold text-slate-200">
                  <Fa icon="fa-crosshairs" class="text-blue-400" />
                  <span>{gameMeta("meteor")?.title ?? "Meteorit"} — So&apos;zni tering</span>
                </div>
                <span class="rounded-lg bg-white/10 px-3 py-1 text-xs font-black text-white">
                  Kombo: {meteorCombo()}x
                </span>
              </div>
            </Show>
          </div>

          {/* OUTCOME OVERLAYS */}
          <Show when={activeGame() === "boss" && bossOutcome()}>
            {(out) => (
              <div class="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-slate-950/88 p-6 text-center backdrop-blur-lg">
                <h2 class="text-3xl font-black text-white">
                  {out().won
                    ? "G'alaba!"
                    : "Mag'lubiyat — Qalqon sinib ketdi"}
                </h2>
                <p class="text-base text-slate-300">
                  <strong class="text-white">{out().wpm} WPM</strong> ·{" "}
                  <strong class="text-emerald-400">{out().acc}%</strong>
                </p>
                <div class="flex flex-wrap justify-center gap-3">
                  <Show when={out().won}>
                    <button
                      type="button"
                      onClick={() =>
                        resetBossGame(
                          (bossStageIdx() + 1) % BOSS_STAGES[lang()].length,
                        )
                      }
                      class="rounded-xl bg-main px-6 py-3 text-sm font-black text-bg transition-opacity hover:opacity-90"
                    >
                      Keyingi Bosqich →
                    </button>
                  </Show>
                  <button
                    type="button"
                    onClick={() => resetBossGame(bossStageIdx())}
                    class="rounded-xl bg-white/15 px-6 py-3 text-sm font-black text-white"
                  >
                    Qayta o&apos;ynash
                  </button>
                  <button
                    type="button"
                    onClick={exitGame}
                    class="rounded-xl border border-white/20 bg-transparent! px-6 py-3 text-sm font-bold text-slate-300"
                  >
                    Chiqish
                  </button>
                </div>
              </div>
            )}
          </Show>

          <Show when={activeGame() === "race" && raceFinishedRank() !== null}>
            <div class="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-slate-950/88 p-6 text-center backdrop-blur-lg">
              <h2 class="text-3xl font-black text-white">
                {raceFinishedRank() === 1
                  ? "Chempion! 1-o'rin!"
                  : `Finish: ${raceFinishedRank()}-o'rin`}
              </h2>
              <p class="text-base text-slate-300">
                <strong class="text-blue-300">{liveRaceKmh()} km/h</strong> (
                {liveRaceWpm()} WPM ·{" "}
                {raceTotalKeys() > 0
                  ? Math.round(
                      ((raceTotalKeys() - raceErrors()) / raceTotalKeys()) *
                        100,
                    )
                  : 100}
                %)
              </p>
              <div class="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setRaceTextIdx((i) => i + 1);
                    resetRaceGame();
                  }}
                  class="rounded-xl bg-main px-6 py-3 text-sm font-black text-bg transition-opacity hover:opacity-90"
                >
                  Yangi poyga →
                </button>
                <button
                  type="button"
                  onClick={resetRaceGame}
                  class="rounded-xl bg-white/15 px-6 py-3 text-sm font-black text-white"
                >
                  Qayta urinish
                </button>
                <button
                  type="button"
                  onClick={exitGame}
                  class="rounded-xl border border-white/20 bg-transparent! px-6 py-3 text-sm font-bold text-slate-300"
                >
                  Chiqish
                </button>
              </div>
            </div>
          </Show>

          <Show when={activeGame() === "meteor" && meteorOutcome()}>
            {(out) => (
              <div class="absolute inset-0 z-40 flex flex-col items-center justify-center gap-5 bg-slate-950/88 p-6 text-center backdrop-blur-lg">
                <h2 class="text-3xl font-black text-white">
                  {out().won ? "Qalqon saqlab qolindi!" : "Qalqon quladi!"}
                </h2>
                <p class="text-base text-slate-300">
                  Ball: <strong class="text-white">{out().score}</strong> ·{" "}
                  {out().destroyed} meteor
                </p>
                <div class="flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={resetMeteorGame}
                    class="rounded-xl bg-main px-6 py-3 text-sm font-black text-bg transition-opacity hover:opacity-90"
                  >
                    Qayta o&apos;ynash
                  </button>
                  <button
                    type="button"
                    onClick={exitGame}
                    class="rounded-xl border border-white/20 bg-transparent! px-6 py-3 text-sm font-bold text-slate-300"
                  >
                    Chiqish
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
