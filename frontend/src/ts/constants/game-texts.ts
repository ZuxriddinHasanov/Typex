import type { AcademyLanguage } from "./academy-lessons";

export type BossStage = {
  id: string;
  stage: number;
  bossName: string;
  title: string;
  text: string;
};

export const BOSS_STAGES: Record<AcademyLanguage, BossStage[]> = {
  uzbek: [
    {
      id: "uz-boss-1",
      stage: 1,
      bossName: "Zulmat Soyasi",
      title: "1-Bosqich: Qora Darvoza",
      text: "qora bulutlar osmonni qopladi, ammo tezkor barmoqlar zulmatni yorib o'tadi va har bir aniq harf yorug'lik nurini kuchaytiradi",
    },
    {
      id: "uz-boss-2",
      stage: 2,
      bossName: "Chaos Kiber-Jangchisi",
      title: "2-Bosqich: Temir Qal'a",
      text: "dushman qal'asi yaqinlashmoqda, diqqatingni jamla va xato qilmasdan barcha himoya devorlarini ketma-ket zarbalar bilan parchalab tashla",
    },
    {
      id: "uz-boss-3",
      stage: 3,
      bossName: "Vayronkor Ajdaho",
      title: "3-Bosqich: So'nggi Jang",
      text: "so'nggi sinov boshlandi: yuragingni asra, ritmni yo'qotma va kuchli kombinatsiyalar orqali yovuz kuchni abadiy mag'lub et",
    },
  ],
  english: [
    {
      id: "en-boss-1",
      stage: 1,
      bossName: "Shadow Sentinel",
      title: "Stage 1: Obsidian Gate",
      text: "dark clouds gather across the horizon, yet every accurate keystroke fires pure light into the core of the ancient shadow fortress",
    },
    {
      id: "en-boss-2",
      stage: 2,
      bossName: "Chaos Titan",
      title: "Stage 2: Crimson Storm",
      text: "keep your shield intact, stay calm under pressure, and shatter the corrupted armor with clean unstoppable typing precision",
    },
    {
      id: "en-boss-3",
      stage: 3,
      bossName: "Abyss Overlord",
      title: "Stage 3: Final Showdown",
      text: "victory belongs to the focused mind: guard your remaining hearts, build an unbroken streak, and extinguish the dark monolith forever",
    },
  ],
  russian: [
    {
      id: "ru-boss-1",
      stage: 1,
      bossName: "Тень Бездны",
      title: "Этап 1: Тёмные Врата",
      text: "тёмные тучи сгущаются над городом, но каждая точная буква пробивает броню врага ярким лучом энергии",
    },
    {
      id: "ru-boss-2",
      stage: 2,
      bossName: "Кибер-Титан",
      title: "Этап 2: Огненный Шторм",
      text: "держи щит крепко, сохраняй спокойный ритм и сокруши вражескую защиту точными ударами без единой ошибки",
    },
    {
      id: "ru-boss-3",
      stage: 3,
      bossName: "Повелитель Хаоса",
      title: "Этап 3: Финальная Битва",
      text: "последний рубеж настал: береги сердца, набирай серию точных нажатий и навсегда останови вторжение хаоса",
    },
  ],
};

export const RACE_TRACK_TEXTS: Record<AcademyLanguage, string[]> = {
  uzbek: [
    "kiber trassa bo'ylab turbo dvigatellar gumburlamoqda tezlikni oshir raqiblarni ortda qoldir va marraga birinchi bo'lib yetib bor har bir to'g'ri harf nitro quvvatini yoqadi",
    "neon chiroqlar ostidagi tungi poyga boshlandi rulni mahkam ushla aniq yozish orqali barcha raqiblardan o'zib ket va chempionlik shohsupasiga ko'taril",
  ],
  english: [
    "cyber turbines roar down the neon highway push your typing rhythm higher overtake every rival racer and ignite nitro boost toward the finish line",
    "midnight street circuit is wide open stay locked on every word unleash clean speed bursts and claim the championship podium before anyone else",
  ],
  russian: [
    "неоновая трасса сияет впереди включай турбо ускорение обгоняй соперников точным ритмом и пересекай финишную черту первым на максимальной скорости",
    "ночной кибер заезд набирает обороты держи чистый темп без сбоев активируй нитро и забирай золото финиша раньше всех остальных гонщиков",
  ],
};


export const METEOR_WORDS: Record<AcademyLanguage, string[]> = {
  uzbek: [
    "yulduz",
    "tezlik",
    "kosmos",
    "qalqon",
    "quvvat",
    "parvoz",
    "sayyora",
    "nur",
    "kuch",
    "shamol",
    "barmoq",
    "lazer",
    "zafar",
    "galaktika",
    "yashin",
    "raketa",
    "marra",
    "chaqmoq",
  ],
  english: [
    "cosmos",
    "shield",
    "velocity",
    "photon",
    "nebula",
    "meteor",
    "quantum",
    "orbit",
    "rocket",
    "vector",
    "plasma",
    "horizon",
    "comet",
    "galaxy",
    "pulse",
    "turbo",
    "nova",
    "laser",
  ],
  russian: [
    "звезда",
    "космос",
    "щит",
    "скорость",
    "плазма",
    "ракета",
    "орбита",
    "лазер",
    "победа",
    "свет",
    "комета",
    "молния",
    "пульс",
    "галактика",
    "взрыв",
    "поток",
    "волна",
    "маяк",
  ],
};
