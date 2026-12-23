import { JSXElement, createMemo } from "solid-js";

import { restartTestEvent } from "../../../events/test";
import { getActivePage } from "../../../states/core";
import { getTheme } from "../../../states/theme";
import { isColorDark } from "../../../utils/colors";

export function Logo(): JSXElement {
  const isDark = createMemo(() => isColorDark(getTheme().bg));

  return (
    <a
      href="/"
      aria-label="TypeX Home"
      class="group flex shrink-0 items-center transition-transform duration-200 hover:scale-[1.03] focus:outline-none"
      router-link
      data-ui-element="logo"
      onClick={() => {
        if (getActivePage() === "test") restartTestEvent.dispatch();
      }}
    >
      <img
        src={isDark() ? "/images/logo2.png" : "/images/logo.png"}
        alt="TypeX Logo"
        width="709"
        height="352"
        class="h-12 w-auto shrink-0 object-contain sm:h-14 lg:h-[68px]"
      />
    </a>
  );
}
