/**
 * Shared Telegram notification configuration helpers.
 */
export function getTelegramBotToken(): string {
  return (process.env["TELEGRAM_BOT_TOKEN"] ?? "").trim();
}

export function getTelegramChatIds(): string[] {
  const chatIds = new Set<string>();
  const combined = process.env["TELEGRAM_CHAT_ID"];
  if (combined !== undefined && combined !== "") {
    for (const id of combined.split(",")) {
      const trimmed = id.trim();
      if (trimmed !== "") chatIds.add(trimmed);
    }
  }
  for (const key of [
    "TELEGRAM_CHAT_ID_1",
    "TELEGRAM_CHAT_ID_2",
    "TELEGRAM_CHAT_ID_3",
  ]) {
    const val = process.env[key]?.trim();
    if (val !== undefined && val !== "") {
      chatIds.add(val);
    }
  }
  return Array.from(chatIds);
}

export function escapeTelegramMarkdown(text: string): string {
  return text.replace(/([_*`[\]])/g, "\\$1");
}
