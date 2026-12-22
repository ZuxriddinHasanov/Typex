import { useQuery } from "@tanstack/solid-query";
import { JSXElement, Show } from "solid-js";
import Ape from "../../ape";
import { getIsScreenshotting } from "../../states/core";
import { isTestActive } from "../../states/test";
import { cn } from "../../utils/cn";

export type SlotId =
  | "ad-landing-hero"
  | "ad-test-top"
  | "ad-test-bottom"
  | "ad-result"
  | "ad-leaderboard"
  | "ad-account-1"
  | "ad-account-2"
  | "ad-about-1"
  | "ad-about-2"
  | "ad-footer";

const sizeStyles: Record<string, string> = {
  leaderboard: "max-w-[728px] w-full",
  banner: "max-w-[468px] w-full",
  medium: "max-w-[336px] w-full",
  skyscraper: "max-w-[180px] w-full",
};

const imgSizeStyles: Record<string, string> = {
  leaderboard: "max-h-[120px]",
  banner: "max-h-[90px]",
  medium: "max-h-[280px]",
  skyscraper: "max-h-[600px]",
};

function normalizeTargetUrl(raw: string | undefined): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function TypeXAdSlot(props: {
  slotId: SlotId;
  class?: string;
}): JSXElement {
  let viewLoggedForCreative = "";

  const adQuery = useQuery(() => ({
    queryKey: ["public", "ads"],
    queryFn: async () => {
      try {
        const res = await Ape.public.getAdConfig();
        if (res.status !== 200) return null;
        return res.body.data;
      } catch {
        return null;
      }
    },
    staleTime: 60_000,
    retry: 1,
  }));

  const slot = () => {
    const c = adQuery.data;
    if (!c || !c.enabled) return null;
    const found = c.slots.find((s) => s.slotId === props.slotId);
    if (!found || !found.imageUrl) return null;
    return found;
  };

  const isHiddenWhileTyping = () =>
    getIsScreenshotting() ||
    ((props.slotId === "ad-test-top" ||
      props.slotId === "ad-test-bottom" ||
      props.slotId === "ad-footer") &&
      isTestActive());

  const trackEvent = (
    event: "view" | "click",
    creativeId?: string,
  ): void => {
    void Ape.public.logAdView({
      body: {
        slotId: props.slotId,
        creativeId,
        event,
      },
    });
  };

  return (
    <Show when={!isHiddenWhileTyping() && slot()}>
      {(s) => {
        const href = () => normalizeTargetUrl(s().targetUrl);
        const sizeKey = () => s().size ?? "";
        const wrapperClass = () =>
          cn(
            "group relative mx-auto block overflow-hidden rounded-2xl border border-sub/15 bg-sub-alt/20 p-1.5 shadow-sm transition-all hover:border-main/30 hover:shadow-md",
            sizeStyles[sizeKey()] ?? "max-w-3xl w-full",
            props.class,
          );

        const content = () => (
          <>
            <span class="pointer-events-none absolute top-2 right-2 z-10 rounded-md bg-bg/80 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-sub uppercase backdrop-blur-sm">
              Reklama
            </span>
            <img
              src={s().imageUrl}
              alt={s().title || "Reklama"}
              class={cn(
                "mx-auto h-auto w-full rounded-xl object-contain",
                imgSizeStyles[sizeKey()] ?? "max-h-[240px]",
              )}
              loading="lazy"
              onLoad={() => {
                const key = `${props.slotId}:${s().creativeId ?? s().imageUrl?.slice(0, 32)}`;
                if (viewLoggedForCreative !== key) {
                  viewLoggedForCreative = key;
                  trackEvent("view", s().creativeId);
                }
              }}
            />
          </>
        );

        return (
          <Show
            when={href() !== ""}
            fallback={<div class={wrapperClass()}>{content()}</div>}
          >
            <a
              href={href()}
              target="_blank"
              rel="noreferrer noopener sponsored"
              class={wrapperClass()}
              onClick={() => trackEvent("click", s().creativeId)}
            >
              {content()}
            </a>
          </Show>
        );
      }}
    </Show>
  );
}
