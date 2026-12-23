import crypto from "crypto";
import { TypeUZResponse } from "../../utils/typeuz-response";
import { buildMonkeyMail } from "../../utils/monkey-mail";
import * as UserDAL from "../../dal/user";
import * as ReportDAL from "../../dal/report";
import Logger from "../../utils/logger";
import emailQueue from "../../queues/email-queue";
import { isInitialized as isEmailClientInitialized } from "../../init/email-client";
import {
  AcceptReportsRequest,
  AddCreativeRequest,
  AdminAnalyticsResponse,
  AdminActivityResponse,
  AdminSearchUsersQuery,
  AdminSearchUsersResponse,
  ClearStreakHourOffsetRequest,
  DeleteCreativeParams,
  RejectReportsRequest,
  SendForgotPasswordEmailRequest,
  SendNotificationRequest,
  ToggleBanRequest,
  ToggleBanResponse,
  UpdateAdConfigRequest,
  DeleteUserRequest,
} from "@typeuz/contracts/admin";
import TypeUZError, { getErrorMessage } from "../../utils/error";
import { Configuration } from "@typeuz/schemas/configuration";
import { addImportantLog, deleteUserLogs } from "../../dal/logs";
import * as db from "../../init/db";
import { TypeUZRequest } from "../types";
import { isDevEnvironment, getFrontendUrl } from "../../utils/misc";
import { devGet, devSet } from "../../utils/dev-store";
import * as LeaderboardsDAL from "../../dal/leaderboards";
import { deleteAll as deleteAllResults } from "../../dal/result";
import { deleteAllApeKeys } from "../../dal/ape-keys";
import { deleteAllPresets } from "../../dal/preset";
import { deleteConfig } from "../../dal/config";
import * as ConnectionsDAL from "../../dal/connections";
import * as AuthUtil from "../../utils/auth";

// --- Analytics Helpers ---
async function getUsersArray(): Promise<Array<Record<string, unknown>>> {
  if (isDevEnvironment()) {
    return devGet<Array<Record<string, unknown>>>("users") ?? [];
  }
  const pool = db.getDb();
  if (!pool) return [];
  const res = await pool.query(
    `SELECT u.*,
      (SELECT MAX(r.wpm) FROM results r WHERE r.uid = u.uid) AS max_result_wpm,
      (SELECT r.acc FROM results r WHERE r.uid = u.uid ORDER BY r.wpm DESC, r.acc DESC LIMIT 1) AS max_result_acc,
      (SELECT MAX(r.timestamp) FROM results r WHERE r.uid = u.uid) AS last_result_ts
     FROM users u
     WHERE u.uid NOT LIKE 'guest_%'`,
  );
  return res.rows.map((u) => ({
    uid: u.uid,
    name: u.name,
    avatar: u.avatar ?? undefined,
    discordId: u.discord_id ?? undefined,
    discordAvatar: u.discord_avatar ?? undefined,
    addedAt: Number(u.added_at),
    lastLoginAt: Math.max(
      u.last_login_at ? Number(u.last_login_at) : 0,
      u.last_result_ts ? Number(u.last_result_ts) : 0,
    ) || undefined,
    completedTests: Number(u.completed_tests ?? 0),
    startedTests: Number(u.started_tests ?? 0),
    timeTyping: Number(u.time_typing ?? 0),
    pbs: u.personal_bests,
    maxResultWpm: u.max_result_wpm ? Number(u.max_result_wpm) : 0,
    maxResultAcc: u.max_result_acc ? Number(u.max_result_acc) : 0,
  }));
}

export async function getDau(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<Array<{ date: string; count: number }>>> {
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const allLogs = await getLoginLogCtrl();
  const log = allLogs.filter((e) => e.timestamp >= thirtyDaysAgo);
  const dayMap = new Map<string, Set<string>>();
  for (const e of log) {
    const d = new Date(e.timestamp).toISOString().slice(0, 10);
    if (!dayMap.has(d)) dayMap.set(d, new Set());
    dayMap.get(d)!.add(e.uid);
  }
  if (!isDevEnvironment()) {
    try {
      const resultRows = await db.queryAll<{ uid: string; timestamp: number }>(
        "SELECT uid, timestamp FROM results WHERE uid NOT LIKE 'guest_%' AND timestamp >= $1",
        [thirtyDaysAgo],
      );
      for (const r of resultRows) {
        const d = new Date(Number(r.timestamp)).toISOString().slice(0, 10);
        if (!dayMap.has(d)) dayMap.set(d, new Set());
        dayMap.get(d)!.add(r.uid);
      }
    } catch {
      // ignore
    }
  }
  const data = Array.from(dayMap.entries())
    .map(([date, uids]) => ({ date, count: uids.size }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return new TypeUZResponse("DAU data", data);
}

export async function getRetention(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<{ day1: number; day7: number; day30: number }>> {
  const users = await getUsersArray();
  const now = Date.now();
  let returned1 = 0;
  let returned7 = 0;
  let returned30 = 0;
  let totalOld1 = 0;
  let totalOld7 = 0;
  let totalOld30 = 0;
  for (const u of users) {
    const addedAt = u["addedAt"] as number | undefined;
    if (addedAt === undefined) continue;
    const daysSinceJoin = (now - addedAt) / (24 * 60 * 60 * 1000);
    const lastLogin = (u["lastLoginAt"] as number) ?? addedAt;
    if (daysSinceJoin >= 1) {
      totalOld1++;
      if (lastLogin > addedAt + 86400000) returned1++;
    }
    if (daysSinceJoin >= 7) {
      totalOld7++;
      if (lastLogin > addedAt + 7 * 86400000) returned7++;
    }
    if (daysSinceJoin >= 30) {
      totalOld30++;
      if (lastLogin > addedAt + 30 * 86400000) returned30++;
    }
  }
  return new TypeUZResponse("Retention data", {
    day1: totalOld1 > 0 ? Math.round((returned1 / totalOld1) * 100) : 0,
    day7: totalOld7 > 0 ? Math.round((returned7 / totalOld7) * 100) : 0,
    day30: totalOld30 > 0 ? Math.round((returned30 / totalOld30) * 100) : 0,
  });
}

export async function getWpmDistribution(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<Array<{ range: string; count: number }>>> {
  const users = await getUsersArray();
  const buckets = new Map<string, number>();
  const ranges = ["0-20", "21-40", "41-60", "61-80", "81-100", "100+"];
  for (const r of ranges) buckets.set(r, 0);
  for (const u of users) {
    const pbs = (u["personal_bests"] || (u["personal_bests"] || u["pbs"])) as Record<string, unknown> | undefined;
    if (pbs === undefined) continue;
    let maxWpm = 0;
    for (const [modeKey, val] of Object.entries(pbs)) {
      if (val && typeof val === "object") {
        for (const [mode2Key, arr] of Object.entries(val)) {
          if (Array.isArray(arr) && arr.length > 0) {
            const wpm = arr[0]?.wpm ?? 0;
            if (wpm > maxWpm) maxWpm = wpm;
          }
        }
      }
    }
    if (maxWpm === 0 && typeof u["maxResultWpm"] === "number") {
      maxWpm = u["maxResultWpm"];
    }
    if (maxWpm > 0) {
      if (maxWpm <= 20) buckets.set("0-20", (buckets.get("0-20") ?? 0) + 1);
      else if (maxWpm <= 40) buckets.set("21-40", (buckets.get("21-40") ?? 0) + 1);
      else if (maxWpm <= 60) buckets.set("41-60", (buckets.get("41-60") ?? 0) + 1);
      else if (maxWpm <= 80) buckets.set("61-80", (buckets.get("61-80") ?? 0) + 1);
      else if (maxWpm <= 100) buckets.set("81-100", (buckets.get("81-100") ?? 0) + 1);
      else buckets.set("100+", (buckets.get("100+") ?? 0) + 1);
    }
  }
  const data = Array.from(buckets.entries()).map(([range, count]) => ({
    range,
    count,
  }));
  return new TypeUZResponse("WPM distribution", data);
}

export async function getTopUsers(_req: TypeUZRequest): Promise<
  TypeUZResponse<
    Array<{
      uid: string;
      name: string;
      wpm: number;
      accuracy?: number;
      tests: number;
    }>
  >
> {
  const users = await getUsersArray();
  const scored = users
    .map((u) => {
      const pbs = (u["personal_bests"] || u["pbs"]) as Record<string, any> | undefined;
      let bestWpm = 0;
      let bestAcc = 0;
      if (pbs) {
        for (const [modeKey, val] of Object.entries(pbs)) {
          if (val && typeof val === "object") {
            for (const [mode2Key, arr] of Object.entries(val)) {
              if (Array.isArray(arr)) {
                for (const a of arr) {
                  if ((a.wpm ?? 0) > bestWpm) {
                    bestWpm = a.wpm ?? 0;
                    bestAcc = a.acc ?? 0;
                  }
                }
              }
            }
          }
        }
      }
      if (bestWpm === 0 && typeof u["maxResultWpm"] === "number") {
        bestWpm = u["maxResultWpm"];
        bestAcc = typeof u["maxResultAcc"] === "number" ? u["maxResultAcc"] : 0;
      }
      return {
        uid: (u["uid"] as string) ?? "",
        name: (u["name"] as string) ?? "",
        avatar: u["avatar"] as string | undefined,
        discordId: u["discordId"] as string | undefined,
        discordAvatar: u["discordAvatar"] as string | undefined,
        wpm: Math.round(bestWpm * 100) / 100,
        accuracy: bestAcc || undefined,
        tests: (u["completedTests"] as number) ?? 0,
      };
    })
    .filter((u) => u.wpm > 0)
    .sort((a, b) => b.wpm - a.wpm)
    .slice(0, 20);
  return new TypeUZResponse("Top users", scored);
}

export async function getUserGrowth(
  _req: TypeUZRequest,
): Promise<
  TypeUZResponse<Array<{ date: string; total: number; newUsers: number }>>
> {
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const allUsers = await getUsersArray();
  const dayMap = new Map<string, { newUsers: number }>();
  let baseTotal = 0;
  for (const u of allUsers) {
    const t = (u["addedAt"] as number) ?? 0;
    if (t < thirtyDaysAgo) {
      baseTotal++;
    } else {
      const d = new Date(t).toISOString().slice(0, 10);
      const prev = dayMap.get(d) ?? { newUsers: 0 };
      dayMap.set(d, { newUsers: prev.newUsers + 1 });
    }
  }
  const sortedDays = Array.from(dayMap.entries())
    .map(([date, val]) => ({ date, newUsers: val.newUsers }))
    .sort((a, b) => a.date.localeCompare(b.date));
  let currentTotal = baseTotal;
  const data = sortedDays.map((d) => {
    currentTotal += d.newUsers;
    return { date: d.date, newUsers: d.newUsers, total: currentTotal };
  });
  return new TypeUZResponse("User growth", data);
}

export async function getUserTests(
  req: any,
): Promise<TypeUZResponse<any[]>> {
  const uid = req.params?.uid;
  const { getResults } = await import("../../dal/result.js");
  const tests = await getResults(uid ?? "", { limit: 100 });
  return new TypeUZResponse("User tests", tests);
}

function safeImportantLog(
  event: string,
  msg: Record<string, unknown>,
  uid: string,
): void {
  try {
    void addImportantLog(event, msg, uid);
  } catch (_e: unknown) {
    void _e;
  }
}

export async function test(_req: TypeUZRequest): Promise<TypeUZResponse> {
  return new TypeUZResponse("OK", null);
}

export async function toggleBan(
  req: TypeUZRequest<undefined, ToggleBanRequest>,
): Promise<ToggleBanResponse> {
  const { uid } = req.body;

  try {
    if (isDevEnvironment()) {
      const users = devGet<Array<Record<string, unknown>>>("users") ?? [];
      const idx = users.findIndex((u) => u["uid"] === uid);
      if (idx === -1) throw new TypeUZError(404, "Foydalanuvchi topilmadi");
      const banned = !(users[idx]?.["banned"] as boolean);
      users[idx] = { ...(users[idx] ?? {}), banned };
      devSet("users", users);
      safeImportantLog("user_ban_toggled", { banned }, uid);
      return new TypeUZResponse(`Ban toggled`, { banned });
    }

    const user = await UserDAL.getPartialUser(uid, "toggle ban", [
      "banned",
      "discordId",
    ]);

    await UserDAL.setBanned(uid, !user.banned);
    if (!user.banned) {
      await LeaderboardsDAL.purgeUser(uid);
    }
    safeImportantLog("user_ban_toggled", { banned: !user.banned }, uid);

    return new TypeUZResponse(`Ban toggled`, {
      banned: !user.banned,
    });
  } catch (e) {
    if (e instanceof TypeUZError) throw e;
    throw new TypeUZError(500, "Failed to toggle ban");
  }
}

export async function deleteUser(
  req: TypeUZRequest<undefined, DeleteUserRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.body;

  try {
    if (isDevEnvironment()) {
      let users = devGet<Array<Record<string, unknown>>>("users") ?? [];
      const userExists = users.some((u) => u["uid"] === uid);
      if (!userExists) throw new TypeUZError(404, "Foydalanuvchi topilmadi");

      users = users.filter((u) => u["uid"] !== uid);
      devSet("users", users);
      safeImportantLog("admin_user_deleted", {}, uid);
      return new TypeUZResponse(`User deleted`, null);
    }

    const userExists = await UserDAL.getPartialUser(uid, "admin delete user", [
      "uid",
    ]);
    await Promise.all([
      UserDAL.deleteUser(userExists.uid),
      deleteUserLogs(uid),
      deleteAllApeKeys(uid),
      deleteAllPresets(uid),
      deleteConfig(uid),
      deleteAllResults(uid),
      ConnectionsDAL.deleteByUid(uid),
      LeaderboardsDAL.purgeUser(uid),
    ]);
    await AuthUtil.deleteUser(uid).catch(() => undefined);
    safeImportantLog("admin_user_deleted", {}, uid);
    return new TypeUZResponse(`User deleted`, null);
  } catch (e) {
    if (e instanceof TypeUZError) throw e;
    throw new TypeUZError(500, "Failed to delete user");
  }
}

export async function changeUserPassword(
  req: TypeUZRequest<undefined, any>, // The generic will map to ChangeUserPasswordRequest from contracts
): Promise<TypeUZResponse> {
  const { uid, newPassword } = req.body;
  if (!uid || !newPassword || newPassword.length < 6) {
    throw new TypeUZError(400, "Invalid parameters");
  }

  try {
    const bcrypt = await import("bcrypt");
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const { savePasswordDocument } = await import("../../utils/custom-auth-store.js");
    
    await savePasswordDocument({
      uid,
      passwordHash,
      createdAt: Date.now()
    });

    safeImportantLog("admin_user_password_changed", {}, uid);
    return new TypeUZResponse(`Password changed successfully`, null);
  } catch (e) {
    if (e instanceof TypeUZError) throw e;
    throw new TypeUZError(500, "Failed to change user password");
  }
}

export async function clearStreakHourOffset(
  req: TypeUZRequest<undefined, ClearStreakHourOffsetRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.body;

  try {
    if (isDevEnvironment()) {
      const users = devGet<Array<Record<string, unknown>>>("users") ?? [];
      const idx = users.findIndex((u) => u["uid"] === uid);
      if (idx !== -1 && users[idx] !== undefined) {
        users[idx] = { ...(users[idx] ?? {}), streakHourOffset: undefined };
        devSet("users", users);
      }
      safeImportantLog("admin_streak_hour_offset_cleared_by", {}, uid);
      return new TypeUZResponse("Streak hour offset cleared", null);
    }

    await UserDAL.clearStreakHourOffset(uid).catch((_e: unknown) => {
      void _e;
    });
    safeImportantLog("admin_streak_hour_offset_cleared_by", {}, uid);
    return new TypeUZResponse("Streak hour offset cleared", null);
  } catch (e) {
    throw new TypeUZError(
      500,
      `Failed to clear streak hour offset: ${getErrorMessage(e)}`,
    );
  }
}

export async function acceptReports(
  req: TypeUZRequest<undefined, AcceptReportsRequest>,
): Promise<TypeUZResponse> {
  await handleReports(
    req.body.reports.map((it) => ({ ...it })),
    true,
    req.ctx.configuration.users.inbox,
  );
  return new TypeUZResponse("Reports removed and users notified.", null);
}

export async function rejectReports(
  req: TypeUZRequest<undefined, RejectReportsRequest>,
): Promise<TypeUZResponse> {
  await handleReports(
    req.body.reports.map((it) => ({ ...it })),
    false,
    req.ctx.configuration.users.inbox,
  );
  return new TypeUZResponse("Reports removed and users notified.", null);
}

export async function handleReports(
  reports: { reportId: string; reason?: string }[],
  accept: boolean,
  inboxConfig: Configuration["users"]["inbox"],
): Promise<void> {
  const reportIds = reports.map(({ reportId }) => reportId);

  const reportsFromDb = await ReportDAL.getReports(reportIds);
  const reportById = new Map(reportsFromDb.map((it) => [it.id, it]));

  const existingReportIds = new Set(reportsFromDb.map((report) => report.id));
  const missingReportIds = reportIds.filter(
    (reportId) => !existingReportIds.has(reportId),
  );

  if (missingReportIds.length > 0) {
    throw new TypeUZError(
      404,
      `Reports not found for some IDs ${missingReportIds.join(",")}`,
    );
  }

  await ReportDAL.deleteReports(reportIds);

  for (const { reportId, reason } of reports) {
    try {
      const report = reportById.get(reportId);
      if (!report) {
        throw new TypeUZError(404, `Report not found for ID: ${reportId}`);
      }

      let mailBody = "";
      if (accept) {
        mailBody = `Your report regarding ${report.type} ${
          (report as Record<string, unknown>)["content_id"]
        } (${report.reason.toLowerCase()}) has been approved. Thank you.`;
      } else {
        mailBody = `Sorry, but your report regarding ${report.type} ${
          (report as Record<string, unknown>)["content_id"]
        } (${report.reason.toLowerCase()}) has been denied. ${
          reason !== undefined ? `\nReason: ${reason}` : ""
        }`;
      }

      const mailSubject = accept ? "Report approved" : "Report denied";
      const mail = buildMonkeyMail({
        subject: mailSubject,
        body: mailBody,
      });
      await UserDAL.addToInbox(report.uid, [mail], inboxConfig);
    } catch (e) {
      if (e instanceof TypeUZError) {
        throw new TypeUZError(e.status, e.message);
      } else {
        throw new TypeUZError(
          500,
          `Error handling reports: ${getErrorMessage(e)}`,
        );
      }
    }
  }
}

export async function getAnalytics(
  _req: TypeUZRequest,
): Promise<AdminAnalyticsResponse> {
  let totalUsers = 0;
  let totalTestsStarted = 0;
  let totalTestsCompleted = 0;
  let totalTimeTyping = 0;
  let activeUsersLast24h = 0;

  try {
    const [userCountResult, testStatsResult, activeUsersResult] =
      await Promise.all([
        db.queryOne<{ count: number }>(
          "SELECT COUNT(*)::int AS count FROM users WHERE uid NOT LIKE 'guest_%'",
        ),
        db.queryOne<{
          completed_tests: number;
          started_tests: number;
          time_typing: number;
        }>(
          "SELECT COALESCE(SUM(completed_tests), 0)::int AS completed_tests, COALESCE(SUM(started_tests), 0)::int AS started_tests, COALESCE(SUM(time_typing), 0)::numeric AS time_typing FROM users WHERE uid NOT LIKE 'guest_%'",
        ),
        db.queryOne<{ count: number }>(
          "SELECT COUNT(*)::int AS count FROM users WHERE uid NOT LIKE 'guest_%' AND (last_login_at > $1 OR EXISTS (SELECT 1 FROM results r WHERE r.uid = users.uid AND r.timestamp > $1))",
          [Date.now() - 24 * 60 * 60 * 1000],
        ),
      ]);

    totalUsers = userCountResult?.count ?? 0;
    totalTestsCompleted = testStatsResult?.completed_tests ?? 0;
    totalTestsStarted = Math.max(
      testStatsResult?.started_tests ?? 0,
      totalTestsCompleted,
    );
    totalTimeTyping = Number(testStatsResult?.time_typing ?? 0);
    activeUsersLast24h = activeUsersResult?.count ?? 0;
  } catch (e) {
    Logger.error(`getAnalytics error: ${e}`);
    const cached = devGet<AdminAnalyticsResponse["data"]>("admin_analytics");
    if (cached !== null) {
      return new TypeUZResponse("Analytics retrieved", cached);
    }
  }

  return new TypeUZResponse("Analytics retrieved", {
    totalUsers,
    totalTestsStarted,
    totalTestsCompleted,
    totalTimeTyping,
    activeUsersLast24h,
  });
}

function maskEmail(email: string): string {
  const parts = email.split("@");
  const local = parts[0];
  const domain = parts[1];
  if (domain === undefined || local === undefined || local === "") return email;
  if (local.length <= 3) {
    return `${local.charAt(0)}***@${domain}`;
  }
  return `${local.charAt(0)}***${local.charAt(local.length - 1)}@${domain}`;
}

export async function searchUsers(
  req: TypeUZRequest<AdminSearchUsersQuery>,
): Promise<AdminSearchUsersResponse> {
  const { q } = req.query;
  const results: AdminSearchUsersResponse["data"] = [];

  if (isDevEnvironment()) {
    const byEmail =
      devGet<Record<string, { uid: string; email: string; name: string }>>(
        "users_by_email",
      );
    if (byEmail !== null) {
      const lower = q.toLowerCase();
      const filtered = Object.values(byEmail).filter(
        (u) =>
          u.uid.toLowerCase().includes(lower) ||
          u.name.toLowerCase().includes(lower) ||
          u.email.toLowerCase().includes(lower),
      );
      return new TypeUZResponse(
        "Users retrieved",
        filtered.map((u) => {
          const profile =
            devGet<Record<string, unknown>>(`user_profile_${u.uid}`) ?? {};
          return {
            uid: u.uid,
            name: u.name,
            email: u.email,
            banned: (profile["banned"] as boolean) ?? false,
            addedAt: (profile["addedAt"] as number) ?? Date.now(),
            completedTests: (profile["completedTests"] as number) ?? 0,
            startedTests: (profile["startedTests"] as number) ?? 0,
            timeTyping: (profile["timeTyping"] as number) ?? 0,
            lastLoginAt: (profile["lastLoginAt"] as number) ?? undefined,
            streak: (profile["streak"] as number) ?? 0,
            maxStreak: (profile["maxStreak"] as number) ?? 0,
            xp: (profile["xp"] as number) ?? 0,
            gender: (profile["gender"] as string) ?? null,
            age: (profile["age"] as number) ?? null,
            avatar: (profile["avatar"] as string) ?? null,
            pbs: ((profile["personal_bests"] || profile["pbs"]) as Record<string, number>) ?? {},
            personalBests:
              (profile["personalBests"] as Record<string, unknown>) ?? {},
          };
        }),
      );
    }
    return new TypeUZResponse("Users retrieved", []);
  }

  try {
    const safeQ = `%${q}%`;
    const users = await db.queryAll(
      "SELECT u.uid, u.name, u.email, u.banned, u.added_at, u.completed_tests, u.started_tests, u.time_typing, u.last_login_at, u.streak, u.xp, u.gender, u.age, u.avatar, COALESCE(u.ad_views, 0)::int AS ad_views, u.personal_bests, (SELECT row_to_json(r) FROM results r WHERE r.uid = u.uid ORDER BY r.timestamp DESC LIMIT 1) AS last_test FROM users u WHERE u.uid NOT LIKE 'guest_%' AND (u.uid ILIKE $1 OR u.name ILIKE $1 OR u.email ILIKE $1) ORDER BY u.added_at DESC NULLS LAST LIMIT 50",
      [safeQ],
    );

    const mappedUsers = users.map((u: any) => {
      const pbs: Record<string, number> = {};
      if (u.personal_bests) {
        for (const [mode, val] of Object.entries(u.personal_bests)) {
          if (val && typeof val === "object") {
            for (const [mode2, list] of Object.entries(val)) {
              if (Array.isArray(list) && list.length > 0) {
                const best = list.reduce(
                  (max: number, cur: { wpm?: number }) =>
                    Math.max(max, cur?.wpm ?? 0),
                  0,
                );
                if (best > 0) pbs[`${mode}_${mode2}`] = best;
              }
            }
          }
        }
      }
      const streakObj =
        typeof u.streak === "object" && u.streak !== null
          ? (u.streak as { length?: number; maxLength?: number })
          : undefined;
      return {
        uid: u.uid ?? "",
        name: u.name ?? "",
        email: u.email ?? "",
        banned: u.banned ?? false,
        addedAt:
          u.added_at !== null && u.added_at !== undefined
            ? Number(u.added_at)
            : undefined,
        completedTests: u.completed_tests ?? 0,
        startedTests: u.started_tests ?? 0,
        timeTyping: u.time_typing ?? 0,
        lastLoginAt:
          u.last_login_at !== null && u.last_login_at !== undefined
            ? Number(u.last_login_at)
            : undefined,
        streak: streakObj?.length ?? (typeof u.streak === "number" ? u.streak : 0),
        maxStreak: streakObj?.maxLength ?? 0,
        xp: u.xp ?? 0,
        gender: u.gender ?? null,
        age: u.age ?? null,
        avatar: u.avatar ?? null,
        adViews: u.ad_views ?? 0,
        pbs,
        personalBests: u.personal_bests ?? {},
        lastTest: u.last_test ?? null,
      };
    });
    results.push(...mappedUsers);
  } catch (e) {
    Logger.error(`searchUsers error: ${getErrorMessage(e)}`);
  }

  return new TypeUZResponse("Users retrieved", results);
}

export async function getActivity(
  _req: TypeUZRequest,
): Promise<AdminActivityResponse> {
  if (isDevEnvironment()) {
    const cached = devGet<AdminActivityResponse["data"]>("admin_activity");
    if (cached !== null) {
      return new TypeUZResponse("Activity retrieved", cached);
    }
    return new TypeUZResponse("Activity retrieved", { data: [] });
  }

  try {
    const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
    const rawResults = await db.queryAll<{
      test_date: string;
      tests: number;
      users: number;
    }>(
      `SELECT
        to_timestamp(timestamp / 1000)::date::text AS test_date,
        COUNT(*)::int AS tests,
        COUNT(DISTINCT uid)::int AS users
      FROM results
      WHERE uid NOT LIKE 'guest_%' AND timestamp >= $1
      GROUP BY test_date
      ORDER BY test_date DESC
      LIMIT 30`,
      [thirtyDaysAgo],
    );

    const data = rawResults.map((r) => ({
      date: r.test_date,
      tests: r.tests,
      users: r.users,
    }));

    return new TypeUZResponse("Activity retrieved", { data });
  } catch {
    return new TypeUZResponse("Activity retrieved", { data: [] });
  }
}

export async function sendNotification(
  req: TypeUZRequest<undefined, SendNotificationRequest>,
): Promise<TypeUZResponse> {
  const { uid, subject, body } = req.body;
  const sendToAll = uid === "*";

  try {
    if (isDevEnvironment()) {
      const allUsers =
        devGet<Record<string, { uid: string; email: string; name: string }>>(
          "users_by_email",
        ) ?? {};
      const uids = sendToAll
        ? Object.values(allUsers).map((u) => u.uid)
        : [uid];

      const inbox =
        devGet<
          Array<{
            id: string;
            uid: string;
            subject: string;
            body: string;
            timestamp: number;
            read: boolean;
          }>
        >("admin_notifications") ?? [];

      for (const targetUid of uids) {
        inbox.push({
          id: crypto.randomUUID(),
          uid: targetUid,
          subject,
          body,
          timestamp: Date.now(),
          read: false,
        });
      }
      devSet("admin_notifications", inbox);
      safeImportantLog(
        "admin_notification_sent",
        { uid: sendToAll ? "*" : uid, subject, count: uids.length },
        uid,
      );
      return new TypeUZResponse(
        `Xabar ${sendToAll ? `barcha ${uids.length} foydalanuvchiga` : "yuborildi"}`,
        null,
      );
    }

    const mail = buildMonkeyMail({ subject, body });
    const config = { enabled: true, maxMail: 100 };
    if (!sendToAll) {
      await UserDAL.addToInbox(uid, [mail], config).catch((_e: unknown) => {
        void _e;
      });
    } else {
      const allUsers = await db.queryAll<{ uid: string }>(
        "SELECT uid FROM users WHERE uid NOT LIKE 'guest_%'",
      );
      const entries = allUsers.map((u) => ({ uid: u.uid, mail: [mail] }));
      await UserDAL.addToInboxBulk(entries, config).catch((_e: unknown) => {
        void _e;
      });
    }
    await db
      .query(
        "INSERT INTO notifications (uid, subject, body, timestamp, read) VALUES ($1, $2, $3, $4, false)",
        [sendToAll ? "*" : uid, subject, body, Date.now()],
      )
      .catch((e: unknown) => {
        Logger.warning(`Failed to record notification history: ${String(e)}`);
      });
    safeImportantLog(
      "admin_notification_sent",
      { uid: sendToAll ? "*" : uid, subject },
      uid,
    );

    return new TypeUZResponse("Xabar yuborildi", null);
  } catch (e) {
    throw new TypeUZError(
      500,
      `Failed to send notification: ${getErrorMessage(e)}`,
    );
  }
}

export async function getAdConfig(_req: TypeUZRequest): Promise<
  TypeUZResponse<{
    enabled: boolean;
    masterToggle: boolean;
    slots: Array<{
      slotId: string;
      creativeId?: string;
      mediaType?: "image" | "video" | "link";
      title?: string;
      description?: string;
      buttonText?: string;
      imageUrl?: string;
      videoUrl?: string;
      targetUrl?: string;
      size?: string;
      enabled: boolean;
      views?: number;
      clicks?: number;
    }>;
    creatives: Array<{
      id: string;
      mediaType?: "image" | "video" | "link";
      title?: string;
      description?: string;
      buttonText?: string;
      imageUrl?: string;
      videoUrl?: string;
      targetUrl: string;
      size?: string;
      enabled?: boolean;
      views?: number;
      clicks?: number;
    }>;
  }>
> {
  if (isDevEnvironment()) {
    const ads = devGet<{
      enabled: boolean;
      masterToggle: boolean;
      slots: Array<{
        slotId: string;
        creativeId?: string;
        imageUrl?: string;
        targetUrl?: string;
        enabled: boolean;
      }>;
      creatives: Array<{
        id: string;
        imageUrl: string;
        targetUrl: string;
        enabled?: boolean;
      }>;
    }>("ad_config");
    if (ads !== null) {
      return new TypeUZResponse("Ad config retrieved", ads);
    }
    const defaultConfig = {
      enabled: false,
      masterToggle: false,
      slots: [] as Array<{
        slotId: string;
        creativeId?: string;
        imageUrl?: string;
        targetUrl?: string;
        enabled: boolean;
      }>,
      creatives: [] as Array<{
        id: string;
        imageUrl: string;
        targetUrl: string;
        enabled?: boolean;
      }>,
    };
    return new TypeUZResponse("Ad config retrieved", defaultConfig);
  }

  try {
    const row = await db.queryOne<{ data: unknown }>(
      "SELECT data FROM configuration WHERE _id = 'ad_config'",
    );
    if (row?.data === undefined || row.data === null) {
      return new TypeUZResponse("Ad config retrieved", {
        enabled: false,
        masterToggle: false,
        slots: [],
        creatives: [],
      });
    }
    const rawAds = row.data as any; const ads = { enabled: false, masterToggle: false, slots: [], creatives: [], ...rawAds } as {
      enabled: boolean;
      masterToggle: boolean;
      slots: Array<{
        slotId: string;
        creativeId?: string;
        imageUrl?: string;
        targetUrl?: string;
        enabled: boolean;
      }>;
      creatives: Array<{
        id: string;
        imageUrl: string;
        targetUrl: string;
        enabled?: boolean;
      }>;
    };
    return new TypeUZResponse("Ad config retrieved", ads);
  } catch {
    return new TypeUZResponse("Ad config retrieved", {
      enabled: false,
      masterToggle: false,
      slots: [],
      creatives: [],
    });
  }
}

export async function updateAdConfig(
  req: TypeUZRequest<undefined, UpdateAdConfigRequest>,
): Promise<
  TypeUZResponse<{
    enabled: boolean;
    masterToggle: boolean;
    slots: Array<{
      slotId: string;
      creativeId?: string;
      mediaType?: "image" | "video" | "link";
      title?: string;
      description?: string;
      buttonText?: string;
      imageUrl?: string;
      videoUrl?: string;
      targetUrl?: string;
      size?: string;
      enabled: boolean;
      views?: number;
      clicks?: number;
    }>;
    creatives: Array<{
      id: string;
      mediaType?: "image" | "video" | "link";
      title?: string;
      description?: string;
      buttonText?: string;
      imageUrl?: string;
      videoUrl?: string;
      targetUrl: string;
      size?: string;
      enabled?: boolean;
      views?: number;
      clicks?: number;
    }>;
  }>
> {
  const config = req.body;

  if (isDevEnvironment()) {
    devSet("ad_config", config);
    safeImportantLog(
      "admin_ad_config_updated",
      {},
      req.ctx.decodedToken?.uid ?? "",
    );
    return new TypeUZResponse("Ad config updated", config);
  }

  try {
    await db.query(
      `INSERT INTO configuration (_id, data) VALUES ('ad_config', $1::jsonb)
       ON CONFLICT (_id) DO UPDATE SET data = $1::jsonb`,
      [JSON.stringify(config)],
    );
    safeImportantLog(
      "admin_ad_config_updated",
      {},
      req.ctx.decodedToken?.uid ?? "",
    );
    return new TypeUZResponse("Ad config updated", config);
  } catch {
    throw new TypeUZError(500, "Failed to update ad config");
  }
}

export async function addCreative(
  req: TypeUZRequest<undefined, AddCreativeRequest>,
): Promise<
  TypeUZResponse<{
    id: string;
    mediaType?: "image" | "video" | "link";
    title?: string;
    description?: string;
    buttonText?: string;
    imageUrl?: string;
    videoUrl?: string;
    targetUrl: string;
    size?: string;
    enabled?: boolean;
    views?: number;
    clicks?: number;
  }>
> {
  const {
    mediaType,
    title,
    description,
    buttonText,
    imageUrl,
    videoUrl,
    targetUrl,
    size,
  } = req.body;
  const trimmedTarget = (targetUrl ?? "").trim();
  const normalizedTarget =
    trimmedTarget && !/^https?:\/\//i.test(trimmedTarget)
      ? `https://${trimmedTarget}`
      : trimmedTarget;
  const cleanImage = (imageUrl ?? "").trim();
  const cleanVideo = (videoUrl ?? "").trim();
  const resolvedMediaType: "image" | "video" | "link" =
    mediaType ??
    (cleanVideo !== "" ? "video" : cleanImage !== "" ? "image" : "link");

  if (resolvedMediaType === "image" && cleanImage === "") {
    throw new TypeUZError(422, "Rasm fayli yoki rasm URL majburiy");
  }
  if (resolvedMediaType === "video" && cleanVideo === "") {
    throw new TypeUZError(422, "Video fayli yoki video URL majburiy");
  }
  if (
    resolvedMediaType === "link" &&
    normalizedTarget === "" &&
    !(title?.trim())
  ) {
    throw new TypeUZError(422, "Havola yoki sarlavha majburiy");
  }

  const newCreative = {
    id: crypto.randomUUID(),
    mediaType: resolvedMediaType,
    title: title?.trim() || undefined,
    description: description?.trim() || undefined,
    buttonText: buttonText?.trim() || undefined,
    imageUrl: cleanImage,
    videoUrl: cleanVideo || undefined,
    targetUrl: normalizedTarget,
    size,
    enabled: true,
    views: 0,
    clicks: 0,
  };

  if (isDevEnvironment()) {
    const ads = devGet<{
      enabled: boolean;
      masterToggle: boolean;
      slots: Array<{
        slotId: string;
        creativeId?: string;
        imageUrl?: string;
        targetUrl?: string;
        enabled: boolean;
      }>;
      creatives: Array<{
        id: string;
        title?: string;
        imageUrl: string;
        targetUrl: string;
        enabled?: boolean;
        views?: number;
        clicks?: number;
      }>;
    }>("ad_config") ?? {
      enabled: false,
      masterToggle: false,
      slots: [],
      creatives: [],
    };
    ads.creatives.push(newCreative);
    devSet("ad_config", ads);
    safeImportantLog(
      "admin_creative_added",
      { id: newCreative.id },
      req.ctx.decodedToken?.uid ?? "",
    );
    return new TypeUZResponse("Creative added", newCreative);
  }

  try {
    const row = await db.queryOne<{ data: unknown }>(
      "SELECT data FROM configuration WHERE _id = 'ad_config'",
    );
    const ads = {
      enabled: false,
      masterToggle: false,
      slots: [],
      creatives: [],
      ...(row?.data || {}),
    } as any;
    if (!ads.creatives) ads.creatives = [];
    ads.creatives.push(newCreative);
    await db.query(
      "INSERT INTO configuration (_id, data) VALUES ('ad_config', $1::jsonb) ON CONFLICT (_id) DO UPDATE SET data = $1::jsonb",
      [JSON.stringify(ads)],
    );
    safeImportantLog(
      "admin_creative_added",
      { id: newCreative.id },
      req.ctx.decodedToken?.uid ?? "",
    );
    return new TypeUZResponse("Creative added", newCreative);
  } catch {
    throw new TypeUZError(500, "Failed to add creative");
  }
}

export async function deleteCreative(
  req: TypeUZRequest<undefined, undefined, DeleteCreativeParams>,
): Promise<TypeUZResponse> {
  const { id } = req.params;

  if (isDevEnvironment()) {
    const ads = devGet<{
      enabled: boolean;
      masterToggle: boolean;
      slots: Array<{
        slotId: string;
        creativeId?: string;
        imageUrl?: string;
        targetUrl?: string;
        enabled: boolean;
      }>;
      creatives: Array<{
        id: string;
        imageUrl: string;
        targetUrl: string;
        enabled?: boolean;
      }>;
    }>("ad_config");
    if (ads !== null) {
      ads.creatives = ads.creatives.filter((c) => c.id !== id);
      ads.slots = ads.slots.map((s) =>
        s.creativeId === id
          ? { ...s, creativeId: "", imageUrl: "", targetUrl: "", enabled: false }
          : s,
      );
      devSet("ad_config", ads);
    }
    safeImportantLog(
      "admin_creative_deleted",
      { id },
      req.ctx.decodedToken?.uid ?? "",
    );
    return new TypeUZResponse("Creative deleted", null);
  }

  try {
    const row = await db.queryOne<{ data: unknown }>(
      "SELECT data FROM configuration WHERE _id = 'ad_config'",
    );
    if (row?.data) {
      const ads = {
        enabled: false,
        masterToggle: false,
        slots: [],
        creatives: [],
        ...(row.data as any),
      };
      if (Array.isArray(ads.creatives)) {
        ads.creatives = ads.creatives.filter((c: any) => c.id !== id);
      }
      if (Array.isArray(ads.slots)) {
        ads.slots = ads.slots.map((s: any) =>
          s.creativeId === id
            ? { ...s, creativeId: "", imageUrl: "", targetUrl: "", enabled: false }
            : s,
        );
      }
      await db.query(
        "UPDATE configuration SET data = $1::jsonb WHERE _id = 'ad_config'",
        [JSON.stringify(ads)],
      );
    }
    safeImportantLog(
      "admin_creative_deleted",
      { id },
      req.ctx.decodedToken?.uid ?? "",
    );
    return new TypeUZResponse("Creative deleted", null as never);
  } catch {
    throw new TypeUZError(500, "Failed to delete creative");
  }
}

export async function sendForgotPasswordEmail(
  req: TypeUZRequest<undefined, SendForgotPasswordEmailRequest>,
): Promise<TypeUZResponse> {
  const { email } = req.body;

  try {
    const user = isDevEnvironment()
      ? ((devGet<Record<string, { uid: string; name: string; email: string }>>(
          "users_by_email",
        ) ?? {})[email.toLowerCase()] ?? null)
      : await UserDAL.findByEmail(email);
    if (!user) {
      return new TypeUZResponse("Parolni tiklash so'rovi qabul qilindi", null);
    }

    const resetToken = crypto.randomBytes(32).toString("hex");
    const expiresAt = Date.now() + 60 * 60 * 1000; // 1 hour

    if (isDevEnvironment()) {
      const resets =
        devGet<
          Record<string, { uid: string; token: string; expiresAt: number }>
        >("password_resets") ?? {};
      resets[resetToken] = { uid: user.uid, token: resetToken, expiresAt };
      devSet("password_resets", resets);
      Logger.info(
        `[DEV] Password reset for ${email}: ${getFrontendUrl()}/reset-password?token=${resetToken}`,
      );
    } else {
      const resetCollection = db.collection("password-resets") as unknown as {
        insertOne: (doc: Record<string, unknown>) => Promise<unknown>;
      };
      await resetCollection.insertOne({
        uid: user.uid,
        token: resetToken,
        expiresAt,
      });

      if (isEmailClientInitialized()) {
        await emailQueue.sendForgotPasswordEmail(
          email,
          user.name,
          `${getFrontendUrl()}/reset-password?token=${resetToken}`,
        );
      }
    }

    safeImportantLog(
      "admin_forgot_password_email",
      { email, uid: user.uid },
      req.ctx.decodedToken?.uid ?? "",
    );

    return new TypeUZResponse("Parolni tiklash so'rovi qabul qilindi", null);
  } catch (e) {
    Logger.error(`sendForgotPasswordEmail error: ${getErrorMessage(e)}`);
    return new TypeUZResponse("Parolni tiklash so'rovi qabul qilindi", null);
  }
}

// --- Site Content ---
type SiteContentData = {
  hero: { title: string; subtitle: string; description: string };
  features: Array<{ icon: string; title: string; description: string }>;
  aboutCards: Array<{ icon: string; title: string; description: string }>;
  footer: { brandName: string; tagline: string; telegram: string };
};

const SITE_CONTENT_KEY = "site_content";
const THEME_SETTINGS_KEY = "theme_settings";

const defaultSiteContent: SiteContentData = {
  hero: {
    title: "TypeUZ",
    subtitle: "Tez yozishni o'rganing",
    description:
      "O'zbekistonning birinchi yozuv tezligini o'lchash platformasi. Klaviaturada tez va aniq yozishni o'rganing.",
  },
  features: [
    {
      icon: "fa-tachometer-alt",
      title: "Tezlik",
      description: "Yozuv tezligingizni WPM da o'lchang",
    },
    {
      icon: "fa-chart-line",
      title: "Statistika",
      description: "Batafsil statistika va tahlillar",
    },
    {
      icon: "fa-trophy",
      title: "Reyting",
      description: "Boshqa foydalanuvchilar bilan raqobatlashing",
    },
  ],
  aboutCards: [
    {
      icon: "fa-language",
      title: "Ko'p tilli",
      description: "O'zbek, Rus va Ingliz tillarida yozing",
    },
    {
      icon: "fa-bolt",
      title: "Real vaqt",
      description: "Real vaqt rejimida natijalarni kuzating",
    },
    {
      icon: "fa-mobile-alt",
      title: "Moslashuvchan",
      description: "Barcha qurilmalarda ishlaydi",
    },
  ],
  footer: {
    brandName: "TypeX.uz",
    tagline: "O'zbekistonning yozuv tezligi platformasi",
    telegram: "https://t.me/typex_uz",
  },
};

async function loadConfigDoc<T extends object>(
  key: string,
  fallback: T,
): Promise<T> {
  if (isDevEnvironment()) {
    return devGet<T>(key) ?? fallback;
  }
  try {
    const row = await db.queryOne<{ data: T }>(
      "SELECT data FROM configuration WHERE _id = $1",
      [key],
    );
    if (row?.data !== undefined && row.data !== null) {
      return { ...fallback, ...row.data };
    }
  } catch (e) {
    Logger.warning(`Failed to load ${key} from configuration: ${String(e)}`);
  }
  return fallback;
}

async function saveConfigDoc<T extends object>(key: string, data: T): Promise<void> {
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

export async function getSiteContent(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<SiteContentData>> {
  const content = await loadConfigDoc(SITE_CONTENT_KEY, defaultSiteContent);
  return new TypeUZResponse("Site content retrieved", content);
}

export async function updateSiteContent(
  req: TypeUZRequest<undefined, SiteContentData>,
): Promise<TypeUZResponse<SiteContentData>> {
  const data = req.body;
  await saveConfigDoc(SITE_CONTENT_KEY, data);
  return new TypeUZResponse("Site content updated", data);
}

// --- Theme Settings ---
type ThemeSettingsData = {
  accentColor: string;
  isDark?: boolean;
};

const defaultThemeSettings: ThemeSettingsData = {
  accentColor: "#ff5a1f",
  isDark: true,
};

export async function getThemeSettings(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<ThemeSettingsData>> {
  const settings = await loadConfigDoc(
    THEME_SETTINGS_KEY,
    defaultThemeSettings,
  );
  return new TypeUZResponse("Theme settings retrieved", settings);
}

export async function updateThemeSettings(
  req: TypeUZRequest<undefined, ThemeSettingsData>,
): Promise<TypeUZResponse<ThemeSettingsData>> {
  const data = req.body;
  await saveConfigDoc(THEME_SETTINGS_KEY, data);
  return new TypeUZResponse("Theme settings updated", data);
}

// --- Login Analytics ---
const LOGIN_LOG_KEY_CTRL = "login_log";

async function getLoginLogCtrl(): Promise<Array<{ uid: string; timestamp: number }>> {
  if (isDevEnvironment()) {
    return devGet<Array<{ uid: string; timestamp: number }>>(LOGIN_LOG_KEY_CTRL) ?? [];
  } else {
    try {
      const { getDb } = await import("../../init/db.js");
      const dbClient = getDb();
      if (!dbClient) return [];
      const res = await dbClient.query("SELECT data FROM configuration WHERE _id = 'login_log'");
      return res.rows.length > 0 ? (res.rows[0].data as Array<{uid:string, timestamp:number}>) : [];
    } catch (e) {
      console.error("Failed to read login log from pg:", e);
      return [];
    }
  }
}

export async function getSignupsByDay(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<Array<{ date: string; count: number }>>> {
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const raw = await getUsersArray();
  const dayMap = new Map<string, number>();
  for (const u of raw) {
    if (u["addedAt"] !== undefined && (u["addedAt"] as number) >= thirtyDaysAgo) {
      const d = new Date(u["addedAt"] as number).toISOString().slice(0, 10);
      dayMap.set(d, (dayMap.get(d) ?? 0) + 1);
    }
  }
  const data = Array.from(dayMap.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return new TypeUZResponse("Signups data", data);
}

export async function getLoginsByDay(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<Array<{ date: string; count: number }>>> {
  const thirtyDaysAgo = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const allLogs = await getLoginLogCtrl();
  const log = allLogs.filter((e) => e.timestamp >= thirtyDaysAgo);
  const dayMap = new Map<string, number>();
  for (const e of log) {
    const d = new Date(e.timestamp).toISOString().slice(0, 10);
    dayMap.set(d, (dayMap.get(d) ?? 0) + 1);
  }
  if (!isDevEnvironment()) {
    try {
      const users = await getUsersArray();
      for (const u of users) {
        const ts = u["lastLoginAt"] as number | undefined;
        if (ts !== undefined && ts >= thirtyDaysAgo) {
          const d = new Date(ts).toISOString().slice(0, 10);
          dayMap.set(d, Math.max(dayMap.get(d) ?? 0, 1));
        }
      }
    } catch {
      // ignore
    }
  }
  const data = Array.from(dayMap.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return new TypeUZResponse("Logins per day", data);
}

export async function getLoginsByWeek(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<Array<{ week: string; count: number }>>> {
  const twelveWeeksAgo = Date.now() - 84 * 24 * 60 * 60 * 1000;
  const allLogs = await getLoginLogCtrl();
  const log = allLogs.filter((e) => e.timestamp >= twelveWeeksAgo);
  const weekMap = new Map<string, number>();
  for (const e of log) {
    const d = new Date(e.timestamp);
    const weekStart = new Date(d);
    weekStart.setDate(d.getDate() - d.getDay());
    const weekKey = weekStart.toISOString().slice(0, 10);
    weekMap.set(weekKey, (weekMap.get(weekKey) ?? 0) + 1);
  }
  if (!isDevEnvironment()) {
    try {
      const users = await getUsersArray();
      for (const u of users) {
        const ts = u["lastLoginAt"] as number | undefined;
        if (ts !== undefined && ts >= twelveWeeksAgo) {
          const d = new Date(ts);
          const weekStart = new Date(d);
          weekStart.setDate(d.getDate() - d.getDay());
          const weekKey = weekStart.toISOString().slice(0, 10);
          weekMap.set(weekKey, Math.max(weekMap.get(weekKey) ?? 0, 1));
        }
      }
    } catch {
      // ignore
    }
  }
  const data = Array.from(weekMap.entries())
    .map(([week, count]) => ({ week, count }))
    .sort((a, b) => a.week.localeCompare(b.week));
  return new TypeUZResponse("Logins per week", data);
}

// --- Notification History ---
const NOTIFICATIONS_KEY = "admin_notifications";

export async function getNotifications(_req: TypeUZRequest): Promise<
  TypeUZResponse<
    Array<{
      id: string;
      uid: string;
      subject: string;
      body: string;
      timestamp: number;
      read: boolean;
    }>
  >
> {
  if (isDevEnvironment()) {
    const list =
      devGet<
        Array<{
          id: string;
          uid: string;
          subject: string;
          body: string;
          timestamp: number;
          read: boolean;
        }>
      >(NOTIFICATIONS_KEY) ?? [];
    return new TypeUZResponse("Notifications retrieved", [...list].reverse());
  }
  try {
    const rows = await db.queryAll<{
      id: string;
      uid: string;
      subject: string;
      body: string;
      timestamp: number;
      read: boolean;
    }>(
      "SELECT id::text AS id, uid, subject, body, timestamp, read FROM notifications ORDER BY timestamp DESC LIMIT 100",
    );
    return new TypeUZResponse(
      "Notifications retrieved",
      rows.map((r) => ({ ...r, timestamp: Number(r.timestamp) })),
    );
  } catch (e) {
    Logger.warning(`Failed to fetch notifications history: ${String(e)}`);
    return new TypeUZResponse("Notifications retrieved", []);
  }
}

// --- Legal Content ---
const LEGAL_CONTENT_KEY = "legal_content";

const defaultLegalContent = {
  privacy: {
    title: "Maxfiylik siyosati",
    content:
      "Ushbu Maxfiylik siyosati TypeUZ.uz platformasi foydalanuvchilarning shaxsiy ma'lumotlarini qanday to'plashi, saqlashi va himoya qilishini belgilaydi.",
  },
  terms: {
    title: "Foydalanish shartlari",
    content:
      "Ushbu Foydalanish shartlari TypeUZ.uz platformasidan foydalanish qoidalarini belgilaydi. Platformadan foydalanish orqali siz ushbu shartlarga rozilik bildirasiz.",
  },
  security: {
    title: "Xavfsizlik siyosati",
    content:
      "TypeUZ.uz platformasi foydalanuvchilar ma'lumotlarining xavfsizligini ta'minlash uchun barcha zarur choralarni ko'radi.",
  },
};

export async function getLegalContent(
  _req: TypeUZRequest,
): Promise<TypeUZResponse<typeof defaultLegalContent>> {
  const content = await loadConfigDoc(LEGAL_CONTENT_KEY, defaultLegalContent);
  return new TypeUZResponse("Legal content retrieved", content);
}

export async function updateLegalContent(
  req: TypeUZRequest<undefined, typeof defaultLegalContent>,
): Promise<TypeUZResponse> {
  await saveConfigDoc(LEGAL_CONTENT_KEY, req.body);
  return new TypeUZResponse("Legal content updated", null);
}

// --- List Users (paginated) ---
type ListUserRecord = {
  uid: string;
  name: string;
  email: string;
  banned: boolean;
  addedAt?: number;
  pbs?: Record<string, number>;
  personalBests?: Record<string, unknown>;
  completedTests?: number;
  startedTests?: number;
  timeTyping?: number;
  streak?: number;
  maxStreak?: number;
  xp?: number;
  gender?: string | null;
  age?: number | null;
  avatar?: string | null;
  lastLoginAt?: number;
};

export async function listUsers(
  req: TypeUZRequest<{ skip: number; limit: number }>,
): Promise<TypeUZResponse<{ total: number; users: ListUserRecord[] }>> {
  const skip = Number(req.query?.skip ?? 0) || 0;
  const limit = Number(req.query?.limit ?? 25) || 25;
  Logger.info(`[ADMIN] listUsers called with skip=${skip}, limit=${limit}`);

  if (db.getPool() === undefined) {
    const byUid =
      devGet<Record<string, { uid: string; email: string; name: string }>>(
        "users_by_uid",
      ) ?? {};
    const list = Object.values(byUid);
    const users: ListUserRecord[] = list.slice(skip, skip + limit).map((u) => {
      const profile =
        devGet<Record<string, unknown>>(`user_profile_${u.uid}`) ?? {};
      return {
        uid: u.uid,
        name: u.name,
        email: u.email,
        banned: (profile["banned"] as boolean) ?? false,
        addedAt: (profile["addedAt"] as number) ?? Date.now(),
        completedTests: (profile["completedTests"] as number) ?? 0,
        startedTests: (profile["startedTests"] as number) ?? 0,
        timeTyping: (profile["timeTyping"] as number) ?? 0,
        lastLoginAt: (profile["lastLoginAt"] as number) ?? undefined,
        streak: (profile["streak"] as number) ?? 0,
        maxStreak: (profile["maxStreak"] as number) ?? 0,
        xp: (profile["xp"] as number) ?? 0,
        gender: (profile["gender"] as string) ?? null,
        age: (profile["age"] as number) ?? null,
        avatar: (profile["avatar"] as string) ?? null,
        pbs: ((profile["personal_bests"] || profile["pbs"]) as Record<string, number>) ?? {},
        personalBests:
          (profile["personalBests"] as Record<string, unknown>) ?? {},
      };
    });
    return new TypeUZResponse("Users listed", {
      total: list.length,
      users,
    });
  }

  try {
    const totalResult = await db.queryOne<{ count: number | string }>(
      "SELECT COUNT(*)::int AS count FROM users WHERE uid NOT LIKE 'guest_%'",
    );
    const total = Number(totalResult?.count ?? 0);
    const rawUsers = await db.queryAll<any>(
      "SELECT u.uid, u.name, u.email, u.banned, u.added_at, u.completed_tests, u.started_tests, u.time_typing, u.last_login_at, u.streak, u.xp, u.gender, u.age, u.avatar, COALESCE(u.ad_views, 0)::int AS ad_views, u.personal_bests, (SELECT row_to_json(r) FROM results r WHERE r.uid = u.uid ORDER BY r.timestamp DESC LIMIT 1) AS last_test FROM users u WHERE u.uid NOT LIKE 'guest_%' ORDER BY u.added_at DESC NULLS LAST OFFSET $1 LIMIT $2",
      [skip, limit],
    );

    return new TypeUZResponse("Users listed", {
      total,
      users: rawUsers.map((u) => {
        const pbs: Record<string, number> = {};
        if (u.personal_bests) {
          for (const [mode, val] of Object.entries(u.personal_bests)) {
            if (val && typeof val === "object") {
              for (const [mode2, list] of Object.entries(val)) {
                if (Array.isArray(list) && list.length > 0) {
                  const best = list.reduce(
                    (max: number, cur: { wpm?: number }) =>
                      Math.max(max, cur?.wpm ?? 0),
                    0,
                  );
                  if (best > 0) pbs[`${mode}_${mode2}`] = best;
                }
              }
            }
          }
        }
        return {
          uid: u.uid ?? "",
          name: u.name ?? "",
          email: u.email ?? "",
          banned: u.banned ?? false,
          addedAt:
            u.added_at !== null && u.added_at !== undefined
              ? Number(u.added_at)
              : undefined,
          completedTests: u.completed_tests ?? 0,
          startedTests: u.started_tests ?? 0,
          timeTyping: u.time_typing ?? 0,
          lastLoginAt:
            u.last_login_at !== null && u.last_login_at !== undefined
              ? Number(u.last_login_at)
              : undefined,
          streak:
            typeof u.streak === "object" && u.streak
              ? u.streak.length
              : (u.streak ?? 0),
          maxStreak:
            typeof u.streak === "object" && u.streak ? u.streak.maxLength : 0,
          xp: u.xp ?? 0,
          gender: u.gender ?? null,
          age: u.age ?? null,
          avatar: u.avatar ?? null,
          adViews: u.ad_views ?? 0,
          pbs,
          personalBests: u.personal_bests ?? {},
          lastTest: u.last_test ?? null,
        };
      }),
    });
  } catch (e) {
    Logger.error("[ADMIN] listUsers query failed");
    console.error(e);
    const allUsers = devGet<Array<Record<string, unknown>>>("users") ?? [];
    return new TypeUZResponse("Users listed", {
      total: allUsers.length,
      users: allUsers
        .slice(req.query.skip, req.query.skip + req.query.limit)
        .map((u) => ({
          uid: (u["uid"] as string) ?? "",
          name: (u["name"] as string) ?? "",
          email: (u["email"] as string) ?? "",
          banned: (u["banned"] as boolean) ?? false,
          addedAt: u["addedAt"] as number | undefined,
          completedTests: u["completedTests"] as number | undefined,
          timeTyping: u["timeTyping"] as number | undefined,
          lastLoginAt: (u["lastLoginAt"] as number) ?? undefined,
          streak: u["streak"] as number | undefined,
          pbs: (u["personal_bests"] || u["pbs"]) as Record<string, number> | undefined,
        })),
    });
  }
}

export async function getTopAdWatchers(_req: TypeUZRequest): Promise<TypeUZResponse<Array<{ name: string; adViews: number }>>> {
  const { getDb } = await import('../../init/db.js');
  const db = getDb();
  if (!db) return new TypeUZResponse('No DB', []);
  const res = await db.query('SELECT name, ad_views FROM users WHERE ad_views > 0 ORDER BY ad_views DESC LIMIT 10');
  return new TypeUZResponse('Success', res.rows.map(r => ({ name: r.name, adViews: r.ad_views })));
}

export async function getCertificatesOverview(
  _req: TypeUZRequest,
): Promise<
  TypeUZResponse<{
    certificates: Array<{
      id: string;
      uid: string;
      recipientName: string;
      wpm: number;
      acc: number;
      score: number;
      tier: string;
      language: string;
      issuedAt: number;
    }>;
    attempts: Array<{
      id: string;
      uid: string;
      recipientName: string;
      wpm: number;
      acc: number;
      score: number;
      passed: boolean;
      reason: string | null;
      language: string;
      certId: string | null;
      createdAt: number;
    }>;
  }>
> {
  if (isDevEnvironment()) {
    return new TypeUZResponse("Loaded", { certificates: [], attempts: [] });
  }

  const certsRows = await db.queryAll<Record<string, unknown>>(
    `SELECT id, uid, recipient_name, wpm, acc, score, tier, language, issued_at
     FROM certificates
     ORDER BY issued_at DESC
     LIMIT 200`,
  );

  const attemptRows = await db.queryAll<Record<string, unknown>>(
    `SELECT id, uid, recipient_name, wpm, acc, score, passed, reason, language, cert_id, created_at
     FROM certificate_attempts
     ORDER BY created_at DESC
     LIMIT 200`,
  );

  return new TypeUZResponse("Certificates overview", {
    certificates: certsRows.map((r) => ({
      id: String(r["id"] ?? ""),
      uid: String(r["uid"] ?? ""),
      recipientName: String(r["recipient_name"] ?? ""),
      wpm: Number(r["wpm"] ?? 0),
      acc: Number(r["acc"] ?? 0),
      score: Number(r["score"] ?? Math.round(Number(r["acc"] ?? 0) * 10)),
      tier: String(r["tier"] ?? "Standard"),
      language: String(r["language"] ?? "uzbek"),
      issuedAt: Number(r["issued_at"] ?? 0),
    })),
    attempts: attemptRows.map((r) => ({
      id: String(r["id"] ?? ""),
      uid: String(r["uid"] ?? ""),
      recipientName: String(r["recipient_name"] ?? ""),
      wpm: Number(r["wpm"] ?? 0),
      acc: Number(r["acc"] ?? 0),
      score: Number(r["score"] ?? 0),
      passed: Boolean(r["passed"]),
      reason: r["reason"] ? String(r["reason"]) : null,
      language: String(r["language"] ?? "uzbek"),
      certId: r["cert_id"] ? String(r["cert_id"]) : null,
      createdAt: Number(r["created_at"] ?? 0),
    })),
  });
}

export async function updateCertificate(
  req: TypeUZRequest<
    undefined,
    { recipientName?: string; tier?: string; wpm?: number },
    { id: string }
  >,
): Promise<TypeUZResponse<null>> {
  const id = req.params.id;
  const { recipientName, tier, wpm } = req.body;
  if (!id) throw new TypeUZError(400, "Sertifikat ID ko'rsatilmagan");

  if (!isDevEnvironment()) {
    if (recipientName !== undefined) {
      await db.query(`UPDATE certificates SET recipient_name = $1 WHERE id = $2`, [
        recipientName.trim(),
        id,
      ]);
    }
    if (tier !== undefined) {
      await db.query(`UPDATE certificates SET tier = $1 WHERE id = $2`, [
        tier.trim(),
        id,
      ]);
    }
    if (wpm !== undefined) {
      await db.query(`UPDATE certificates SET wpm = $1 WHERE id = $2`, [
        Number(wpm),
        id,
      ]);
    }
  }
  return new TypeUZResponse("Sertifikat yangilandi", null);
}

export async function deleteCertificate(
  req: TypeUZRequest<undefined, undefined, { id: string }>,
): Promise<TypeUZResponse<null>> {
  const id = req.params.id;
  if (!id) throw new TypeUZError(400, "Sertifikat ID ko'rsatilmagan");

  if (!isDevEnvironment()) {
    await db.query(`DELETE FROM certificates WHERE id = $1`, [id]);
  }
  return new TypeUZResponse("Sertifikat o'chirildi", null);
}

export async function getGamesOverview(
  _req: TypeUZRequest,
): Promise<
  TypeUZResponse<{
    games: Array<{
      id: string;
      slug: string;
      title: string;
      subtitle: string;
      badge: string;
      isEnabled: boolean;
      sortOrder: number;
      updatedAt: number;
    }>;
    scores: Array<{
      id: string;
      gameId: string;
      playerName: string;
      wpm: number;
      score: number;
      rankOrStage: string | null;
      won: boolean;
      language: string;
      createdAt: number;
    }>;
  }>
> {
  if (isDevEnvironment()) {
    return new TypeUZResponse("Games overview", { games: [], scores: [] });
  }

  const gameRows = await db.queryAll<Record<string, unknown>>(
    `SELECT id, slug, title, subtitle, badge, is_enabled, sort_order, updated_at
     FROM games_config
     ORDER BY sort_order ASC, id ASC`,
  );

  const scoreRows = await db.queryAll<Record<string, unknown>>(
    `SELECT id, game_id, player_name, wpm, score, rank_or_stage, won, language, created_at
     FROM game_scores
     ORDER BY created_at DESC
     LIMIT 150`,
  );

  return new TypeUZResponse("Games overview", {
    games: gameRows.map((g) => ({
      id: String(g["id"] ?? ""),
      slug: String(g["slug"] ?? ""),
      title: String(g["title"] ?? ""),
      subtitle: String(g["subtitle"] ?? ""),
      badge: String(g["badge"] ?? ""),
      isEnabled: Boolean(g["is_enabled"]),
      sortOrder: Number(g["sort_order"] ?? 1),
      updatedAt: Number(g["updated_at"] ?? 0),
    })),
    scores: scoreRows.map((s) => ({
      id: String(s["id"] ?? ""),
      gameId: String(s["game_id"] ?? ""),
      playerName: String(s["player_name"] ?? ""),
      wpm: Number(s["wpm"] ?? 0),
      score: Number(s["score"] ?? 0),
      rankOrStage: s["rank_or_stage"] ? String(s["rank_or_stage"]) : null,
      won: Boolean(s["won"]),
      language: String(s["language"] ?? "uzbek"),
      createdAt: Number(s["created_at"] ?? 0),
    })),
  });
}

export async function upsertGameConfig(
  req: TypeUZRequest<
    undefined,
    {
      id: string;
      slug: string;
      title: string;
      subtitle: string;
      badge: string;
      isEnabled: boolean;
      sortOrder: number;
    }
  >,
): Promise<TypeUZResponse<null>> {
  const b = req.body;
  const now = Date.now();
  if (!isDevEnvironment()) {
    await db.query(
      `INSERT INTO games_config (id, slug, title, subtitle, badge, is_enabled, sort_order, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         slug = EXCLUDED.slug,
         title = EXCLUDED.title,
         subtitle = EXCLUDED.subtitle,
         badge = EXCLUDED.badge,
         is_enabled = EXCLUDED.is_enabled,
         sort_order = EXCLUDED.sort_order,
         updated_at = EXCLUDED.updated_at`,
      [
        b.id.trim(),
        b.slug.trim(),
        b.title.trim(),
        b.subtitle.trim(),
        b.badge.trim(),
        Boolean(b.isEnabled),
        Number(b.sortOrder),
        now,
      ],
    );
  }
  return new TypeUZResponse("O'yin sozlamalari saqlandi", null);
}

export async function deleteGameConfig(
  req: TypeUZRequest<undefined, undefined, { id: string }>,
): Promise<TypeUZResponse<null>> {
  const id = req.params.id;
  if (!id) throw new TypeUZError(400, "O'yin ID ko'rsatilmagan");
  if (!isDevEnvironment()) {
    await db.query(`DELETE FROM games_config WHERE id = $1`, [id]);
  }
  return new TypeUZResponse("O'yin o'chirildi", null);
}

export async function getCodeOverview(
  _req: TypeUZRequest,
): Promise<
  TypeUZResponse<{
    disabledLanguages: string[];
    customSnippets: Array<{
      id: string;
      language: string;
      title: string;
      filename: string;
      difficulty: "beginner" | "intermediate" | "advanced";
      description: string;
      code: string;
      isEnabled: boolean;
      updatedAt: number;
    }>;
    scores: Array<{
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
    }>;
  }>
> {
  const { getCodeConfigDoc, getCodeScoresList } = await import(
    "../../utils/code-store.js"
  );
  const [doc, scores] = await Promise.all([
    getCodeConfigDoc(),
    getCodeScoresList(),
  ]);
  return new TypeUZResponse("Code overview loaded", {
    disabledLanguages: doc.disabledLanguages,
    customSnippets: doc.customSnippets,
    scores,
  });
}

export async function updateCodeLanguages(
  req: TypeUZRequest<undefined, { disabledLanguages: string[] }>,
): Promise<TypeUZResponse<null>> {
  const { getCodeConfigDoc, saveCodeConfigDoc } = await import(
    "../../utils/code-store.js"
  );
  const doc = await getCodeConfigDoc();
  doc.disabledLanguages = Array.isArray(req.body.disabledLanguages)
    ? req.body.disabledLanguages.map((l) => String(l).trim())
    : [];
  await saveCodeConfigDoc(doc);
  return new TypeUZResponse("Dasturlash tillari yangilandi", null);
}

export async function upsertCodeSnippet(
  req: TypeUZRequest<
    undefined,
    {
      id: string;
      language: string;
      title: string;
      filename: string;
      difficulty: "beginner" | "intermediate" | "advanced";
      description: string;
      code: string;
      isEnabled: boolean;
    }
  >,
): Promise<TypeUZResponse<null>> {
  const { getCodeConfigDoc, saveCodeConfigDoc } = await import(
    "../../utils/code-store.js"
  );
  const doc = await getCodeConfigDoc();
  const b = req.body;
  const entry = {
    id: b.id.trim(),
    language: b.language.trim(),
    title: b.title.trim(),
    filename: b.filename.trim(),
    difficulty: b.difficulty,
    description: b.description.trim(),
    code: b.code.replace(/\r\n/g, "\n"),
    isEnabled: Boolean(b.isEnabled),
    updatedAt: Date.now(),
  };
  const existingIdx = doc.customSnippets.findIndex((s) => s.id === entry.id);
  if (existingIdx >= 0) {
    doc.customSnippets[existingIdx] = entry;
  } else {
    doc.customSnippets.unshift(entry);
  }
  await saveCodeConfigDoc(doc);
  return new TypeUZResponse("Kod mashqi saqlandi", null);
}

export async function deleteCodeSnippet(
  req: TypeUZRequest<undefined, undefined, { id: string }>,
): Promise<TypeUZResponse<null>> {
  const id = req.params.id;
  if (!id) throw new TypeUZError(400, "Snippet ID ko'rsatilmagan");
  const { getCodeConfigDoc, saveCodeConfigDoc } = await import(
    "../../utils/code-store.js"
  );
  const doc = await getCodeConfigDoc();
  doc.customSnippets = doc.customSnippets.filter((s) => s.id !== id);
  await saveCodeConfigDoc(doc);
  return new TypeUZResponse("Kod mashqi o'chirildi", null);
}

