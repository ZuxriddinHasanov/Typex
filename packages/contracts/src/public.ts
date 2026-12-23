import { initContract } from "@ts-rest/core";
import { z } from "zod";
import { CommonResponses, meta, responseWithData, TypeUZResponseSchema } from "./util/api";
import {
  SpeedHistogramSchema,
  TypingStatsSchema,
} from "@typeuz/schemas/public";
import { Mode2Schema, ModeSchema } from "@typeuz/schemas/shared";
import { LanguageSchema } from "@typeuz/schemas/languages";

export const GetSpeedHistogramQuerySchema = z
  .object({
    language: LanguageSchema,
    mode: ModeSchema,
    mode2: Mode2Schema,
  })
  .strict();
export type GetSpeedHistogramQuery = z.infer<
  typeof GetSpeedHistogramQuerySchema
>;

export const GetSpeedHistogramResponseSchema =
  responseWithData(SpeedHistogramSchema);
export type GetSpeedHistogramResponse = z.infer<
  typeof GetSpeedHistogramResponseSchema
>;

export const GetTypingStatsResponseSchema = responseWithData(TypingStatsSchema);
export type GetTypingStatsResponse = z.infer<
  typeof GetTypingStatsResponseSchema
>;

export const PublicAdSlotInfoSchema = z.object({
  slotId: z.string(),
  mediaType: z.enum(["image", "video", "link"]).optional(),
  title: z.string().optional(),
  description: z.string().optional(),
  buttonText: z.string().optional(),
  imageUrl: z.string().optional(),
  videoUrl: z.string().optional(),
  targetUrl: z.string().optional(),
  size: z.string().optional(),
  creativeId: z.string().optional(),
});
export const PublicAdConfigResponseSchema = responseWithData(
  z.object({
    enabled: z.boolean(),
    slots: z.array(PublicAdSlotInfoSchema),
  }),
);

export const CertificateInfoSchema = z.object({
  id: z.string(),
  uid: z.string(),
  recipientName: z.string(),
  wpm: z.number(),
  rawWpm: z.number(),
  acc: z.number(),
  consistency: z.number().nullable(),
  score: z.number().optional(),
  tier: z.string().optional(),
  mode: z.string(),
  mode2: z.string(),
  language: z.string(),
  issuedAt: z.number(),
});
export type CertificateInfo = z.infer<typeof CertificateInfoSchema>;

export const PublicGameConfigSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  subtitle: z.string(),
  badge: z.string(),
  isEnabled: z.boolean(),
  sortOrder: z.number().int(),
  updatedAt: z.number().optional(),
});
export type PublicGameConfig = z.infer<typeof PublicGameConfigSchema>;

export const CustomCodeSnippetSchema = z.object({
  id: z.string(),
  language: z.string().min(1).max(30),
  title: z.string().min(1).max(100),
  filename: z.string().min(1).max(60),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  description: z.string().max(240),
  code: z.string().min(10).max(5000),
  isEnabled: z.boolean(),
  updatedAt: z.number().optional(),
});
export type CustomCodeSnippet = z.infer<typeof CustomCodeSnippetSchema>;

export const PublicCodeConfigSchema = z.object({
  disabledLanguages: z.array(z.string()),
  customSnippets: z.array(CustomCodeSnippetSchema),
});
export type PublicCodeConfig = z.infer<typeof PublicCodeConfigSchema>;

const c = initContract();
export const publicContract = c.router(
  {
    getSpeedHistogram: {
      summary: "get speed histogram",
      description:
        "get number of users personal bests grouped by wpm level (multiples of ten)",
      method: "GET",
      path: "/speedHistogram",
      query: GetSpeedHistogramQuerySchema,
      responses: {
        200: GetSpeedHistogramResponseSchema,
      },
    },

    getTypingStats: {
      summary: "get typing stats",
      description: "get number of tests and time users spend typing.",
      method: "GET",
      path: "/typingStats",
      responses: {
        200: GetTypingStatsResponseSchema,
      },
    },
    getAdConfig: {
      summary: "get public ad config",
      description: "Get ad slot configuration for the public site",
      method: "GET",
      path: "/ads",
      responses: {
        200: PublicAdConfigResponseSchema,
      },
      metadata: meta({
        authenticationOptions: { isPublic: true },
      }),
    },
    logAdView: {
      summary: "log an ad view",
      description: "Increment ad view or click count",
      method: "POST",
      path: "/log-ad-view",
      body: z.object({
        slotId: z.string().optional(),
        creativeId: z.string().optional(),
        event: z.enum(["view", "click"]).optional(),
      }),
      responses: {
        200: TypeUZResponseSchema,
      },
      metadata: meta({
        authenticationOptions: { isPublic: true },
      }),
    },
    getSiteContent: {
      summary: "get site content for landing page",
      description: "Get editable site content (hero, features, about, footer)",
      method: "GET",
      path: "/site-content",
      responses: {
        200: responseWithData(z.object({
          hero: z.object({ title: z.string(), subtitle: z.string(), description: z.string() }),
          features: z.array(z.object({ icon: z.string(), title: z.string(), description: z.string() })),
          aboutCards: z.array(z.object({ icon: z.string(), title: z.string(), description: z.string() })),
          footer: z.object({ brandName: z.string(), tagline: z.string(), telegram: z.string() }),
          legal: z.object({
            privacy: z.object({ title: z.string(), content: z.string() }),
            terms: z.object({ title: z.string(), content: z.string() }),
            security: z.object({ title: z.string(), content: z.string() }),
          }).optional(),
        })),
      },
    },
    submitFeedback: {
      summary: "submit global feedback with screenshot",
      description: "Submit feedback with optional image base64, title and description",
      method: "POST",
      path: "/feedback",
      body: z.object({
        title: z.string().min(1),
        description: z.string().min(1),
        imageBase64: z.string().optional(),
      }),
      responses: {
        200: responseWithData(z.object({ success: z.boolean() })),
      },
      metadata: meta({
        authenticationOptions: { isPublic: true },
      }),
    },
    verifyCertificate: {
      summary: "verify an official WPM certificate by ID",
      description: "Publicly verify a TypeX WPM certificate using its unique code",
      method: "GET",
      path: "/certificates/:id",
      responses: {
        200: responseWithData(CertificateInfoSchema),
      },
      metadata: meta({
        authenticationOptions: { isPublic: true },
      }),
    },
    getGames: {
      summary: "get enabled 3D typing games",
      description: "List active 3D typing games configured by admin",
      method: "GET",
      path: "/games",
      responses: {
        200: responseWithData(z.array(PublicGameConfigSchema)),
      },
      metadata: meta({
        authenticationOptions: { isPublic: true },
      }),
    },
    submitGameScore: {
      summary: "record 3D typing game score",
      description: "Log completed 3D typing game telemetry",
      method: "POST",
      path: "/games/score",
      body: z.object({
        gameId: z.string().min(1).max(40),
        playerName: z.string().min(1).max(80),
        wpm: z.number().min(0).max(400),
        score: z.number().int().min(0),
        won: z.boolean(),
        rankOrStage: z.string().max(60).optional(),
        language: z.string().max(20).optional(),
      }),
      responses: {
        200: TypeUZResponseSchema,
      },
      metadata: meta({
        authenticationOptions: { isPublic: true },
      }),
    },
    getCodeConfig: {
      summary: "get public code typing configuration",
      description: "List disabled languages and custom admin code snippets",
      method: "GET",
      path: "/code/config",
      responses: {
        200: responseWithData(PublicCodeConfigSchema),
      },
      metadata: meta({
        authenticationOptions: { isPublic: true },
      }),
    },
    submitCodeScore: {
      summary: "record code typing completion score",
      description: "Log completed code typing speed and accuracy telemetry",
      method: "POST",
      path: "/code/score",
      body: z.object({
        language: z.string().min(1).max(30),
        snippetId: z.string().min(1).max(80),
        snippetTitle: z.string().min(1).max(120),
        playerName: z.string().min(1).max(80),
        wpm: z.number().min(0).max(400),
        cpm: z.number().min(0).max(2000),
        acc: z.number().min(0).max(100),
        timeMs: z.number().int().min(0),
      }),
      responses: {
        200: TypeUZResponseSchema,
      },
      metadata: meta({
        authenticationOptions: { isPublic: true },
      }),
    },
  },
  {
    pathPrefix: "/public",
    strictStatusCodes: true,
    metadata: meta({
      openApiTags: "public",
      authenticationOptions: {
        isPublic: true,
      },
      rateLimit: "publicStatsGet",
    }),
    commonResponses: CommonResponses,
  },
);
