import { JSXElement, Show } from "solid-js";

import { getActivePage, getIsScreenshotting } from "../../../states/core";
import { isTestActive as getIsTestActive } from "../../../states/test";
import { cn } from "../../../utils/cn";
import { Logo } from "./Logo";
import { Nav } from "./Nav";

export function Header(): JSXElement {
  return (
    <Show when={!getActivePage().startsWith("admin")}>
      <div
        class={cn(
          "w-full border-b border-sub/15 bg-bg/85 backdrop-blur-xl shadow-xs transition-all duration-300",
          getIsTestActive() || getIsScreenshotting()
            ? "pointer-events-none -translate-y-full opacity-0"
            : "opacity-100",
        )}
      >
        <header class="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6 sm:py-3">
          <Logo />
          <Nav />
        </header>
      </div>
    </Show>
  );
}
