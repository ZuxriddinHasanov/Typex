// oxlint-disable react/no-unknown-property
import { JSXElement, Match, Show, Switch, onMount } from "solid-js";
import { cn } from "../../utils/cn";

export type SlotId =
  | "ad-landing-hero"
  | "ad-test-bottom"
  | "ad-result"
  | "ad-leaderboard"
  | "ad-account-1"
  | "ad-about-1"
  | "ad-academy"
  | "ad-games"
  | "ad-certificates"
  | "ad-code"
  | "ad-footer";

export type AdRenderItem = {
  slotId?: string;
  mediaType?: "image" | "video" | "link";
  title?: string;
  description?: string;
  buttonText?: string;
  imageUrl?: string;
  videoUrl?: string;
  targetUrl?: string;
  size?: string;
  creativeId?: string;
};

const sizeStyles: Record<string, string> = {
  leaderboard: "max-w-[728px] w-full",
  banner: "max-w-[468px] w-full",
  medium: "max-w-[360px] w-full",
  skyscraper: "max-w-[200px] w-full",
};

const imageShellSizeStyles: Record<string, string> = {
  leaderboard: "w-fit max-w-[728px]",
  banner: "w-fit max-w-[468px]",
  medium: "w-fit max-w-[360px]",
  skyscraper: "w-fit max-w-[200px]",
};

const imgSizeStyles: Record<string, string> = {
  leaderboard: "max-h-[180px] w-auto max-w-full",
  banner: "max-h-[140px] w-auto max-w-full",
  medium: "max-h-[360px] w-auto max-w-full",
  skyscraper: "max-h-[600px] w-auto max-w-full",
};

export function normalizeTargetUrl(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function getYoutubeEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url);
    let videoId = "";
    if (u.hostname.includes("youtu.be")) {
      videoId = u.pathname.replace(/^\//, "").split("/")[0] ?? "";
    } else if (u.hostname.includes("youtube.com")) {
      if (u.pathname.startsWith("/shorts/")) {
        videoId = u.pathname.replace("/shorts/", "").split("/")[0] ?? "";
      } else if (u.pathname.startsWith("/embed/")) {
        videoId = u.pathname.replace("/embed/", "").split("/")[0] ?? "";
      } else {
        videoId = u.searchParams.get("v") ?? "";
      }
    }
    if (!videoId) return null;
    const safeId = videoId.replace(/[^a-zA-Z0-9_-]/g, "");
    if (!safeId) return null;
    return `https://www.youtube.com/embed/${safeId}?autoplay=1&mute=1&loop=1&playlist=${safeId}&rel=0`;
  } catch {
    return null;
  }
}

export function AdContentRenderer(props: {
  item: AdRenderItem;
  onImageLoad?: () => void;
  onLinkClick?: () => void;
  preview?: boolean;
  compact?: boolean;
}): JSXElement {
  const item = () => props.item;
  const href = () => normalizeTargetUrl(item().targetUrl);
  const sizeKey = () => item().size ?? "";
  const mediaType = (): "image" | "video" | "link" => {
    const explicit = item().mediaType;
    if (explicit) return explicit;
    if ((item().videoUrl ?? "").trim() !== "") return "video";
    if ((item().imageUrl ?? "").trim() !== "") return "image";
    return "link";
  };

  const youtubeSrc = () => {
    const v = (item().videoUrl ?? "").trim();
    return v ? getYoutubeEmbedUrl(v) : null;
  };

  onMount(() => {
    if (
      !props.preview &&
      mediaType() === "link" &&
      (item().imageUrl ?? "").trim() === ""
    ) {
      props.onImageLoad?.();
    }
  });

  const cardShellClass = () =>
    cn(
      "group relative mx-auto block overflow-hidden rounded-2xl border border-sub/15 bg-sub-alt/20 p-1.5 shadow-sm transition-all hover:border-main/40 hover:shadow-md",
      mediaType() === "image"
        ? cn(
            "max-w-full",
            props.compact
              ? "w-fit max-w-full"
              : (imageShellSizeStyles[sizeKey()] ?? "w-fit max-w-4xl"),
          )
        : (sizeStyles[sizeKey()] ?? "max-w-3xl w-full"),
    );

  return (
    <Switch>
      <Match
        when={mediaType() === "video" && (item().videoUrl ?? "").trim() !== ""}
      >
        <div class={cardShellClass()}>
          <span class="pointer-events-none absolute top-3 right-3 z-10 rounded-md bg-bg/85 px-2 py-0.5 text-[10px] font-bold tracking-wider text-sub uppercase backdrop-blur-sm">
            Reklama · Video
          </span>
          <Show
            when={youtubeSrc()}
            fallback={
              <video
                src={item().videoUrl}
                autoplay={!props.preview}
                muted
                loop
                playsinline
                controls
                onLoadedData={() => props.onImageLoad?.()}
                class={cn(
                  "mx-auto w-full rounded-xl bg-black/40 object-contain",
                  sizeKey() === "skyscraper" ? "max-h-[420px]" : "max-h-[260px]",
                )}
              ></video>
            }
          >
            {(yt) => (
              <div class="relative aspect-video max-h-[280px] w-full overflow-hidden rounded-xl bg-black">
                <iframe
                  src={yt()}
                  title={item().title || "Video Reklama"}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowfullscreen
                  class="h-full w-full border-0"
                  onLoad={() => props.onImageLoad?.()}
                ></iframe>
              </div>
            )}
          </Show>
          <Show when={item().title || item().description || href() !== ""}>
            <div class="mt-2 flex flex-wrap items-center justify-between gap-2 px-2 py-1">
              <div class="min-w-0 flex-1">
                <Show when={item().title}>
                  <div class="truncate text-sm font-bold text-text">
                    {item().title}
                  </div>
                </Show>
                <Show when={item().description}>
                  <div class="line-clamp-1 text-xs text-sub">
                    {item().description}
                  </div>
                </Show>
              </div>
              <Show when={href() !== ""}>
                <a
                  href={href()}
                  target="_blank"
                  rel="noreferrer noopener sponsored"
                  onClick={() => props.onLinkClick?.()}
                  class="shrink-0 rounded-xl bg-main px-3.5 py-1.5 text-xs font-bold text-bg transition-opacity hover:opacity-90"
                >
                  {item().buttonText || "Batafsil →"}
                </a>
              </Show>
            </div>
          </Show>
        </div>
      </Match>

      <Match when={mediaType() === "link"}>
        <div class={cardShellClass()}>
          <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-gradient-to-r from-main/10 via-sub-alt/30 to-bg p-4">
            <div class="flex min-w-0 flex-1 items-center gap-3">
              <Show
                when={(item().imageUrl ?? "").trim() !== ""}
                fallback={
                  <div class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-main/15 text-main">
                    <i class="fas fa-bullhorn text-lg"></i>
                  </div>
                }
              >
                <img
                  src={item().imageUrl}
                  alt={item().title || "Reklama"}
                  class="h-12 w-12 shrink-0 rounded-xl object-cover"
                  onLoad={() => props.onImageLoad?.()}
                />
              </Show>
              <div class="min-w-0 flex-1">
                <div class="mb-0.5 flex items-center gap-2">
                  <span class="rounded bg-main/15 px-1.5 py-0.5 text-[10px] font-bold tracking-wider text-main uppercase">
                    Reklama
                  </span>
                  <Show when={item().title}>
                    <span class="truncate text-sm font-bold text-text">
                      {item().title}
                    </span>
                  </Show>
                </div>
                <Show when={item().description || href()}>
                  <div class="truncate text-xs text-sub">
                    {item().description || href()}
                  </div>
                </Show>
              </div>
            </div>
            <Show when={href() !== ""}>
              <a
                href={href()}
                target="_blank"
                rel="noreferrer noopener sponsored"
                onClick={() => props.onLinkClick?.()}
                class="shrink-0 rounded-xl bg-main px-4 py-2 text-xs font-bold text-bg transition-transform hover:scale-105"
              >
                {item().buttonText || "Ochish →"}
              </a>
            </Show>
          </div>
        </div>
      </Match>

      <Match when={(item().imageUrl ?? "").trim() !== ""}>
        {(() => {
          const imgContent = (
            <>
              <span class="pointer-events-none absolute top-2.5 right-2.5 z-10 rounded-md bg-bg/85 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-sub uppercase backdrop-blur-sm">
                Reklama
              </span>
              <img
                src={item().imageUrl}
                alt={item().title || "Reklama"}
                class={cn(
                  "mx-auto block h-auto rounded-xl object-contain",
                  props.compact
                    ? "max-h-[150px] w-auto max-w-full"
                    : (imgSizeStyles[sizeKey()] ?? "max-h-[420px] w-auto max-w-full"),
                )}
                loading="lazy"
                onLoad={() => props.onImageLoad?.()}
              />
              <Show when={item().title || item().buttonText}>
                <div class="mt-1.5 flex items-center justify-between gap-2 px-2 py-0.5">
                  <span class="truncate text-xs font-semibold text-text">
                    {item().title}
                  </span>
                  <Show when={href() !== "" && item().buttonText}>
                    <span class="shrink-0 rounded-lg bg-main/15 px-2.5 py-1 text-[11px] font-bold text-main">
                      {item().buttonText}
                    </span>
                  </Show>
                </div>
              </Show>
            </>
          );

          return (
            <Show
              when={href() !== ""}
              fallback={<div class={cardShellClass()}>{imgContent}</div>}
            >
              <a
                href={href()}
                target="_blank"
                rel="noreferrer noopener sponsored"
                class={cardShellClass()}
                onClick={() => props.onLinkClick?.()}
              >
                {imgContent}
              </a>
            </Show>
          );
        })()}
      </Match>
    </Switch>
  );
}
