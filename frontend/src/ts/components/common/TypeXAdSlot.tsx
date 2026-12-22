import { useQuery } from "@tanstack/solid-query";
import { JSXElement, Show } from "solid-js";
import Ape from "../../ape";
import { getIsScreenshotting } from "../../states/core";
import { getResultVisible, isTestActive } from "../../states/test";
import { cn } from "../../utils/cn";
import { AdContentRenderer, type SlotId } from "./AdContentRenderer";

export type { SlotId };

export function TypeXAdSlot(props: {
  slotId: SlotId;
  class?: string;
}): JSXElement {
  let viewLoggedForKey = "";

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
    if (!found) return null;
    const hasContent =
      Boolean(found.imageUrl) ||
      Boolean(found.videoUrl) ||
      Boolean(found.targetUrl) ||
      Boolean(found.title);
    return hasContent ? found : null;
  };

  const isHidden = () => {
    if (getIsScreenshotting()) return true;
    if (
      props.slotId === "ad-test-top" ||
      props.slotId === "ad-test-bottom"
    ) {
      return isTestActive() || getResultVisible();
    }
    if (props.slotId === "ad-footer") {
      return isTestActive();
    }
    return false;
  };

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
    <Show when={!isHidden() && slot()}>
      {(s) => {
        const logViewOnce = () => {
          const key = `${props.slotId}:${s().creativeId ?? s().imageUrl?.slice(0, 24) ?? s().videoUrl ?? s().targetUrl ?? ""}`;
          if (viewLoggedForKey !== key) {
            viewLoggedForKey = key;
            trackEvent("view", s().creativeId);
          }
        };

        return (
          <div class={cn("w-full", props.class)}>
            <AdContentRenderer
              item={s()}
              onImageLoad={logViewOnce}
              onLinkClick={() => trackEvent("click", s().creativeId)}
            />
          </div>
        );
      }}
    </Show>
  );
}
