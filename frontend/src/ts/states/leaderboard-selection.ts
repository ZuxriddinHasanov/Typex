import { LanguageSchema } from "@typeuz/schemas/languages";
import { ModeSchema } from "@typeuz/schemas/shared";
import { Accessor, createSignal, Setter } from "solid-js";
import { z } from "zod";
import { useLocalStorage } from "../hooks/useLocalStorage";

import { get as getServerConfiguration } from "../ape/server-configuration";
import { getSnapshot } from "./snapshot";

export const pageSize = 50;

export type LeaderboardType = Selection["type"];
const LeaderboardModeSchema = ModeSchema.or(z.literal("all"));
const LeaderboardLanguageSchema = LanguageSchema.or(z.literal("all"));

const XpSelection = z.object({
  type: z.literal("weekly"),
  friendsOnly: z.boolean().optional().default(false),
  previous: z.boolean().optional().default(false),
  language: z.any().optional(),
  mode: z.any().optional(),
  mode2: z.any().optional(),
  numbers: z.any().optional(),
  v: z.number().optional(),
});
const SpeedSelection = z.object({
  type: z.enum(["daily", "weekly", "monthly", "allTime"]),
  friendsOnly: z.boolean().optional().default(false),
  previous: z.boolean().optional().default(false),
  mode: LeaderboardModeSchema.optional().default("all"),
  mode2: z.string().optional().default("all"),
  language: LeaderboardLanguageSchema.optional().default("all"),
  numbers: z.boolean().optional(),
  v: z.number().optional(),
});

export const SelectionSchema = SpeedSelection.or(XpSelection);
export type Selection = z.infer<typeof SelectionSchema>;

export const LeaderboardUrlParamsSchema = z
  .object({
    type: z.enum(["allTime", "daily", "weekly", "monthly"]),
    mode: LeaderboardModeSchema.optional(),
    mode2: z.string().optional(),
    language: LeaderboardLanguageSchema.optional(),
    numbers: z.boolean().optional(),
    yesterday: z.boolean().optional(),
    lastWeek: z.boolean().optional(),
    friendsOnly: z.boolean().optional(),
    page: z.number().optional(),
    goToUserPage: z.boolean().optional(),
  })
  .partial();
export type LeaderboardUrlParams = z.infer<typeof LeaderboardUrlParamsSchema>;

const [getSelectionLs, setSelection] = lsSelection();
export const [getPage, setPage] = createSignal(0);
export const [getGoToUserPage, setGoToUserPage] = createSignal(false);

if (
  getSelectionLs().friendsOnly &&
  (getSnapshot() === undefined ||
    !getServerConfiguration()?.connections.enabled)
) {
  setSelection((old) => ({ ...old, friendsOnly: false }));
}

export const getSelection = (): Selection => {
  return getSelectionLs();
};

export { setSelection };

export function readLeaderboardGetParameters(
  params: LeaderboardUrlParams | undefined,
): void {
  if (params === undefined || params.type === undefined) return;

  let newSelection: Partial<Selection> = {
    type: params.type,
    friendsOnly: params.friendsOnly ?? false,
  };

  if (params.type === "weekly") {
    newSelection.previous = params.lastWeek ?? false;
  } else {
    newSelection.mode = params.mode ?? "all";
    newSelection.mode2 = params.mode2 ?? "all";
    newSelection.language = params.language ?? "all";
    newSelection.numbers = params.numbers;
    newSelection.previous =
      params.type === "daily" && (params.yesterday ?? false);
    newSelection.v = 2;
  }

  setSelection({ ...getSelection(), ...newSelection } as Selection);

  if (params.goToUserPage === true) {
    setGoToUserPage(true);
  } else if (params.page !== undefined) {
    setPage(Math.max(0, params.page - 1));
  }
}

export function updateGetParameters(
  selection: Selection,
  pageNumber: number,
): void {
  try {
    const searchParams = new URLSearchParams();
    searchParams.set("type", selection.type);

    if (selection.type !== "weekly") {
      if (typeof selection.mode === "string" && selection.mode.length > 0) {
        searchParams.set("mode", selection.mode);
      }
      if (typeof selection.mode2 === "string" && selection.mode2.length > 0) {
        searchParams.set("mode2", selection.mode2);
      }
      if (typeof selection.language === "string" && selection.language.length > 0) {
        searchParams.set("language", selection.language);
      }
      if (selection.numbers) {
        searchParams.set("numbers", "true");
      }
    }

    if (pageNumber > 0) {
      searchParams.set("page", String(pageNumber + 1));
    }

    if (selection.type === "weekly" && selection.previous) {
      searchParams.set("lastWeek", "true");
    }
    if (selection.type === "daily" && selection.previous) {
      searchParams.set("yesterday", "true");
    }
    if (selection.friendsOnly) {
      searchParams.set("friendsOnly", "true");
    }

    const queryStr = searchParams.toString();
    const newUrl = queryStr.length > 0 ? `${window.location.pathname}?${queryStr}` : window.location.pathname;
    window.history.replaceState({}, "", newUrl);
  } catch (e) {
    console.error("Failed to update leaderboard URL params:", e);
  }
}

function lsSelection(): [Accessor<Selection>, Setter<Selection>] {
  return useLocalStorage<Selection>({
    key: "leaderboardSelector",
    schema: SelectionSchema as z.ZodType<Selection>,
    fallback: {
      type: "allTime",
      mode: "all",
      mode2: "all",
      language: "all",
      numbers: undefined,
      friendsOnly: false,
      previous: false,
      v: 2,
    },
    migrate: (value) => {
      if (value === null || typeof value !== "object") {
        return {
          type: "allTime",
          mode: "all",
          mode2: "all",
          language: "all",
          friendsOnly: false,
          previous: false,
          v: 2,
        } as Selection;
      }
      const result = value as Selection & { v?: number };
      if ("lastWeek" in result) {
        delete result["lastWeek"];
        result.previous = true;
      } else if ("yesterday" in result) {
        delete result["yesterday"];
        result.previous = true;
      }

      if (result.type === "weekly") {
        delete result.mode;
        delete result.mode2;
        delete result.language;
        delete result.numbers;
      } else if (result.v !== 2) {
        // Migrate legacy default selection so returning users see all modes & languages in Top
        result.type = "allTime";
        result.mode = "all";
        result.mode2 = "all";
        result.language = "all";
      }
      result.v = 2;
      return result;
    },
  });
}
