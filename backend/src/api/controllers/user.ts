import {
  escapeTelegramMarkdown,
  getTelegramBotToken,
  getTelegramChatIds,
} from "../../utils/telegram";
import Logger from "../../utils/logger";
import * as UserDAL from "../../dal/user";
import TypeUZError, {
  getErrorMessage,
  isFirebaseError,
} from "../../utils/error";
import { TypeUZResponse } from "../../utils/typeuz-response";
import * as DiscordUtils from "../../utils/discord";
import {
  buildAgentLog,
  getFrontendUrl,
  isDevEnvironment,
  omit,
  replaceObjectId,
  replaceObjectIds,
  sanitizeString,
} from "../../utils/misc";
import GeorgeQueue from "../../queues/george-queue";
import { deleteAllApeKeys } from "../../dal/ape-keys";
import { deleteAllPresets } from "../../dal/preset";
import {
  deleteAll as deleteAllResults,
  getResults,
  getLastResult,
} from "../../dal/result";
import { deleteConfig } from "../../dal/config";
import { verify } from "../../utils/captcha";
import * as LeaderboardsDAL from "../../dal/leaderboards";
import { purgeUserFromDailyLeaderboards } from "../../utils/daily-leaderboards";
import { purgeUserFromXpLeaderboards } from "../../services/weekly-xp-leaderboard";
import { v4 as uuidv4 } from "uuid";
import * as ReportDAL from "../../dal/report";
import emailQueue from "../../queues/email-queue";
import FirebaseAdmin from "../../init/firebase-admin";
import * as AuthUtil from "../../utils/auth";
import * as Dates from "date-fns";
import { UTCDateMini } from "@date-fns/utc";
import * as BlocklistDal from "../../dal/blocklist";
import {
  AllTimeLbs,
  ResultFilters,
  User,
  UserProfile,
  CountByYearAndDay,
  TestActivity,
  UserProfileDetails,
} from "@typeuz/schemas/users";
import { addImportantLog, addLog, deleteUserLogs } from "../../dal/logs";
import { sendForgotPasswordEmail as authSendForgotPasswordEmail } from "../../utils/auth";
import {
  AddCustomThemeRequest,
  AddCustomThemeResponse,
  AddFavoriteQuoteRequest,
  AddResultFilterPresetRequest,
  AddResultFilterPresetResponse,
  AddTagRequest,
  AddTagResponse,
  CheckNamePathParameters,
  CheckNameResponse,
  CreateUserRequest,
  DeleteCustomThemeRequest,
  EditCustomThemeRequst,
  EditTagRequest,
  ForgotPasswordEmailRequest,
  GetCurrentTestActivityResponse,
  GetCustomThemesResponse,
  GetDiscordOauthLinkResponse,
  GetFavoriteQuotesResponse,
  GetFriendsResponse,
  GetPersonalBestsQuery,
  GetPersonalBestsResponse,
  GetProfilePathParams,
  GetProfileQuery,
  GetProfileResponse,
  GetStatsResponse,
  GetStreakResponse,
  GetTagsResponse,
  GetTestActivityResponse,
  GetUserInboxResponse,
  GetUserResponse,
  WeeklyAnalysisResponse,
  LinkDiscordRequest,
  LinkDiscordResponse,
  RemoveFavoriteQuoteRequest,
  RemoveResultFilterPresetPathParams,
  ReportUserRequest,
  SetStreakHourOffsetRequest,
  TagIdPathParams,
  UpdateEmailRequest,
  UpdateLeaderboardMemoryRequest,
  UpdatePasswordRequest,
  UpdateUserInboxRequest,
  UpdateUserNameRequest,
  UpdateProfileDetailsRequest,
  UpdateUserProfileRequest,
  UpdateUserProfileResponse,
  WeeklyAnalysisDailyBreakdown,
} from "@typeuz/contracts/users";
import { MILLISECONDS_IN_DAY } from "@typeuz/util/date-and-time";
import { TypeUZRequest } from "../types";
import { tryCatch } from "@typeuz/util/trycatch";
import * as ConnectionsDal from "../../dal/connections";
import { PersonalBest } from "@typeuz/schemas/shared";
import bcrypt from "bcrypt";
import {
  getPasswordDocument,
  savePasswordDocument,
} from "../../utils/custom-auth-store";
import { type CertificateInfo } from "@typeuz/contracts/public";
import { devGet, devSet } from "../../utils/dev-store";

async function verifyCaptcha(captcha: string): Promise<void> {
  const { data: verified, error } = await tryCatch(verify(captcha));
  if (error) {
    throw new TypeUZError(
      422,
      "Request to the Captcha API failed, please try again later",
    );
  }
  if (!verified) {
    throw new TypeUZError(422, "Captcha challenge failed");
  }
}

export async function createNewUser(
  req: TypeUZRequest<undefined, CreateUserRequest>,
): Promise<TypeUZResponse> {
  const { name, firstName, lastName, captcha, gender, age, avatar } = req.body;
  const { email, uid } = req.ctx.decodedToken;

  try {
    await verifyCaptcha(captcha);

    if (email.endsWith("@tidal.lol") || email.endsWith("@selfbot.cc")) {
      throw new TypeUZError(400, "Invalid domain");
    }

    const available = await UserDAL.isNameAvailable(name, uid);
    if (!available) {
      throw new TypeUZError(409, "Username unavailable");
    }

    const blocklisted = await BlocklistDal.contains({ name, email });
    if (blocklisted) {
      throw new TypeUZError(409, "Username or email blocked");
    }

    await UserDAL.addUser(
      name,
      email,
      uid,
      gender,
      age,
      avatar,
      firstName,
      lastName,
    );
    void addImportantLog("user_created", `${name} ${email}`, uid);

    return new TypeUZResponse("User created", null);
  } catch (e) {
    //user was created in firebase from the frontend, remove it
    await firebaseDeleteUserIgnoreError(uid);
    throw e;
  }
}

export async function sendVerificationEmail(
  req: TypeUZRequest,
): Promise<TypeUZResponse> {
  const { email, uid } = req.ctx.decodedToken;

  if (
    req.ctx.decodedToken.customAuth === true ||
    process.env["BYPASS_FIREBASE"] === "true"
  ) {
    const userInfo = await UserDAL.getPartialUser(
      uid,
      "request verification email",
      ["uid", "name", "email", "verified"],
    );
    if (userInfo.verified === true) {
      throw new TypeUZError(400, "Email already verified");
    }
    await UserDAL.setVerified(uid, true).catch(() => undefined);
    return new TypeUZResponse("Email verified successfully", null);
  }

  const isVerified = (
    await FirebaseAdmin()
      .auth()
      .getUser(uid)
      .catch((e: unknown) => {
        throw new TypeUZError(
          500,
          "Auth user not found, even though the token got decoded",
          JSON.stringify({
            uid,
            email,
            stack: e instanceof Error ? e.stack : JSON.stringify(e),
          }),
          uid,
        );
      })
  ).emailVerified;
  if (isVerified) {
    throw new TypeUZError(400, "Email already verified");
  }

  const userInfo = await UserDAL.getPartialUser(
    uid,
    "request verification email",
    ["uid", "name", "email"],
  );

  if (userInfo.email !== email) {
    throw new TypeUZError(
      400,
      "Authenticated email does not match the email found in the database. This might happen if you recently changed your email. Please refresh and try again.",
    );
  }

  const { data: link, error } = await tryCatch(
    FirebaseAdmin()
      .auth()
      .generateEmailVerificationLink(email, { url: getFrontendUrl() }),
  );

  if (error) {
    if (isFirebaseError(error)) {
      if (error.errorInfo.code === "auth/user-not-found") {
        throw new TypeUZError(
          500,
          "Auth user not found when the user was found in the database. Contact support with this error message and your email",
          JSON.stringify({
            decodedTokenEmail: email,
            userInfoEmail: userInfo.email,
          }),
          userInfo.uid,
        );
      } else if (error.errorInfo.code === "auth/too-many-requests") {
        throw new TypeUZError(429, "Too many requests. Please try again later");
      } else if (
        error.errorInfo.code === "auth/internal-error" &&
        error.errorInfo.message.toLowerCase().includes("too_many_attempts")
      ) {
        throw new TypeUZError(
          429,
          "Too many Firebase requests. Please try again later",
        );
      } else {
        throw new TypeUZError(
          500,
          `Firebase failed to generate an email verification link: ${
            error.errorInfo.message
          }`,
          JSON.stringify(error),
        );
      }
    } else {
      const message = getErrorMessage(error);
      if (message === undefined) {
        throw new TypeUZError(
          500,
          "Failed to generate an email verification link. Unknown error occured",
        );
      } else {
        if (message.toLowerCase().includes("too_many_attempts")) {
          throw new TypeUZError(
            429,
            "Too many requests. Please try again later",
          );
        } else {
          throw new TypeUZError(
            500,
            `Failed to generate an email verification link: ${message}`,
            error.stack,
          );
        }
      }
    }
  }

  await emailQueue.sendVerificationEmail(email, userInfo.name, link);

  return new TypeUZResponse("Email sent", null);
}

export async function sendForgotPasswordEmail(
  req: TypeUZRequest<undefined, ForgotPasswordEmailRequest>,
): Promise<TypeUZResponse> {
  const { email, captcha } = req.body;
  await verifyCaptcha(captcha);
  await authSendForgotPasswordEmail(email);
  return new TypeUZResponse(
    "Password reset request received. If the email is valid, you will receive an email shortly.",
    null,
  );
}

export async function deleteUser(req: TypeUZRequest): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;

  const { data: userInfo, error } = await tryCatch(
    UserDAL.getPartialUser(uid, "delete user", [
      "banned",
      "name",
      "email",
      "discordId",
    ]),
  );

  if (error) {
    if (error instanceof TypeUZError && error.status === 404) {
      //userinfo was already deleted. We ignore this and still try to remove the  other data
    } else {
      throw error;
    }
  }

  if (userInfo?.banned === true) {
    await BlocklistDal.add(userInfo);
  }

  //cleanup database
  const tasks = [
    UserDAL.deleteUser(uid),
    deleteUserLogs(uid),
    deleteAllApeKeys(uid),
    deleteAllPresets(uid),
    deleteConfig(uid),
    deleteAllResults(uid),
    LeaderboardsDAL.purgeUser(uid),
    purgeUserFromDailyLeaderboards(
      uid,
      req.ctx.configuration.dailyLeaderboards,
    ),
    purgeUserFromXpLeaderboards(
      uid,
      req.ctx.configuration.leaderboards.weeklyXp,
    ),
    ConnectionsDal.deleteByUid(uid),
  ];

  if (userInfo?.discordId !== undefined) {
    tasks.push(GeorgeQueue.unlinkDiscord(userInfo.discordId, uid));
  }

  await Promise.all(tasks);

  if (req.ctx.decodedToken.customAuth !== true) {
    try {
      await AuthUtil.deleteUser(uid);
    } catch (e) {
      if (isFirebaseError(e) && e.errorInfo.code === "auth/user-not-found") {
        //user was already deleted, ok to ignore
      } else {
        throw e;
      }
    }
  }

  void addImportantLog(
    "user_deleted",
    `${userInfo?.email} ${userInfo?.name}`,
    uid,
  );

  return new TypeUZResponse("User deleted", null);
}

export async function resetUser(req: TypeUZRequest): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;

  const userInfo = await UserDAL.getPartialUser(uid, "reset user", [
    "banned",
    "discordId",
    "email",
    "name",
  ]);
  if (userInfo.banned) {
    throw new TypeUZError(403, "Banned users cannot reset their account");
  }

  const promises = [
    UserDAL.resetUser(uid),
    deleteAllApeKeys(uid),
    deleteAllPresets(uid),
    deleteAllResults(uid),
    deleteConfig(uid),
    LeaderboardsDAL.purgeUser(uid),
    purgeUserFromDailyLeaderboards(
      uid,
      req.ctx.configuration.dailyLeaderboards,
    ),
    purgeUserFromXpLeaderboards(
      uid,
      req.ctx.configuration.leaderboards.weeklyXp,
    ),
  ];

  if (userInfo.discordId !== undefined && userInfo.discordId !== "") {
    promises.push(GeorgeQueue.unlinkDiscord(userInfo.discordId, uid));
  }
  await Promise.all(promises);
  void addImportantLog("user_reset", `${userInfo.email} ${userInfo.name}`, uid);

  return new TypeUZResponse("User reset", null);
}

export async function updateName(
  req: TypeUZRequest<undefined, UpdateUserNameRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { name } = req.body;

  const blocklisted = await BlocklistDal.contains({ name });
  if (blocklisted) {
    throw new TypeUZError(409, "Username blocked");
  }

  const user = await UserDAL.getPartialUser(uid, "update name", [
    "name",
    "banned",
    "needsToChangeName",
    "lastNameChange",
  ]);

  if (user.banned) {
    throw new TypeUZError(403, "Banned users cannot change their name");
  }

  if (
    !user?.needsToChangeName &&
    Date.now() - (user.lastNameChange ?? 0) < MILLISECONDS_IN_DAY * 30
  ) {
    throw new TypeUZError(409, "You can change your name once every 30 days");
  }

  await UserDAL.updateName(uid, name, user.name);

  await ConnectionsDal.updateName(uid, name);
  void addImportantLog(
    "user_name_updated",
    `changed name from ${user.name} to ${name}`,
    uid,
  );

  return new TypeUZResponse("User's name updated", null);
}

export async function clearPb(req: TypeUZRequest): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;

  await UserDAL.clearPb(uid);
  await LeaderboardsDAL.purgeUser(uid);
  await purgeUserFromDailyLeaderboards(
    uid,
    req.ctx.configuration.dailyLeaderboards,
  );
  void addImportantLog("user_cleared_pbs", "", uid);

  return new TypeUZResponse("User's PB cleared", null);
}

export async function optOutOfLeaderboards(
  req: TypeUZRequest,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;

  await UserDAL.optOutOfLeaderboards(uid);
  await LeaderboardsDAL.purgeUser(uid);
  await purgeUserFromDailyLeaderboards(
    uid,
    req.ctx.configuration.dailyLeaderboards,
  );
  await purgeUserFromXpLeaderboards(
    uid,
    req.ctx.configuration.leaderboards.weeklyXp,
  );
  void addImportantLog("user_opted_out_of_leaderboards", "", uid);

  return new TypeUZResponse("User opted out of leaderboards", null);
}

export async function checkName(
  req: TypeUZRequest<undefined, undefined, CheckNamePathParameters>,
): Promise<CheckNameResponse> {
  const { name } = req.params;
  const uid = req.ctx.decodedToken?.uid;

  const available = await UserDAL.isNameAvailable(name, uid);

  return new TypeUZResponse("Check username", {
    available,
  });
}

export async function updateEmail(
  req: TypeUZRequest<undefined, UpdateEmailRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  let { newEmail, previousEmail } = req.body;

  newEmail = newEmail.toLowerCase();
  previousEmail = previousEmail.toLowerCase();

  if (req.ctx.decodedToken.customAuth === true) {
    const existing = await UserDAL.findByEmail(newEmail);
    if (existing !== undefined && existing.uid !== uid) {
      throw new TypeUZError(
        409,
        "The email address is already in use by another account",
      );
    }
    await UserDAL.updateEmail(uid, newEmail);
    if (!isDevEnvironment()) {
      await UserDAL.incrementTokenVersion(uid);
    }
    void addImportantLog(
      "user_email_updated",
      `changed email from ${previousEmail} to ${newEmail}`,
      uid,
    );
    return new TypeUZResponse("Email updated", null);
  }

  try {
    await AuthUtil.updateUserEmail(uid, newEmail);
    await UserDAL.updateEmail(uid, newEmail);
  } catch (e) {
    if (isFirebaseError(e)) {
      if (e.code === "auth/email-already-exists") {
        throw new TypeUZError(
          409,
          "The email address is already in use by another account",
        );
      } else if (e.code === "auth/invalid-email") {
        throw new TypeUZError(400, "Invalid email address");
      } else if (e.code === "auth/too-many-requests") {
        throw new TypeUZError(429, "Too many requests. Please try again later");
      } else if (e.code === "auth/user-not-found") {
        throw new TypeUZError(
          404,
          "User not found in the auth system",
          "update email",
          uid,
        );
      } else if (e.code === "auth/invalid-user-token") {
        throw new TypeUZError(401, "Invalid user token", "update email", uid);
      }
    } else {
      throw e;
    }
  }

  void addImportantLog(
    "user_email_updated",
    `changed email from ${previousEmail} to ${newEmail}`,
    uid,
  );

  return new TypeUZResponse("Email updated", null);
}

export async function updatePassword(
  req: TypeUZRequest<undefined, UpdatePasswordRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { newPassword } = req.body;

  if (req.ctx.decodedToken.customAuth === true) {
    const existing = await getPasswordDocument(uid);
    if (existing === null) {
      throw new TypeUZError(404, "Password authentication not found");
    }
    await savePasswordDocument({
      ...existing,
      passwordHash: await bcrypt.hash(newPassword, 10),
    });
    if (!isDevEnvironment()) {
      await UserDAL.incrementTokenVersion(uid);
    }
    return new TypeUZResponse("Password updated", null);
  }

  await AuthUtil.updateUserPassword(uid, newPassword);

  return new TypeUZResponse("Password updated", null);
}

type RelevantUserInfo = Omit<
  UserDAL.DBUser,
  | "bananas"
  | "lbPersonalBests"
  | "inbox"
  | "nameHistory"
  | "lastNameChange"
  | "_id"
  | "lastResultHashes"
  | "note"
  | "ips"
  | "testActivity"
  | "suspicious"
>;

function getRelevantUserInfo(user: UserDAL.DBUser): RelevantUserInfo {
  return omit(user, [
    "bananas",
    "lbPersonalBests",
    "inbox",
    "nameHistory",
    "lastNameChange",
    "lastResultHashes",
    "note",
    "ips",
    "testActivity",
    "suspicious",
  ]);
}

export async function getUser(req: TypeUZRequest): Promise<GetUserResponse> {
  const { uid, email } = req.ctx.decodedToken;

  let { data: userInfo, error } = await tryCatch(
    UserDAL.getUser(uid, "get user"),
  );

  if (error && error instanceof TypeUZError && error.status === 404) {
    if (email !== undefined && email !== "") {
      const username = email.split("@")[0] ?? `user_${uid.slice(0, 8)}`;
      await UserDAL.addUser(username, email, uid).catch(() => undefined);
      const refetched = await tryCatch(UserDAL.getUser(uid, "get user"));
      if (refetched.data) {
        userInfo = refetched.data;
        error = null;
      }
    }
  }

  if (error || !userInfo) {
    if (error instanceof TypeUZError && error.status === 404) {
      if (req.ctx.decodedToken.customAuth === true) {
        throw new TypeUZError(
          404,
          "User not found in the database. Please sign up again.",
          "get user",
          uid,
        );
      }
      try {
        await AuthUtil.deleteUser(uid);
        throw new TypeUZError(
          404,
          "User not found in the database, but found in the auth system. We have deleted the ghost user from the auth system. Please sign up again.",
          "get user",
          uid,
        );
      } catch (e) {
        // oxlint-disable-next-line no-unsafe-member-access
        if (
          (e as Record<string, unknown>)?.["code"] === "auth/user-not-found"
        ) {
          throw new TypeUZError(
            404,
            "User not found in the database or the auth system. Please sign up again.",
            "get user",
            uid,
          );
        } else {
          throw e;
        }
      }
    } else {
      throw error ?? new TypeUZError(404, "User not found", "get user", uid);
    }
  }

  userInfo.personalBests ??= {
    time: {},
    words: {},
    quote: {},
    zen: {},
    custom: {},
    ai: {},
  };

  const agentLog = buildAgentLog(req);
  void addLog("user_data_requested", agentLog, uid);
  void UserDAL.logIpAddress(uid, agentLog.ip, userInfo);

  let inboxUnreadSize = 0;
  if (req.ctx.configuration.users.inbox.enabled) {
    inboxUnreadSize = userInfo.inbox?.filter((mail) => !mail.read).length ?? 0;
  }

  if (!userInfo.name) {
    userInfo.needsToChangeName = true;
    await UserDAL.flagForNameChange(uid);
  }

  const isPremium = await UserDAL.checkIfUserIsPremium(uid, userInfo);

  const allTimeLbs = await getAllTimeLbs(uid);
  const testActivity = generateCurrentTestActivity(userInfo.testActivity);
  const relevantUserInfo = getRelevantUserInfo(userInfo);

  const resultFilterPresets: ResultFilters[] = (
    relevantUserInfo.resultFilterPresets ?? []
  ).map((it) => replaceObjectId(it));
  delete relevantUserInfo.resultFilterPresets;

  const tags = (relevantUserInfo.tags ?? []).map((it) => replaceObjectId(it));
  delete relevantUserInfo.tags;

  const customThemes = (relevantUserInfo.customThemes ?? []).map((it) =>
    replaceObjectId(it),
  );
  delete relevantUserInfo.customThemes;

  const userData: User = {
    ...relevantUserInfo,
    resultFilterPresets,
    tags,
    customThemes: customThemes?.map((t) => ({
      _id: t._id,
      name: t.name,
      colors: t.colors as [
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
        string,
      ],
    })),
    isPremium,
    allTimeLbs,
    testActivity,
  };

  return new TypeUZResponse("User data retrieved", {
    ...userData,
    inboxUnreadSize: inboxUnreadSize,
  });
}

export async function getOauthLink(
  req: TypeUZRequest,
): Promise<GetDiscordOauthLinkResponse> {
  const { uid } = req.ctx.decodedToken;

  //build the url
  const url = await DiscordUtils.getOauthLink(uid);

  //return
  return new TypeUZResponse("Discord oauth link generated", {
    url: url,
  });
}

export async function linkDiscord(
  req: TypeUZRequest<undefined, LinkDiscordRequest>,
): Promise<LinkDiscordResponse> {
  const { uid } = req.ctx.decodedToken;
  const { tokenType, accessToken, state } = req.body;

  if (!(await DiscordUtils.iStateValidForUser(state, uid))) {
    throw new TypeUZError(403, "Invalid user token");
  }

  const userInfo = await UserDAL.getPartialUser(uid, "link discord", [
    "banned",
    "discordId",
    "lbOptOut",
  ]);
  if (userInfo.banned) {
    throw new TypeUZError(403, "Banned accounts cannot link with Discord");
  }

  const { id: discordId, avatar: discordAvatar } =
    await DiscordUtils.getDiscordUser(tokenType, accessToken);

  if (userInfo.discordId !== undefined && userInfo.discordId !== "") {
    await UserDAL.linkDiscord(uid, userInfo.discordId, discordAvatar);
    return new TypeUZResponse("Discord avatar updated", {
      discordId,
      discordAvatar,
    });
  }

  if (!discordId) {
    throw new TypeUZError(
      500,
      "Could not get Discord account info",
      "discord id is undefined",
    );
  }

  const discordIdAvailable = await UserDAL.isDiscordIdAvailable(discordId);
  if (!discordIdAvailable) {
    throw new TypeUZError(
      409,
      "This Discord account is linked to a different account",
    );
  }

  if (await BlocklistDal.contains({ discordId })) {
    throw new TypeUZError(409, "The Discord account is blocked");
  }

  await UserDAL.linkDiscord(uid, discordId, discordAvatar);

  await GeorgeQueue.linkDiscord(discordId, uid, userInfo.lbOptOut ?? false);
  void addImportantLog("user_discord_link", `linked to ${discordId}`, uid);

  return new TypeUZResponse("Discord account linked", {
    discordId,
    discordAvatar,
  });
}

export async function unlinkDiscord(
  req: TypeUZRequest,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;

  const userInfo = await UserDAL.getPartialUser(uid, "unlink discord", [
    "banned",
    "discordId",
  ]);

  if (userInfo.banned) {
    throw new TypeUZError(403, "Banned accounts cannot unlink Discord");
  }

  const discordId = userInfo.discordId;
  if (discordId === undefined || discordId === "") {
    throw new TypeUZError(404, "User does not have a linked Discord account");
  }

  await GeorgeQueue.unlinkDiscord(discordId, uid);
  await UserDAL.unlinkDiscord(uid);
  void addImportantLog("user_discord_unlinked", discordId, uid);

  return new TypeUZResponse("Discord account unlinked", null);
}

export async function addResultFilterPreset(
  req: TypeUZRequest<undefined, AddResultFilterPresetRequest>,
): Promise<AddResultFilterPresetResponse> {
  const { uid } = req.ctx.decodedToken;
  const filter = req.body;
  const { maxPresetsPerUser } = req.ctx.configuration.results.filterPresets;

  const createdId = await UserDAL.addResultFilterPreset(
    uid,
    filter,
    maxPresetsPerUser,
  );
  return new TypeUZResponse("Result filter preset created", createdId);
}

export async function removeResultFilterPreset(
  req: TypeUZRequest<undefined, undefined, RemoveResultFilterPresetPathParams>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { presetId } = req.params;

  await UserDAL.removeResultFilterPreset(uid, presetId);
  return new TypeUZResponse("Result filter preset deleted", null);
}

export async function addTag(
  req: TypeUZRequest<undefined, AddTagRequest>,
): Promise<AddTagResponse> {
  const { uid } = req.ctx.decodedToken;
  const { tagName } = req.body;

  const tag = await UserDAL.addTag(uid, tagName);
  return new TypeUZResponse("Tag updated", replaceObjectId(tag));
}

export async function clearTagPb(
  req: TypeUZRequest<undefined, undefined, TagIdPathParams>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { tagId } = req.params;

  await UserDAL.removeTagPb(uid, tagId);
  return new TypeUZResponse("Tag PB cleared", null);
}

export async function editTag(
  req: TypeUZRequest<undefined, EditTagRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { tagId, newName } = req.body;

  await UserDAL.editTag(uid, tagId, newName);
  return new TypeUZResponse("Tag updated", null);
}

export async function removeTag(
  req: TypeUZRequest<undefined, undefined, TagIdPathParams>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { tagId } = req.params;

  await UserDAL.removeTag(uid, tagId);
  return new TypeUZResponse("Tag deleted", null);
}

export async function getTags(req: TypeUZRequest): Promise<GetTagsResponse> {
  const { uid } = req.ctx.decodedToken;

  const tags = await UserDAL.getTags(uid);
  return new TypeUZResponse("Tags retrieved", replaceObjectIds(tags));
}

export async function updateLbMemory(
  req: TypeUZRequest<undefined, UpdateLeaderboardMemoryRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { mode, language, rank } = req.body;
  const mode2 = req.body.mode2;

  await UserDAL.updateLbMemory(uid, mode, mode2, language, rank);
  return new TypeUZResponse("Leaderboard memory updated", null);
}

export async function getCustomThemes(
  req: TypeUZRequest,
): Promise<GetCustomThemesResponse> {
  const { uid } = req.ctx.decodedToken;
  const customThemes = await UserDAL.getThemes(uid);
  const mapped = customThemes.map((t) => ({
    _id: t._id,
    name: t.name,
    colors: t.colors as [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ],
  }));
  return new TypeUZResponse("Custom themes retrieved", mapped);
}

export async function addCustomTheme(
  req: TypeUZRequest<undefined, AddCustomThemeRequest>,
): Promise<AddCustomThemeResponse> {
  const { uid } = req.ctx.decodedToken;
  const { name, colors } = req.body;

  const addedTheme = await UserDAL.addTheme(uid, { name, colors });
  return new TypeUZResponse("Custom theme added", replaceObjectId(addedTheme));
}

export async function removeCustomTheme(
  req: TypeUZRequest<undefined, DeleteCustomThemeRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { themeId } = req.body;
  await UserDAL.removeTheme(uid, themeId);
  return new TypeUZResponse("Custom theme removed", null);
}

export async function editCustomTheme(
  req: TypeUZRequest<undefined, EditCustomThemeRequst>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { themeId, theme } = req.body;

  await UserDAL.editTheme(uid, themeId, theme);
  return new TypeUZResponse("Custom theme updated", null);
}

export async function getPersonalBests(
  req: TypeUZRequest<GetPersonalBestsQuery>,
): Promise<GetPersonalBestsResponse> {
  const { uid } = req.ctx.decodedToken;
  const { mode, mode2 } = req.query;

  const data = (await UserDAL.getPersonalBests(uid, mode, mode2)) ?? null;
  return new TypeUZResponse("Personal bests retrieved", data as never);
}

export async function getStats(req: TypeUZRequest): Promise<GetStatsResponse> {
  const { uid } = req.ctx.decodedToken;

  const data = (await UserDAL.getStats(uid)) ?? null;
  return new TypeUZResponse("Personal stats retrieved", data);
}

export async function getFavoriteQuotes(
  req: TypeUZRequest,
): Promise<GetFavoriteQuotesResponse> {
  const { uid } = req.ctx.decodedToken;

  const quotes = await UserDAL.getFavoriteQuotes(uid);

  return new TypeUZResponse("Favorite quotes retrieved", quotes);
}

export async function addFavoriteQuote(
  req: TypeUZRequest<undefined, AddFavoriteQuoteRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;

  const { language, quoteId } = req.body;

  await UserDAL.addFavoriteQuote(
    uid,
    language,
    quoteId,
    req.ctx.configuration.quotes.maxFavorites,
  );

  return new TypeUZResponse("Quote added to favorites", null);
}

export async function removeFavoriteQuote(
  req: TypeUZRequest<undefined, RemoveFavoriteQuoteRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;

  const { quoteId, language } = req.body;
  await UserDAL.removeFavoriteQuote(uid, language, quoteId);

  return new TypeUZResponse("Quote removed from favorites", null);
}

export async function getProfile(
  req: TypeUZRequest<GetProfileQuery, undefined, GetProfilePathParams>,
): Promise<GetProfileResponse> {
  const { uidOrName } = req.params;

  let user: UserDAL.DBUser | null = null;
  try {
    user = req.query.isUid
      ? await UserDAL.getUser(uidOrName, "get user profile")
      : await UserDAL.getUserByName(uidOrName, "get user profile");
  } catch (e) {
    if (!(e instanceof TypeUZError) || e.status !== 404) {
      throw e;
    }
  }

  if (user === null) {
    const archivedRows = await db.queryAll<{
      uid: string;
      mode: string;
      mode2: string;
      language: string;
      wpm: number;
      acc: number;
      raw: number;
      consistency: number | null;
      timestamp: number;
      name: string;
      first_name: string | null;
      last_name: string | null;
      avatar: string | null;
      discord_id: string | null;
      discord_avatar: string | null;
    }>(
      req.query.isUid
        ? `SELECT uid, mode, mode2, language, wpm, acc, raw, consistency, timestamp, name, first_name, last_name, avatar, discord_id, discord_avatar FROM leaderboard_entries WHERE uid = $1 ORDER BY timestamp DESC`
        : `SELECT uid, mode, mode2, language, wpm, acc, raw, consistency, timestamp, name, first_name, last_name, avatar, discord_id, discord_avatar FROM leaderboard_entries WHERE LOWER(name) = LOWER($1) ORDER BY timestamp DESC`,
      [uidOrName],
    );

    if (archivedRows.length === 0) {
      throw new TypeUZError(404, "User not found", "get user profile", uidOrName);
    }

    const head = archivedRows[0]!;
    const timePbs: Record<string, PersonalBest[]> = {};
    const wordsPbs: Record<string, PersonalBest[]> = {};
    let earliestTs = Number(head.timestamp);

    for (const row of archivedRows) {
      const ts = Number(row.timestamp);
      if (ts < earliestTs) earliestTs = ts;
      const pbEntry: PersonalBest = {
        acc: Number(row.acc),
        consistency: Number(row.consistency ?? 0),
        difficulty: "normal",
        lazyMode: false,
        language: (row.language || "english") as PersonalBest["language"],
        punctuation: false,
        raw: Number(row.raw),
        wpm: Number(row.wpm),
        timestamp: ts,
      };
      if (row.mode === "time") {
        timePbs[row.mode2] ??= [];
        timePbs[row.mode2]!.push(pbEntry);
      } else if (row.mode === "words") {
        wordsPbs[row.mode2] ??= [];
        wordsPbs[row.mode2]!.push(pbEntry);
      }
    }

    const archivedProfile = {
      name: head.name,
      banned: false,
      addedAt: earliestTs,
      typingStats: {
        completedTests: archivedRows.length,
        startedTests: archivedRows.length,
        timeTyping: 0,
      },
      personalBests: {
        time: timePbs,
        words: wordsPbs,
      },
      discordId: head.discord_id ?? undefined,
      discordAvatar: head.discord_avatar ?? undefined,
      xp: 0,
      streak: 0,
      maxStreak: 0,
      lbOptOut: false,
      isPremium: false,
      avatar: head.avatar ?? undefined,
      uid: head.uid,
      lastResult: {
        wpm: Number(head.wpm),
        rawWpm: Number(head.raw),
        acc: Number(head.acc),
        mode: head.mode,
        mode2: head.mode2,
        timestamp: Number(head.timestamp),
        language: head.language || "english",
        consistency: Number(head.consistency ?? 0),
      },
    } as unknown as UserProfile;

    return new TypeUZResponse("Profile retrieved", archivedProfile);
  }

  const {
    name,
    banned,
    inventory,
    profileDetails,
    personalBests,
    completedTests,
    startedTests,
    timeTyping,
    addedAt,
    discordId,
    discordAvatar,
    xp,
    streak,
    lbOptOut,
    gender,
    age,
    avatar,
  } = user;

  const extractValid = (
    src: Record<string, PersonalBest[]>,
    validKeys: string[],
  ): Record<string, PersonalBest[]> => {
    return validKeys.reduce((obj, key) => {
      if (src?.[key] !== undefined) {
        obj[key] = src[key];
      }
      return obj;
    }, {});
  };

  const validTimePbs = extractValid(personalBests?.time ?? {}, [
    "10",
    "15",
    "30",
    "60",
    "120",
  ]);
  const validWordsPbs = extractValid(personalBests?.words ?? {}, [
    "10",
    "25",
    "50",
    "100",
  ]);

  const typingStats = {
    completedTests,
    startedTests,
    timeTyping,
  };

  const relevantPersonalBests = {
    time: validTimePbs,
    words: validWordsPbs,
  };

  const baseProfile = {
    name,
    banned,
    addedAt,
    typingStats,
    personalBests: relevantPersonalBests,
    discordId,
    discordAvatar,
    xp,
    streak: streak?.length ?? 0,
    maxStreak: streak?.maxLength ?? 0,
    lbOptOut,
    isPremium: await UserDAL.checkIfUserIsPremium(user.uid, user),
    gender,
    age,
    avatar,
  };

  if (banned) {
    return new TypeUZResponse("Profile retrived: banned user", baseProfile);
  }

  const allTimeLbs = await getAllTimeLbs(user.uid);

  let lastResult: Record<string, unknown> | null = null;
  try {
    const lr = await getLastResult(user.uid);
    if (lr !== null) {
      lastResult = {
        _id: lr._id,
        wpm: lr.wpm,
        rawWpm: lr.rawWpm,
        acc: lr.acc,
        mode: lr.mode,
        mode2: lr.mode2,
        timestamp: lr.timestamp,
        language: lr.language,
        consistency: lr.consistency,
        testDuration: lr.testDuration,
        charStats: lr.charStats,
        afkDuration: lr.afkDuration,
        bailedOut: lr.bailedOut,
      };
    }
  } catch {
    // no last result
  }

  const profileData = {
    ...baseProfile,
    email: user.email,
    lastLoginAt: user.lastLoginAt,
    inventory,
    details: profileDetails,
    allTimeLbs,
    uid: user.uid,
    lastResult,
  } as UserProfile;

  if (user.profileDetails?.showActivityOnPublicProfile) {
    profileData.testActivity = generateCurrentTestActivity(user.testActivity);
  } else {
    delete profileData.testActivity;
  }
  return new TypeUZResponse("Profile retrieved", profileData);
}

export async function updateProfile(
  req: TypeUZRequest<undefined, UpdateUserProfileRequest>,
): Promise<UpdateUserProfileResponse> {
  const { uid } = req.ctx.decodedToken;
  const {
    bio,
    keyboard,
    socialProfiles,
    selectedBadgeId,
    showActivityOnPublicProfile,
  } = req.body;

  const user = await UserDAL.getPartialUser(uid, "update user profile", [
    "banned",
    "inventory",
  ]);

  if (user.banned) {
    throw new TypeUZError(403, "Banned users cannot update their profile");
  }

  user.inventory?.badges.forEach((badge) => {
    if (badge.id === selectedBadgeId) {
      badge.selected = true;
    } else {
      delete badge.selected;
    }
  });

  const profileDetailsUpdates: Partial<UserProfileDetails> = {
    bio: sanitizeString(bio),
    keyboard: sanitizeString(keyboard),
    socialProfiles: Object.fromEntries(
      Object.entries(socialProfiles ?? {}).map(([key, value]) => [
        key,
        sanitizeString(value),
      ]),
    ),
    showActivityOnPublicProfile,
  };

  await UserDAL.updateProfile(uid, profileDetailsUpdates, user.inventory);

  return new TypeUZResponse("Profile updated", profileDetailsUpdates);
}

export async function updateProfileDetails(
  req: TypeUZRequest<undefined, UpdateProfileDetailsRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const body = req.body as Record<string, unknown>;

  const updates: Record<string, unknown> = {};
  if (body["firstName"] !== undefined) updates["firstName"] = body["firstName"];
  if (body["lastName"] !== undefined) updates["lastName"] = body["lastName"];
  if (body["gender"] !== undefined) updates["gender"] = body["gender"];
  if (body["age"] !== undefined) updates["age"] = body["age"];
  if (body["avatar"] !== undefined) updates["avatar"] = body["avatar"];

  if (Object.keys(updates).length === 0) {
    return new TypeUZResponse("Hech qanday o'zgarish kiritilmadi", null);
  }

  await UserDAL.updateProfileDetails(uid, updates);

  return new TypeUZResponse("Profil yangilandi", null);
}

export async function getInbox(
  req: TypeUZRequest,
): Promise<GetUserInboxResponse> {
  const { uid } = req.ctx.decodedToken;

  const inbox = await UserDAL.getInbox(uid);

  return new TypeUZResponse("Inbox retrieved", {
    inbox,
    maxMail: req.ctx.configuration.users.inbox.maxMail,
  });
}

export async function updateInbox(
  req: TypeUZRequest<undefined, UpdateUserInboxRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { mailIdsToMarkRead, mailIdsToDelete } = req.body;

  await UserDAL.updateInbox(
    uid,
    mailIdsToMarkRead ?? [],
    mailIdsToDelete ?? [],
  );

  return new TypeUZResponse("Inbox updated", null);
}

export async function reportUser(
  req: TypeUZRequest<undefined, ReportUserRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const {
    reporting: { maxReports, contentReportLimit },
  } = req.ctx.configuration.quotes;

  const { uid: uidToReport, reason, comment, captcha } = req.body;

  await verifyCaptcha(captcha);

  const newReport: ReportDAL.DBReport = {
    id: uuidv4(),
    type: "user",
    timestamp: new Date().getTime(),
    uid,
    content_id: `${uidToReport}`,
    reason,
    comment: comment ?? "",
  };

  await ReportDAL.createReport(newReport, maxReports, contentReportLimit);

  // Send Telegram notification
  try {
    const token = getTelegramBotToken();
    const chatIds = getTelegramChatIds();

    if (token !== "" && chatIds.length > 0) {
      let reporterStr = uid;
      try {
        const reporter = await UserDAL.getUser(uid, "report user");
        reporterStr = `${reporter.name} (${reporter.email ?? "Noma'lum"})`;
      } catch {
        // fallback to uid
      }

      let reportedStr = uidToReport;
      try {
        const reported = await UserDAL.getUser(uidToReport, "report user");
        reportedStr = `${reported.name} (${reported.email ?? "Noma'lum"})`;
      } catch {
        // fallback to uid
      }

      const msg =
        `🚩 *Yangi Shikoyat (Foydalanuvchi)*\n\n` +
        `*Kimdan:* ${escapeTelegramMarkdown(reporterStr)}\n` +
        `*UID:* \`${uid}\`\n` +
        `*Kim ustidan:* ${escapeTelegramMarkdown(reportedStr)}\n` +
        `*Sabab:* ${escapeTelegramMarkdown(reason)}\n` +
        `*Izoh:* ${comment !== undefined && comment !== "" ? escapeTelegramMarkdown(comment) : "Yo'q"}`;

      for (const chatId of chatIds) {
        fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: msg,
            parse_mode: "Markdown",
          }),
        }).catch((err: unknown) =>
          Logger.error(`Telegram API error for chat ${chatId}: ${String(err)}`),
        );
      }
    }
  } catch (e: unknown) {
    Logger.error(`Failed to send Telegram notification: ${String(e)}`);
  }

  return new TypeUZResponse("User reported", null);
}

export async function setStreakHourOffset(
  req: TypeUZRequest<undefined, SetStreakHourOffsetRequest>,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  const { hourOffset } = req.body;

  const user = await UserDAL.getPartialUser(uid, "update user profile", [
    "streak",
  ]);

  if (
    user.streak?.hourOffset !== undefined &&
    user.streak?.hourOffset !== null
  ) {
    throw new TypeUZError(403, "Streak hour offset already set");
  }

  await UserDAL.setStreakHourOffset(uid, hourOffset);

  void addImportantLog("user_streak_hour_offset_set", { hourOffset }, uid);

  return new TypeUZResponse("Streak hour offset set", null);
}

export async function revokeAllTokens(
  req: TypeUZRequest,
): Promise<TypeUZResponse> {
  const { uid } = req.ctx.decodedToken;
  if (req.ctx.decodedToken.customAuth === true) {
    if (!isDevEnvironment()) {
      await UserDAL.incrementTokenVersion(uid);
    }
  } else {
    await AuthUtil.revokeTokensByUid(uid);
  }
  void addImportantLog("user_tokens_revoked", "", uid);
  return new TypeUZResponse("All tokens revoked", null);
}

import * as db from "../../init/db";

async function getAllTimeLbs(uid: string): Promise<AllTimeLbs> {
  const modes2 = ["10", "15", "30", "60", "120"];
  const languages = ["uzbek", "english", "russian"];
  const timeLbs: Record<
    string,
    Record<string, { rank: number; count: number } | undefined>
  > = {};

  for (const mode2 of modes2) timeLbs[mode2] = {};

  try {
    const rows = await db.queryAll<{
      mode2: string;
      language: string;
      rank: number;
      total_count: number;
    }>(
      `SELECT l.mode2,
              l.language,
              l.rank,
              (SELECT COUNT(*)::int
               FROM leaderboard_entries l2
               WHERE l2.mode = 'time'
                 AND l2.numbers = false
                 AND l2.mode2 = l.mode2
                 AND l2.language = l.language) AS total_count
       FROM leaderboard_entries l
       WHERE l.uid = $1
         AND l.mode = 'time'
         AND l.numbers = false
         AND l.mode2 = ANY($2::text[])
         AND l.language = ANY($3::text[])`,
      [uid, modes2, languages],
    );

    for (const r of rows) {
      if (r.rank > 0 && timeLbs[r.mode2]) {
        timeLbs[r.mode2]![r.language] = {
          rank: Number(r.rank),
          count: Number(r.total_count ?? 1),
        };
      }
    }
  } catch (_e) {
    // ignore
  }

  return { time: timeLbs };
}

export function generateCurrentTestActivity(
  testActivity: CountByYearAndDay | undefined,
): TestActivity | undefined {
  const thisYear = Dates.startOfYear(new UTCDateMini());
  const lastYear = Dates.startOfYear(Dates.subYears(thisYear, 1));

  let thisYearData = testActivity?.[thisYear.getFullYear().toString()];
  let lastYearData = testActivity?.[lastYear.getFullYear().toString()];

  if (lastYearData === undefined && thisYearData === undefined) {
    return undefined;
  }

  lastYearData = lastYearData ?? [];
  thisYearData = thisYearData ?? [];

  //make sure lastYearData covers the full year
  if (lastYearData.length < Dates.getDaysInYear(lastYear)) {
    lastYearData.push(
      ...(new Array(Dates.getDaysInYear(lastYear) - lastYearData.length).fill(
        undefined,
      ) as (number | null)[]),
    );
  }
  //use enough days of the last year to have 372 days in total to always fill the first week of the graph
  lastYearData = lastYearData.slice(-372 + thisYearData.length);

  const lastDay = Dates.startOfDay(
    Dates.addDays(thisYear, thisYearData.length - 1),
  );

  return {
    testsByDays: [...lastYearData, ...thisYearData],
    lastDay: lastDay.valueOf(),
  };
}

export async function getTestActivity(
  req: TypeUZRequest,
): Promise<GetTestActivityResponse> {
  const { uid } = req.ctx.decodedToken;
  const premiumFeaturesEnabled = req.ctx.configuration.users.premium.enabled;
  const user = await UserDAL.getPartialUser(uid, "testActivity", [
    "testActivity",
    "premium",
  ]);
  const userHasPremium = await UserDAL.checkIfUserIsPremium(uid, user);

  if (!premiumFeaturesEnabled) {
    throw new TypeUZError(503, "Premium features are disabled");
  }

  if (!userHasPremium) {
    throw new TypeUZError(503, "User does not have premium");
  }

  return new TypeUZResponse(
    "Test activity data retrieved",
    user.testActivity ?? null,
  );
}

async function firebaseDeleteUserIgnoreError(uid: string): Promise<void> {
  try {
    await AuthUtil.deleteUser(uid);
  } catch (e) {
    //ignore
  }
}

export async function getCurrentTestActivity(
  req: TypeUZRequest,
): Promise<GetCurrentTestActivityResponse> {
  const { uid } = req.ctx.decodedToken;

  const user = await UserDAL.getPartialUser(uid, "current test activity", [
    "testActivity",
  ]);
  const data = generateCurrentTestActivity(user.testActivity);
  return new TypeUZResponse(
    "Current test activity data retrieved",
    data ?? null,
  );
}

export async function getStreak(
  req: TypeUZRequest,
): Promise<GetStreakResponse> {
  const { uid } = req.ctx.decodedToken;

  const user = await UserDAL.getPartialUser(uid, "streak", ["streak"]);

  return new TypeUZResponse("Streak data retrieved", user.streak ?? null);
}

export async function getWeeklyAnalysis(
  req: TypeUZRequest,
): Promise<WeeklyAnalysisResponse> {
  const { uid } = req.ctx.decodedToken;

  const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const results = await getResults(uid, {
    onOrAfterTimestamp: sevenDaysAgo,
  });

  if (results.length === 0) {
    return new TypeUZResponse("Haftalik tahlil", {
      avgWpm: 0,
      avgAccuracy: 0,
      totalTests: 0,
      totalTimeSeconds: 0,
      bestWpm: 0,
      bestWpmDate: "",
      trend: "stable",
      bestDay: "",
      dailyBreakdown: [],
      recommendation:
        "Tahlil uchun yetarlicha ma'lumot yo'q. Ko'proq test topshiring!",
    });
  }

  const dayNamesUz = [
    "Yakshanba",
    "Dushanba",
    "Seshanba",
    "Chorshanba",
    "Payshanba",
    "Juma",
    "Shanba",
  ];

  const dailyMap = new Map<
    string,
    { wpm: number[]; accuracy: number[]; tests: number; time: number }
  >();

  let bestWpm = 0;
  let bestWpmTimestamp = 0;
  let totalTimeSeconds = 0;

  for (const r of results) {
    const d = new Date(r.timestamp);
    const dateKey = d.toISOString().slice(0, 10);

    let day = dailyMap.get(dateKey);
    if (day === undefined) {
      day = { wpm: [], accuracy: [], tests: 0, time: 0 };
      dailyMap.set(dateKey, day);
    }
    day.wpm.push(r.wpm);
    day.accuracy.push(r.acc);
    day.tests++;
    day.time += r.testDuration;

    totalTimeSeconds += r.testDuration;

    if (r.wpm > bestWpm) {
      bestWpm = r.wpm;
      bestWpmTimestamp = r.timestamp;
    }
  }

  const sortedDates = Array.from(dailyMap.keys()).sort();
  const dailyBreakdown: WeeklyAnalysisDailyBreakdown[] = sortedDates.map(
    (date) => {
      const day = dailyMap.get(date);
      if (day === undefined) {
        return { date, wpm: 0, accuracy: 0, tests: 0 };
      }
      const avgW = day.wpm.reduce((a, b) => a + b, 0) / day.wpm.length;
      const avgA =
        day.accuracy.reduce((a, b) => a + b, 0) / day.accuracy.length;
      return {
        date,
        wpm: Math.round(avgW * 10) / 10,
        accuracy: Math.round(avgA * 10) / 10,
        tests: day.tests,
      };
    },
  );

  const totalWpm = results.reduce((a, r) => a + r.wpm, 0);
  const totalAcc = results.reduce((a, r) => a + r.acc, 0);
  const avgWpm = Math.round((totalWpm / results.length) * 10) / 10;
  const avgAccuracy = Math.round((totalAcc / results.length) * 10) / 10;

  let trend: "improving" | "declining" | "stable" = "stable";
  if (sortedDates.length >= 2) {
    const firstHalf = sortedDates.slice(0, Math.floor(sortedDates.length / 2));
    const secondHalf = sortedDates.slice(Math.floor(sortedDates.length / 2));
    const calcDayAvg = (d: string): number => {
      const day = dailyMap.get(d);
      if (day === undefined) return 0;
      return day.wpm.reduce((x, y) => x + y, 0) / day.wpm.length;
    };
    const firstAvg =
      firstHalf.reduce((a, d) => a + calcDayAvg(d), 0) / firstHalf.length;
    const secondAvg =
      secondHalf.reduce((a, d) => a + calcDayAvg(d), 0) / secondHalf.length;
    if (secondAvg - firstAvg > 2) trend = "improving";
    else if (firstAvg - secondAvg > 2) trend = "declining";
  }

  let bestDay = "";
  let bestDayAvg = 0;
  for (const [date, day] of dailyMap) {
    const avg = day.wpm.reduce((a, b) => a + b, 0) / day.wpm.length;
    if (avg > bestDayAvg) {
      bestDayAvg = avg;
      const dayIndex = new Date(date).getDay();
      bestDay = dayNamesUz[dayIndex] ?? "";
    }
  }

  let recommendation = "";
  const user = await UserDAL.getUser(uid, "getWeeklyAnalysis");
  let aiUses = user?.aiUses ?? { date: "", count: 0 };
  const today = new Date().toISOString().slice(0, 10);
  if (aiUses.date !== today) {
    aiUses = { date: today, count: 0 };
  }

  const aiConfig = req.ctx.configuration.users.ai;
  const geminiApiKey =
    (aiConfig?.apiKey !== undefined && aiConfig.apiKey !== ""
      ? aiConfig.apiKey
      : process.env["GEMINI_API_KEY"]) ?? "";
  if (
    aiConfig?.enabled &&
    geminiApiKey !== "" &&
    aiUses.count < aiConfig.maxDailyUses
  ) {
    try {
      const prompt = `Men "TypeX.uz" platformasi foydalanuvchisiman. Mening haftalik yozish o'rtacha tezligim ${avgWpm} WPM, aniqligim ${avgAccuracy}%. Men 7 kun ichida jami ${results.length} ta test topshirdim va ${Math.round(totalTimeSeconds)} soniya sarfladim. Trendim: ${trend}. Eng zo'r tezligim: ${bestWpm} WPM bo'ldi (${bestDay} kuni). Shu natijalarim asosida o'zbek tilida qisqa (2-3 abzas), chiroyli formatda va motivatsion AI tahlil xulosasini yozib ber. QAT'IY QOIDA: Matnda faqat men bergan haqiqiy raqamlarni (o'rtacha WPM, aniqlik) ishlating, o'zingizdan raqam to'qimang! Agar o'rtacha wpm ni eslatib o'tsangiz, aniq shu ${avgWpm} ni yozing. Natijalarni maqta va xatolarni kamaytirishga maslahat ber.`;

      const aiText = await generateGeminiText(geminiApiKey, prompt);
      if (aiText !== null) {
        recommendation = aiText;
        aiUses.count++;
        await UserDAL.updateAiUses(uid, aiUses);
      } else {
        recommendation = buildFallbackWeeklyRecommendation(
          results.length,
          totalTimeSeconds,
          bestDay,
          bestWpm,
          avgAccuracy,
          avgWpm,
          trend,
        );
      }
    } catch {
      recommendation = buildFallbackWeeklyRecommendation(
        results.length,
        totalTimeSeconds,
        bestDay,
        bestWpm,
        avgAccuracy,
        avgWpm,
        trend,
      );
    }
  } else if (aiConfig?.enabled && aiUses.count >= aiConfig.maxDailyUses) {
    recommendation = `Siz bugungi AI tahlil limitiga (${aiConfig.maxDailyUses} marta) yetib keldingiz. Yaxshi natijalar! Erta yana ko'rishguncha.`;
  } else {
    recommendation = buildFallbackWeeklyRecommendation(
      results.length,
      totalTimeSeconds,
      bestDay,
      bestWpm,
      avgAccuracy,
      avgWpm,
      trend,
    );
  }

  return new TypeUZResponse("Haftalik tahlil", {
    avgWpm,
    avgAccuracy,
    totalTests: results.length,
    totalTimeSeconds,
    bestWpm,
    bestWpmDate:
      bestWpmTimestamp > 0 ? new Date(bestWpmTimestamp).toISOString() : "",
    trend,
    bestDay,
    dailyBreakdown,
    recommendation,
  });
}

export async function getFriends(
  req: TypeUZRequest,
): Promise<GetFriendsResponse> {
  const { uid } = req.ctx.decodedToken;
  const premiumEnabled = req.ctx.configuration.users.premium.enabled;
  const data = await UserDAL.getFriends(uid);

  if (!premiumEnabled) {
    for (const friend of data) {
      delete friend.isPremium;
    }
  }

  return new TypeUZResponse("Friends retrieved", data);
}
async function generateGeminiText(
  apiKey: string,
  prompt: string,
): Promise<string | null> {
  const models = ["gemini-2.5-flash", "gemini-2.0-flash"];
  for (const model of models) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
          }),
        },
      );
      if (!response.ok) {
        Logger.warning(`Gemini ${model} returned ${response.status}`);
        continue;
      }
      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
      if (text !== undefined && text !== "") {
        return text;
      }
    } catch (err) {
      Logger.warning(`Gemini ${model} error: ${String(err)}`);
    }
  }
  return null;
}

function buildFallbackWeeklyRecommendation(
  totalTests: number,
  totalTimeSeconds: number,
  bestDay: string,
  bestWpm: number,
  avgAccuracy: number,
  avgWpm: number,
  trend: "improving" | "declining" | "stable",
): string {
  let summary = `Ushbu hafta siz jami **${totalTests} ta** test topshirib, **${Math.max(1, Math.round(totalTimeSeconds / 60))} daqiqa** mashq qildingiz.\n\n`;
  if (bestDay !== "" && bestWpm > 0) {
    summary += `🚀 **Eng yaxshi natija:** ${bestDay} kuni **${bestWpm} WPM** tezlikka erishdingiz.\n\n`;
  }
  if (avgAccuracy >= 95) {
    summary += `🎯 **Aniqlik (${avgAccuracy}%):** Juda yaxshi aniqlik! Endi tezlikni bosqichma-bosqich oshirish mumkin.\n\n`;
  } else if (avgAccuracy >= 90) {
    summary += `👍 **Aniqlik (${avgAccuracy}%):** Yaxshi natija, lekin xatolarni kamaytirsangiz tezlik ham o'z-o'zidan oshadi.\n\n`;
  } else {
    summary += `⚠️ **Aniqlik (${avgAccuracy}%):** Tezlikdan ko'ra xatosiz yozishga e'tibor qarating.\n\n`;
  }
  if (trend === "improving") {
    summary += `📈 **Trend:** Tezligingiz o'sib bormoqda — shu ruhda davom eting!`;
  } else if (trend === "declining") {
    summary += `📉 **Trend:** Oxirgi kunlarda biroz pasayish bor — dam olib, keyin davom eting.`;
  } else {
    summary += `⚖️ **Trend:** Barqaror ${Math.round(avgWpm)} WPM natija. Turli matnlar bilan mashq qilib ko'ring!`;
  }
  return summary;
}

export async function getTestAnalysis(
  req: TypeUZRequest<
    undefined,
    { wpm: number; acc: number; duration: number; errors?: number }
  >,
): Promise<TypeUZResponse<string>> {
  const { uid } = req.ctx.decodedToken;
  const { wpm, acc, duration, errors } = req.body;

  if (uid === "" || uid.startsWith("guest_")) {
    return new TypeUZResponse(
      "AI Tahlil",
      `Tezligingiz ${Math.round(wpm)} WPM, aniqlik ${Math.round(acc)}%. To'liq AI tahlil va tarixni saqlash uchun tizimga kiring.`,
    );
  }

  const user = await UserDAL.getUser(uid, `getTestAnalysis`);
  let aiUses = user?.aiUses ?? { date: ``, count: 0 };
  const today = new Date().toISOString().slice(0, 10);
  if (aiUses.date !== today) aiUses = { date: today, count: 0 };

  const aiConfig = req.ctx.configuration.users.ai;
  const geminiApiKey =
    (aiConfig?.apiKey !== undefined && aiConfig.apiKey !== ""
      ? aiConfig.apiKey
      : process.env["GEMINI_API_KEY"]) ?? "";

  if (!aiConfig?.enabled) {
    return new TypeUZResponse(`AI`, `AI tahlil vaqtinchalik o'chirilgan.`);
  }
  if (aiUses.count >= aiConfig.maxDailyUses) {
    return new TypeUZResponse(
      `AI`,
      `Bugungi AI tahlil limiti (${aiConfig.maxDailyUses} marta) tugadi.`,
    );
  }

  const fallbackText =
    acc >= 95
      ? `Ajoyib natija: **${Math.round(wpm)} WPM** va **${Math.round(acc)}%** aniqlik! Shu aniqlikni saqlab tezlikni oshirishda davom eting.`
      : `**${Math.round(wpm)} WPM** tezlik va **${Math.round(acc)}%** aniqlik (${errors ?? 0} ta xato). Keyingi urinishda aniqlikni 95%+ ga olib chiqishga e'tibor bering.`;

  if (geminiApiKey === "") {
    return new TypeUZResponse(`AI Tahlil`, fallbackText);
  }

  const prompt = `Foydalanuvchi hozirgina TypeX.uz da test topshirdi. Natijasi: WPM: ${wpm}, Aniqlik: ${acc}%. Test davomiyligi: ${duration} sek. Xatolar soni: ${errors ?? "Noma'lum"}. Ushbu test natijasini qisqa (2-3 gap) o'zbek tilida tahlil qilib bering, yutuq va kamchiligini ayting.`;
  const text = await generateGeminiText(geminiApiKey, prompt);
  if (text !== null) {
    aiUses.count++;
    await UserDAL.updateAiUses(uid, aiUses);
    return new TypeUZResponse(`AI Tahlil`, text);
  }
  return new TypeUZResponse(`AI Tahlil`, fallbackText);
}

type CertificateRow = {
  id: string;
  uid: string;
  recipient_name: string;
  wpm: string | number;
  raw_wpm: string | number;
  acc: string | number;
  consistency: string | number | null;
  score: number | null;
  tier: string | null;
  mode: string;
  mode2: string;
  language: string;
  issued_at: string | number;
};

function getCertificateTier(wpm: number): string {
  if (wpm >= 110) return "Grandmaster";
  if (wpm >= 85) return "Professional";
  if (wpm >= 70) return "Advanced";
  if (wpm >= 55) return "Certified";
  return "Standard";
}

function mapCertificateRow(row: CertificateRow): CertificateInfo {
  const wpmNum = Number(row.wpm);
  const accNum = Number(row.acc);
  return {
    id: row.id,
    uid: row.uid,
    recipientName: row.recipient_name,
    wpm: wpmNum,
    rawWpm: Number(row.raw_wpm),
    acc: accNum,
    consistency:
      row.consistency !== null && row.consistency !== undefined
        ? Number(row.consistency)
        : null,
    score:
      row.score !== null && row.score !== undefined
        ? Number(row.score)
        : Math.round(accNum * 10),
    tier: row.tier ?? getCertificateTier(wpmNum),
    mode: row.mode,
    mode2: row.mode2,
    language: row.language,
    issuedAt: Number(row.issued_at),
  };
}

export async function listCertificates(
  req: TypeUZRequest,
): Promise<TypeUZResponse<CertificateInfo[]>> {
  const { uid } = req.ctx.decodedToken;

  if (isDevEnvironment()) {
    const store = devGet<Record<string, CertificateInfo>>("certificates") ?? {};
    const list = Object.values(store)
      .filter((c) => c.uid === uid)
      .sort((a, b) => b.issuedAt - a.issuedAt);
    return new TypeUZResponse("Certificates retrieved", list);
  }

  const rows = await db.queryAll<CertificateRow>(
    `SELECT id, uid, recipient_name, wpm, raw_wpm, acc, consistency, score, tier, mode, mode2, language, issued_at
     FROM certificates
     WHERE uid = $1
     ORDER BY issued_at DESC
     LIMIT 30`,
    [uid],
  );
  return new TypeUZResponse(
    "Certificates retrieved",
    rows.map(mapCertificateRow),
  );
}

export async function issueCertificate(
  req: TypeUZRequest<undefined, { resultId?: string; recipientName?: string }>,
): Promise<TypeUZResponse<CertificateInfo>> {
  const { uid } = req.ctx.decodedToken;
  const user = await UserDAL.getUser(uid, "issueCertificate");
  const requestedName = (req.body?.recipientName ?? "").trim();
  const recipientName =
    sanitizeString(
      requestedName !== "" ? requestedName : user.name || "Foydalanuvchi",
    ) ?? "Foydalanuvchi";
  const resultId = (req.body?.resultId ?? "").trim();

  let chosen: {
    resultId: string | null;
    wpm: number;
    rawWpm: number;
    acc: number;
    consistency: number | null;
    mode: string;
    mode2: string;
    language: string;
  } | null = null;

  if (!isDevEnvironment()) {
    type ResultPickRow = {
      _id: string;
      wpm: string | number;
      raw_wpm: string | number;
      acc: string | number;
      consistency: string | number | null;
      mode: string;
      mode2: string;
      language: string | null;
    };

    const row =
      resultId !== ""
        ? await db.queryOne<ResultPickRow>(
            `SELECT _id, wpm, raw_wpm, acc, consistency, mode, mode2, language
             FROM results
             WHERE uid = $1 AND _id::text = $2
             LIMIT 1`,
            [uid, resultId],
          )
        : await db.queryOne<ResultPickRow>(
            `SELECT _id, wpm, raw_wpm, acc, consistency, mode, mode2, language
             FROM results
             WHERE uid = $1 AND acc >= 90
             ORDER BY wpm DESC
             LIMIT 1`,
            [uid],
          );

    if (row) {
      chosen = {
        resultId: String(row._id),
        wpm: Math.round(Number(row.wpm) * 100) / 100,
        rawWpm: Math.round(Number(row.raw_wpm) * 100) / 100,
        acc: Math.round(Number(row.acc) * 100) / 100,
        consistency:
          row.consistency !== null && row.consistency !== undefined
            ? Math.round(Number(row.consistency) * 100) / 100
            : null,
        mode: row.mode,
        mode2: String(row.mode2),
        language: row.language ?? "uzbek",
      };
    }
  }

  // Fallback to best personal best if results rows aren't present
  if (!chosen && user.personalBests) {
    let bestWpm = -1;
    for (const [modeKey, modeMap] of Object.entries(user.personalBests)) {
      if (!modeMap || typeof modeMap !== "object") continue;
      for (const [mode2Key, arr] of Object.entries(
        modeMap as Record<string, PersonalBest[]>,
      )) {
        if (!Array.isArray(arr)) continue;
        for (const pb of arr) {
          const accVal = pb?.acc ?? 100;
          if (typeof pb?.wpm === "number" && accVal >= 90 && pb.wpm > bestWpm) {
            bestWpm = pb.wpm;
            chosen = {
              resultId: null,
              wpm: Math.round(pb.wpm * 100) / 100,
              rawWpm: Math.round((pb.raw ?? pb.wpm) * 100) / 100,
              acc: Math.round(accVal * 100) / 100,
              consistency:
                typeof pb.consistency === "number"
                  ? Math.round(pb.consistency * 100) / 100
                  : null,
              mode: modeKey,
              mode2: mode2Key,
              language: pb.language ?? "uzbek",
            };
          }
        }
      }
    }
  }

  if (!chosen) {
    throw new TypeUZError(
      400,
      "Sertifikat olish uchun kamida 94% (940+ ball) aniqlik va 55+ WPM bilan rasmiy imtihondan o'ting",
    );
  }

  const score = Math.min(1000, Math.round(chosen.acc * 10));
  if (score < 940 || chosen.wpm < 55) {
    throw new TypeUZError(
      400,
      `Natija: ${Math.round(chosen.wpm)} WPM, ${score}/1000 ball. Sertifikat uchun kamida 55 WPM va 940/1000 ball talab etiladi`,
    );
  }

  const tier = getCertificateTier(chosen.wpm);

  if (!isDevEnvironment() && chosen.resultId) {
    const existing = await db.queryOne<CertificateRow>(
      `SELECT id, uid, recipient_name, wpm, raw_wpm, acc, consistency, score, tier, mode, mode2, language, issued_at
       FROM certificates
       WHERE uid = $1 AND result_id = $2 AND LOWER(recipient_name) = LOWER($3)
       LIMIT 1`,
      [uid, chosen.resultId, recipientName],
    );
    if (existing) {
      return new TypeUZResponse(
        "Certificate retrieved",
        mapCertificateRow(existing),
      );
    }
  }

  const certId = `TX-${new Date().getUTCFullYear()}-${uuidv4().replace(/-/g, "").slice(0, 8).toUpperCase()}`;
  const cert: CertificateInfo = {
    id: certId,
    uid,
    recipientName,
    wpm: chosen.wpm,
    rawWpm: chosen.rawWpm,
    acc: chosen.acc,
    consistency: chosen.consistency,
    score,
    tier,
    mode: chosen.mode,
    mode2: chosen.mode2,
    language: chosen.language,
    issuedAt: Date.now(),
  };

  if (isDevEnvironment()) {
    const store = devGet<Record<string, CertificateInfo>>("certificates") ?? {};
    store[cert.id] = cert;
    devSet("certificates", store);
    return new TypeUZResponse("Certificate issued", cert);
  }

  await db.query(
    `INSERT INTO certificates
       (id, uid, recipient_name, wpm, raw_wpm, acc, consistency, score, tier, mode, mode2, language, result_id, issued_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)`,
    [
      cert.id,
      cert.uid,
      cert.recipientName,
      cert.wpm,
      cert.rawWpm,
      cert.acc,
      cert.consistency,
      score,
      tier,
      cert.mode,
      cert.mode2,
      cert.language,
      chosen.resultId,
      cert.issuedAt,
    ],
  );

  return new TypeUZResponse("Certificate issued", cert);
}

export async function submitCertificateExam(
  req: TypeUZRequest<
    undefined,
    {
      recipientName: string;
      language: "uzbek" | "english" | "russian";
      elapsedSeconds: number;
      totalChars: number;
      correctChars: number;
      incorrectChars: number;
      wpm: number;
      rawWpm: number;
      consistency?: number;
    }
  >,
): Promise<TypeUZResponse<CertificateInfo>> {
  const { uid } = req.ctx.decodedToken;
  const user = await UserDAL.getUser(uid, "submitCertificateExam");
  const body = req.body;

  const recipientName =
    sanitizeString((body.recipientName ?? "").trim() || user.name || "Foydalanuvchi") ??
    "Foydalanuvchi";

  const totalChars = Math.max(1, Math.floor(body.totalChars));
  const correctChars = Math.min(totalChars, Math.max(0, Math.floor(body.correctChars)));
  const elapsedSeconds = Math.max(55, Math.min(120, Number(body.elapsedSeconds)));

  // Server-authoritative accuracy score out of 1000
  const score = Math.round((correctChars / totalChars) * 1000);
  const acc = Math.round((correctChars / totalChars) * 10000) / 100;

  // Server-verified WPM calculation bounded cleanly
  const computedWpm =
    Math.round(((correctChars / 5) / (elapsedSeconds / 60)) * 100) / 100;
  const finalWpm = Math.max(
    1,
    Math.min(
      280,
      Math.round(
        (body.wpm > 0 ? Math.min(body.wpm, computedWpm + 20) : computedWpm) *
          100,
      ) / 100,
    ),
  );
  const finalRawWpm = Math.max(
    finalWpm,
    Math.min(
      320,
      Math.round((body.rawWpm > 0 ? body.rawWpm : finalWpm) * 100) / 100,
    ),
  );
  const consistency =
    typeof body.consistency === "number"
      ? Math.round(Math.max(0, Math.min(100, body.consistency)) * 100) / 100
      : null;

  const passed = score >= 940 && acc >= 94 && finalWpm >= 55;
  let failReason: string | null = null;
  if (score < 940 || acc < 94) {
    failReason = `Ball yetarli emas: ${score}/1000 (${acc.toFixed(1)}%). Kamida 940/1000 ball (94% aniqlik) kerak.`;
  } else if (finalWpm < 55) {
    failReason = `Tezlik yetarli emas: ${Math.round(finalWpm)} WPM. Kamida 55 WPM talab etiladi.`;
  }

  const tier = getCertificateTier(finalWpm);
  const certId = passed
    ? `TX-${new Date().getUTCFullYear()}-${uuidv4().replace(/-/g, "").slice(0, 8).toUpperCase()}`
    : null;
  const issuedAt = Date.now();

  if (!isDevEnvironment()) {
    const attemptId = `att_${issuedAt}_${Math.random().toString(36).slice(2, 8)}`;
    await db.query(
      `INSERT INTO certificate_attempts
         (id, uid, recipient_name, wpm, acc, score, passed, reason, language, cert_id, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        attemptId,
        uid,
        recipientName,
        finalWpm,
        acc,
        score,
        passed,
        failReason,
        body.language,
        certId,
        issuedAt,
      ],
    );
  }

  if (!passed || !certId) {
    throw new TypeUZError(
      400,
      failReason ?? "Sertifikat shartlari bajarilmadi (55+ WPM va 940+ ball).",
    );
  }

  const cert: CertificateInfo = {
    id: certId,
    uid,
    recipientName,
    wpm: finalWpm,
    rawWpm: finalRawWpm,
    acc,
    consistency,
    score,
    tier,
    mode: "exam",
    mode2: "60",
    language: body.language,
    issuedAt,
  };

  if (isDevEnvironment()) {
    const store = devGet<Record<string, CertificateInfo>>("certificates") ?? {};
    store[cert.id] = cert;
    devSet("certificates", store);
    return new TypeUZResponse("Exam passed and certificate issued", cert);
  }

  await db.query(
    `INSERT INTO certificates
       (id, uid, recipient_name, wpm, raw_wpm, acc, consistency, score, tier, correct_chars, total_chars, mode, mode2, language, result_id, issued_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
    [
      cert.id,
      cert.uid,
      cert.recipientName,
      cert.wpm,
      cert.rawWpm,
      cert.acc,
      cert.consistency,
      score,
      tier,
      correctChars,
      totalChars,
      cert.mode,
      cert.mode2,
      cert.language,
      null,
      cert.issuedAt,
    ],
  );

  return new TypeUZResponse("Exam passed and certificate issued", cert);
}





