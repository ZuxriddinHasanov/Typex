import * as db from "../init/db";
import { devGet, devSet } from "./dev-store";
import Logger from "./logger";
import { isDevEnvironment } from "./misc";

export type CustomCodeSnippetRecord = {
  id: string;
  language: string;
  title: string;
  filename: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  description: string;
  code: string;
  isEnabled: boolean;
  updatedAt: number;
};

export type CodeConfigDoc = {
  disabledLanguages: string[];
  customSnippets: CustomCodeSnippetRecord[];
};

export type CodeScoreRecord = {
  id: string;
  language: string;
  snippetId: string;
  snippetTitle: string;
  playerName: string;
  wpm: number;
  cpm: number;
  acc: number;
  timeMs: number;
  createdAt: number;
};

const CODE_CONFIG_KEY = "code_typing_config";
const CODE_SCORES_KEY = "code_typing_scores";

const DEFAULT_CODE_CONFIG: CodeConfigDoc = {
  disabledLanguages: [],
  customSnippets: [],
};

async function readDoc<T>(key: string, fallback: T): Promise<T> {
  if (isDevEnvironment()) {
    return devGet<T>(key) ?? fallback;
  }
  try {
    const row = await db.queryOne<{ data: T }>(
      "SELECT data FROM configuration WHERE _id = $1",
      [key],
    );
    if (row?.data !== undefined && row.data !== null) {
      return row.data;
    }
  } catch (err) {
    Logger.warning(`Failed reading ${key}: ${String(err)}`);
  }
  return fallback;
}

async function writeDoc<T>(key: string, data: T): Promise<void> {
  if (isDevEnvironment()) {
    devSet(key, data);
    return;
  }
  await db.query(
    `INSERT INTO configuration (_id, data) VALUES ($1, $2::jsonb)
     ON CONFLICT (_id) DO UPDATE SET data = $2::jsonb`,
    [key, JSON.stringify(data)],
  );
}

export async function getCodeConfigDoc(): Promise<CodeConfigDoc> {
  const doc = await readDoc<Partial<CodeConfigDoc>>(
    CODE_CONFIG_KEY,
    DEFAULT_CODE_CONFIG,
  );
  return {
    disabledLanguages: Array.isArray(doc.disabledLanguages)
      ? doc.disabledLanguages
      : [],
    customSnippets: Array.isArray(doc.customSnippets) ? doc.customSnippets : [],
  };
}

export async function saveCodeConfigDoc(doc: CodeConfigDoc): Promise<void> {
  await writeDoc(CODE_CONFIG_KEY, doc);
}

export async function getCodeScoresList(): Promise<CodeScoreRecord[]> {
  const list = await readDoc<CodeScoreRecord[]>(CODE_SCORES_KEY, []);
  return Array.isArray(list) ? list : [];
}

export async function appendCodeScore(entry: CodeScoreRecord): Promise<void> {
  const current = await getCodeScoresList();
  const next = [entry, ...current].slice(0, 200);
  await writeDoc(CODE_SCORES_KEY, next);
}
