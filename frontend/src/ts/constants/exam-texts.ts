import type { AcademyLanguage } from "./academy-lessons";

export const CERTIFICATION_EXAM_PASSAGES: Record<AcademyLanguage, string[]> = {
  uzbek: [
    "Zamonaviy raqamli dunyoda klaviaturada tez va xatosiz yozish har bir mutaxassis uchun asosiy ko'nikmalardan biriga aylandi. Dasturchilar, jurnalistlar, tahlilchilar hamda ofis xodimlari kundalik ish faoliyatida minglab so'zlarni teradilar. Ko'r-ko'rona o'n barmoq texnikasini egallagan inson fikrini kompyuter ekraniga bir zumda ko'chira oladi va vaqtini sezilarli darajada tejaydi. Aniqlik esa tezlikdan ham muhimroq mezon sanaladi, chunki har bir xato qo'shimcha tuzatish va e'tiborni talab qiladi. Har kuni muntazam mashq qilish, barmoqlarni asosiy qatorga to'g'ri joylashtirish va ekrandan ko'z uzmasdan ishlash yuqori natijalarga olib keladi. Bugungi mehnat bozorida yuqori yozuv madaniyati professional ustunlik beradi.",
    "O'zbekistonning axborot texnologiyalari sohasi jadal rivojlanib, yangi imkoniyatlar eshigini ochmoqda. Yosh mutaxassislar xalqaro loyihalarda ishtirok etib, zamonaviy dasturiy mahsulotlar yaratmoqdalar. Muvaffaqiyatli faoliyat yuritish uchun nafaqat kuchli nazariy bilim, balki amaliy ko'nikmalar va ish unumdorligi ham zarurdir. Kompyuterda ravon yozish qobiliyati kod yozish, hujjatlar tayyorlash va mijozlar bilan tezkor muloqot qilish jarayonini osonlashtiradi. Sabr-toqat, intizom va to'g'ri metodika bilan har kim o'z rekordini yangilashi mumkin. Maqsad sari qat'iy intilish hamda aniqlikka e'tibor berish doimo munosib samara beradi.",
  ],
  english: [
    "In modern digital workplaces, fast and accurate keyboard typing has become an essential foundational skill for professionals across every industry. Software engineers, researchers, writers, and analysts translate complex thoughts into structured text every single hour. Mastering ten-finger touch typing allows your mind to stay focused on creativity and problem solving instead of hunting for individual keys. Consistency and precision matter even more than raw speed, because clean keystrokes eliminate repetitive corrections and sustain a steady rhythm. With patient daily practice, proper posture, and home-row discipline, reliable muscle memory develops naturally and boosts lifelong productivity.",
    "Technology teams around the world rely on clear written communication to design products, document systems, and collaborate across time zones. Whether drafting technical specifications or writing clean source code, effortless typing turns ideas into reality without friction. Focusing on high accuracy first ensures that speed grows sustainably over time without sacrificing quality. Developing calm focus under timed conditions is also valuable for interviews, certifications, and real-world engineering tasks. Every deliberate keystroke builds stronger coordination and lasting confidence on any keyboard layout.",
  ],
  russian: [
    "В современном цифровом мире умение быстро и безошибочно печатать на клавиатуре стало важным базовым навыком для каждого специалиста. Разработчики, редакторы, аналитики и менеджеры ежедневно создают большой объем текстов и документации. Освоение слепого десятипальцевого метода позволяет полностью сосредоточиться на смысле работы, не отвлекаясь на поиск нужных клавиш. Высокая точность ценится даже выше простой скорости, поскольку отсутствие опечаток экономит время и сохраняет плавный ритм набора. Регулярная практика и дисциплина пальцев уверенно ведут к профессиональному результату.",
    "Информационные технологии объединяют команды по всему миру, где письменная коммуникация играет решающую роль в каждом проекте. Чистый и грамотный набор текста помогает быстрее писать программы, оформлять отчеты и общаться с коллегами без лишних задержек. Когда руки привыкают к основной позиции на клавиатуре, мышечная память работает естественно и без напряжения. Главное правило успеха заключается в спокойном внимании к каждой букве и постепенном наращивании темпа. Постоянное совершенствование навыков открывает новые карьерные возможности в любой сфере.",
  ],
};

export function pickExamText(language: AcademyLanguage): string {
  const list = CERTIFICATION_EXAM_PASSAGES[language];
  const idx = Math.floor(Math.random() * list.length);
  return list[idx] ?? list[0] ?? "";
}
