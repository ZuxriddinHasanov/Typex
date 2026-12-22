export type AcademyLanguage = "uzbek" | "english" | "russian";

export type FingerId =
  | "L5"
  | "L4"
  | "L3"
  | "L2"
  | "THUMB"
  | "R2"
  | "R3"
  | "R4"
  | "R5";

export type AcademyLesson = {
  id: string;
  language: AcademyLanguage;
  order: number;
  title: string;
  subtitle: string;
  keys: string[];
  targetWpm: number;
  targetAcc: number;
  text: string;
};

export const FINGER_INFO: Record<
  FingerId,
  { label: string; short: string; colorClass: string }
> = {
  L5: {
    label: "Chap jimjiloq (5-barmoq)",
    short: "Chap jimjiloq",
    colorClass: "bg-rose-500/20 text-rose-500 border-rose-500/40",
  },
  L4: {
    label: "Chap nomsiz barmoq (4-barmoq)",
    short: "Chap nomsiz",
    colorClass: "bg-amber-500/20 text-amber-500 border-amber-500/40",
  },
  L3: {
    label: "Chap o'rta barmoq (3-barmoq)",
    short: "Chap o'rta",
    colorClass: "bg-emerald-500/20 text-emerald-500 border-emerald-500/40",
  },
  L2: {
    label: "Chap ko'rsatkich barmoq (2-barmoq)",
    short: "Chap ko'rsatkich",
    colorClass: "bg-sky-500/20 text-sky-500 border-sky-500/40",
  },
  THUMB: {
    label: "Bosh barmoq (Probel)",
    short: "Bosh barmoq",
    colorClass: "bg-main/20 text-main border-main/40",
  },
  R2: {
    label: "O'ng ko'rsatkich barmoq (2-barmoq)",
    short: "O'ng ko'rsatkich",
    colorClass: "bg-indigo-500/20 text-indigo-500 border-indigo-500/40",
  },
  R3: {
    label: "O'ng o'rta barmoq (3-barmoq)",
    short: "O'ng o'rta",
    colorClass: "bg-emerald-500/20 text-emerald-500 border-emerald-500/40",
  },
  R4: {
    label: "O'ng nomsiz barmoq (4-barmoq)",
    short: "O'ng nomsiz",
    colorClass: "bg-amber-500/20 text-amber-500 border-amber-500/40",
  },
  R5: {
    label: "O'ng jimjiloq (5-barmoq)",
    short: "O'ng jimjiloq",
    colorClass: "bg-rose-500/20 text-rose-500 border-rose-500/40",
  },
};

export type KeyboardRowKey = {
  code: string;
  latin: string;
  russian: string;
  finger: FingerId;
  width?: string;
};

export const KEYBOARD_ROWS: KeyboardRowKey[][] = [
  [
    { code: "KeyQ", latin: "q", russian: "й", finger: "L5" },
    { code: "KeyW", latin: "w", russian: "ц", finger: "L4" },
    { code: "KeyE", latin: "e", russian: "у", finger: "L3" },
    { code: "KeyR", latin: "r", russian: "к", finger: "L2" },
    { code: "KeyT", latin: "t", russian: "е", finger: "L2" },
    { code: "KeyY", latin: "y", russian: "н", finger: "R2" },
    { code: "KeyU", latin: "u", russian: "г", finger: "R2" },
    { code: "KeyI", latin: "i", russian: "ш", finger: "R3" },
    { code: "KeyO", latin: "o", russian: "щ", finger: "R4" },
    { code: "KeyP", latin: "p", russian: "з", finger: "R5" },
    { code: "BracketLeft", latin: "[", russian: "х", finger: "R5" },
    { code: "BracketRight", latin: "]", russian: "ъ", finger: "R5" },
  ],
  [
    { code: "KeyA", latin: "a", russian: "ф", finger: "L5" },
    { code: "KeyS", latin: "s", russian: "ы", finger: "L4" },
    { code: "KeyD", latin: "d", russian: "в", finger: "L3" },
    { code: "KeyF", latin: "f", russian: "а", finger: "L2" },
    { code: "KeyG", latin: "g", russian: "п", finger: "L2" },
    { code: "KeyH", latin: "h", russian: "р", finger: "R2" },
    { code: "KeyJ", latin: "j", russian: "о", finger: "R2" },
    { code: "KeyK", latin: "k", russian: "л", finger: "R3" },
    { code: "KeyL", latin: "l", russian: "д", finger: "R4" },
    { code: "Semicolon", latin: ";", russian: "ж", finger: "R5" },
    { code: "Quote", latin: "'", russian: "э", finger: "R5" },
  ],
  [
    { code: "ShiftLeft", latin: "Shift", russian: "Shift", finger: "L5", width: "w-16 sm:w-20" },
    { code: "KeyZ", latin: "z", russian: "я", finger: "L5" },
    { code: "KeyX", latin: "x", russian: "ч", finger: "L4" },
    { code: "KeyC", latin: "c", russian: "с", finger: "L3" },
    { code: "KeyV", latin: "v", russian: "м", finger: "L2" },
    { code: "KeyB", latin: "b", russian: "и", finger: "L2" },
    { code: "KeyN", latin: "n", russian: "т", finger: "R2" },
    { code: "KeyM", latin: "m", russian: "ь", finger: "R2" },
    { code: "Comma", latin: ",", russian: "б", finger: "R3" },
    { code: "Period", latin: ".", russian: "ю", finger: "R4" },
    { code: "Slash", latin: "/", russian: ".", finger: "R5" },
    { code: "ShiftRight", latin: "Shift", russian: "Shift", finger: "R5", width: "w-16 sm:w-20" },
  ],
  [
    { code: "Space", latin: "Probel", russian: "Пробел", finger: "THUMB", width: "w-56 sm:w-72" },
  ],
];

const CHAR_TO_KEY_LATIN: Record<string, { code: string; finger: FingerId; shift?: boolean }> = {
  " ": { code: "Space", finger: "THUMB" },
  "q": { code: "KeyQ", finger: "L5" },
  "w": { code: "KeyW", finger: "L4" },
  "e": { code: "KeyE", finger: "L3" },
  "r": { code: "KeyR", finger: "L2" },
  "t": { code: "KeyT", finger: "L2" },
  "y": { code: "KeyY", finger: "R2" },
  "u": { code: "KeyU", finger: "R2" },
  "i": { code: "KeyI", finger: "R3" },
  "o": { code: "KeyO", finger: "R4" },
  "p": { code: "KeyP", finger: "R5" },
  "a": { code: "KeyA", finger: "L5" },
  "s": { code: "KeyS", finger: "L4" },
  "d": { code: "KeyD", finger: "L3" },
  "f": { code: "KeyF", finger: "L2" },
  "g": { code: "KeyG", finger: "L2" },
  "h": { code: "KeyH", finger: "R2" },
  "j": { code: "KeyJ", finger: "R2" },
  "k": { code: "KeyK", finger: "R3" },
  "l": { code: "KeyL", finger: "R4" },
  ";": { code: "Semicolon", finger: "R5" },
  ":": { code: "Semicolon", finger: "R5", shift: true },
  "'": { code: "Quote", finger: "R5" },
  "\"": { code: "Quote", finger: "R5", shift: true },
  "z": { code: "KeyZ", finger: "L5" },
  "x": { code: "KeyX", finger: "L4" },
  "c": { code: "KeyC", finger: "L3" },
  "v": { code: "KeyV", finger: "L2" },
  "b": { code: "KeyB", finger: "L2" },
  "n": { code: "KeyN", finger: "R2" },
  "m": { code: "KeyM", finger: "R2" },
  ",": { code: "Comma", finger: "R3" },
  ".": { code: "Period", finger: "R4" },
  "-": { code: "Period", finger: "R5" },
  "!": { code: "KeyA", finger: "L5", shift: true },
  "?": { code: "Slash", finger: "R5", shift: true },
};

const CHAR_TO_KEY_RUSSIAN: Record<string, { code: string; finger: FingerId; shift?: boolean }> = {
  " ": { code: "Space", finger: "THUMB" },
  "й": { code: "KeyQ", finger: "L5" },
  "ц": { code: "KeyW", finger: "L4" },
  "у": { code: "KeyE", finger: "L3" },
  "к": { code: "KeyR", finger: "L2" },
  "е": { code: "KeyT", finger: "L2" },
  "ё": { code: "KeyT", finger: "L2" },
  "н": { code: "KeyY", finger: "R2" },
  "г": { code: "KeyU", finger: "R2" },
  "ш": { code: "KeyI", finger: "R3" },
  "щ": { code: "KeyO", finger: "R4" },
  "з": { code: "KeyP", finger: "R5" },
  "х": { code: "BracketLeft", finger: "R5" },
  "ъ": { code: "BracketRight", finger: "R5" },
  "ф": { code: "KeyA", finger: "L5" },
  "ы": { code: "KeyS", finger: "L4" },
  "в": { code: "KeyD", finger: "L3" },
  "а": { code: "KeyF", finger: "L2" },
  "п": { code: "KeyG", finger: "L2" },
  "р": { code: "KeyH", finger: "R2" },
  "о": { code: "KeyJ", finger: "R2" },
  "л": { code: "KeyK", finger: "R3" },
  "д": { code: "KeyL", finger: "R4" },
  "ж": { code: "Semicolon", finger: "R5" },
  "э": { code: "Quote", finger: "R5" },
  "я": { code: "KeyZ", finger: "L5" },
  "ч": { code: "KeyX", finger: "L4" },
  "с": { code: "KeyC", finger: "L3" },
  "м": { code: "KeyV", finger: "L2" },
  "и": { code: "KeyB", finger: "L2" },
  "т": { code: "KeyN", finger: "R2" },
  "ь": { code: "KeyM", finger: "R2" },
  "б": { code: "Comma", finger: "R3" },
  "ю": { code: "Period", finger: "R4" },
  ".": { code: "Slash", finger: "R5" },
  ",": { code: "Slash", finger: "R5", shift: true },
};

export function getTargetKeyHint(
  char: string,
  language: AcademyLanguage,
): { code: string; finger: FingerId; shift: boolean } {
  const isUpper = char !== char.toLowerCase() && char === char.toUpperCase();
  const lower = char.toLowerCase();
  if (language === "russian") {
    const found = CHAR_TO_KEY_RUSSIAN[lower];
    if (found) {
      return {
        code: found.code,
        finger: found.finger,
        shift: Boolean(found.shift || isUpper),
      };
    }
  }
  const found = CHAR_TO_KEY_LATIN[lower];
  if (found) {
    return {
      code: found.code,
      finger: found.finger,
      shift: Boolean(found.shift || isUpper),
    };
  }
  return { code: "Space", finger: "THUMB", shift: false };
}

export const ACADEMY_LESSONS: AcademyLesson[] = [
  // --- UZBEK ---
  {
    id: "uz-1",
    language: "uzbek",
    order: 1,
    title: "Asosiy qator: F va J",
    subtitle: "Ko'rsatkich barmoqlarni bo'rtma tugmalarga joylashtirish",
    keys: ["F", "J"],
    targetWpm: 15,
    targetAcc: 92,
    text: "ff jj fj jf ff jj fj jf fff jjj fjf jfj fff jjj ff jj fj jf",
  },
  {
    id: "uz-2",
    language: "uzbek",
    order: 2,
    title: "Asosiy qator: D va K",
    subtitle: "O'rta barmoqlar harakati va ritm",
    keys: ["D", "K", "F", "J"],
    targetWpm: 18,
    targetAcc: 92,
    text: "dd kk dk kd df jk fd kj ddf kkj fjdk dkf jkd ddd kkk dfjk kdfd",
  },
  {
    id: "uz-3",
    language: "uzbek",
    order: 3,
    title: "Asosiy qator to'liq (A S D F - J K L)",
    subtitle: "Barcha barmoqlar asosiy qatorda",
    keys: ["A", "S", "D", "F", "J", "K", "L"],
    targetWpm: 22,
    targetAcc: 92,
    text: "salom asal dadil lola sadaka alif faska kalla jadal dastlab safar",
  },
  {
    id: "uz-4",
    language: "uzbek",
    order: 4,
    title: "Markaz va cho'zilish: G, H, T, Y",
    subtitle: "Ko'rsatkich barmoqlar bilan qo'shni tugmalar",
    keys: ["G", "H", "T", "Y"],
    targetWpm: 24,
    targetAcc: 90,
    text: "gul hat tag hayot tog yulduz gulshan yaxshi haykal yutuq tayyor",
  },
  {
    id: "uz-5",
    language: "uzbek",
    order: 5,
    title: "Yuqori qator: Q W E R U I O P",
    subtitle: "Unli va undoshlar uyg'unligi",
    keys: ["Q", "W", "E", "R", "U", "I", "O", "P"],
    targetWpm: 26,
    targetAcc: 90,
    text: "qalam erkin quvonch yuqori reporij oqilona iqtidor qutlug orzu parvoz",
  },
  {
    id: "uz-6",
    language: "uzbek",
    order: 6,
    title: "Pastki qator: Z X C V B N M",
    subtitle: "Barmoqlarni pastga aniq tushirish",
    keys: ["Z", "X", "C", "V", "B", "N", "M"],
    targetWpm: 28,
    targetAcc: 90,
    text: "zamon xabar vazn baxt noma markaz vatan zamonaviy muvaffaqiyat manba",
  },
  {
    id: "uz-7",
    language: "uzbek",
    order: 7,
    title: "O'zbekcha maxsus tovushlar (o', g', sh, ch)",
    subtitle: "Milliy klaviatura birikmalari bilan erkin yozish",
    keys: ["'", "SH", "CH", "O'", "G'"],
    targetWpm: 30,
    targetAcc: 92,
    text: "o'zbekiston g'alaba shahar chiroy o'qish g'oya shoshilinch chempion to'g'ri",
  },
  {
    id: "uz-8",
    language: "uzbek",
    order: 8,
    title: "Yakuniy imtihon: Erkin matn",
    subtitle: "Bosh harflar, vergul va nuqta bilan tez yozish",
    keys: ["Barchasi", ",", "."],
    targetWpm: 35,
    targetAcc: 94,
    text: "Har kuni o'n besh daqiqa mashq qilsangiz, tez va xatosiz yozish odati shakllanadi.",
  },

  // --- ENGLISH ---
  {
    id: "en-1",
    language: "english",
    order: 1,
    title: "Home Row Foundation",
    subtitle: "Master A S D F and J K L ; anchor keys",
    keys: ["A", "S", "D", "F", "J", "K", "L"],
    targetWpm: 20,
    targetAcc: 92,
    text: "ask all fall lad sad flask salad add dad lass jak half dash ask",
  },
  {
    id: "en-2",
    language: "english",
    order: 2,
    title: "Center Reach: G H E I",
    subtitle: "Adding high-frequency vowels and center keys",
    keys: ["G", "H", "E", "I"],
    targetWpm: 24,
    targetAcc: 92,
    text: "she like his gift high field hide light shield slide heal edge",
  },
  {
    id: "en-3",
    language: "english",
    order: 3,
    title: "Top Row Mastery",
    subtitle: "Q W E R T Y U I O P smooth reach",
    keys: ["Q", "W", "R", "T", "Y", "U", "O", "P"],
    targetWpm: 28,
    targetAcc: 90,
    text: "write power quiet route trophy poetry query quick type report",
  },
  {
    id: "en-4",
    language: "english",
    order: 4,
    title: "Bottom Row Control",
    subtitle: "Clean finger drops without looking down",
    keys: ["Z", "X", "C", "V", "B", "N", "M"],
    targetWpm: 30,
    targetAcc: 90,
    text: "zebra extra climb brave move calm exact victory member beacon",
  },
  {
    id: "en-5",
    language: "english",
    order: 5,
    title: "Capitals & Punctuation",
    subtitle: "Left and right Shift rhythm with commas and periods",
    keys: ["Shift", ",", "."],
    targetWpm: 32,
    targetAcc: 92,
    text: "Focus on accuracy first, and speed will naturally follow every day.",
  },
  {
    id: "en-6",
    language: "english",
    order: 6,
    title: "Fluency Speed Run",
    subtitle: "Natural paragraph flow with full keyboard control",
    keys: ["All Keys"],
    targetWpm: 40,
    targetAcc: 94,
    text: "Consistent practice transforms keyboard typing into effortless muscle memory.",
  },

  // --- RUSSIAN ---
  {
    id: "ru-1",
    language: "russian",
    order: 1,
    title: "Основной ряд: ФЫВА ОЛДЖ",
    subtitle: "Постановка указательных пальцев на А и О",
    keys: ["Ф", "Ы", "В", "А", "О", "Л", "Д", "Ж"],
    targetWpm: 18,
    targetAcc: 92,
    text: "фа ол ва ло да жа вода лава жало слово дело фасад овал жало",
  },
  {
    id: "ru-2",
    language: "russian",
    order: 2,
    title: "Центр клавиатуры: П Р К Е Н Г",
    subtitle: "Плавное движение указательных пальцев",
    keys: ["П", "Р", "К", "Е", "Н", "Г"],
    targetWpm: 22,
    targetAcc: 90,
    text: "пар река окно рука город книга экран урок берег перед гений",
  },
  {
    id: "ru-3",
    language: "russian",
    order: 3,
    title: "Верхний ряд ЙЦУКЕН",
    subtitle: "Отработка верхних гласных и согласных",
    keys: ["Й", "Ц", "У", "Ш", "Щ", "З", "Х"],
    targetWpm: 25,
    targetAcc: 90,
    text: "улица школа цвет музыка звучит успех зима воздух лучше щит",
  },
  {
    id: "ru-4",
    language: "russian",
    order: 4,
    title: "Нижний ряд ЯЧСМИТЬБЮ",
    subtitle: "Точный спуск пальцев вниз",
    keys: ["Я", "Ч", "С", "М", "И", "Т", "Ь", "Б", "Ю"],
    targetWpm: 28,
    targetAcc: 90,
    text: "мир час свет мост имя путь берег юность земля число место",
  },
  {
    id: "ru-5",
    language: "russian",
    order: 5,
    title: "Заглавные буквы и знаки",
    subtitle: "Запятая, точка и регистр Shift",
    keys: ["Shift", ",", "."],
    targetWpm: 30,
    targetAcc: 92,
    text: "Слепой метод печати экономит часы работы, повышает точность.",
  },
  {
    id: "ru-6",
    language: "russian",
    order: 6,
    title: "Свободная скорость",
    subtitle: "Уверенный набор связанного текста",
    keys: ["Все клавиши"],
    targetWpm: 36,
    targetAcc: 94,
    text: "Регулярная тренировка помогает печатать уверенно и без ошибок.",
  },
];
