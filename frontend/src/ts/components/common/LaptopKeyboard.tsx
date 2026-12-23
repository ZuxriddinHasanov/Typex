// oxlint-disable react/no-unknown-property
import { For, JSXElement, Show, createEffect, createSignal } from "solid-js";

import {
  type AcademyLanguage,
  FINGER_INFO,
  type FingerId,
  KEYBOARD_ROWS,
} from "../../constants/academy-lessons";
import { getTheme } from "../../states/theme";
import { cn } from "../../utils/cn";
import { isColorDark } from "../../utils/colors";

export type LaptopKeyboardProps = {
  language: AcademyLanguage;
  targetCode?: string | null;
  targetShift?: boolean;
  highlightKeys?: string[];
  flashKey?: { code: string; ok: boolean } | null;
  size?: "sm" | "md" | "lg";
  activeFinger?: FingerId | null;
  targetChar?: string | null;
  handsElement?: JSXElement;
};

export function LaptopKeyboard(props: LaptopKeyboardProps): JSXElement {
  const [deckStyle, setDeckStyle] = createSignal<"dark" | "silver">(
    isColorDark(getTheme().bg) ? "dark" : "silver",
  );

  // Sync automatically with global light/dark toggle unless user manually overrides
  createEffect(() => {
    setDeckStyle(isColorDark(getTheme().bg) ? "dark" : "silver");
  });

  const keyHeightClass = () => {
    if (props.size === "sm") return "h-7 sm:h-8 text-[10px] sm:text-[11px]";
    if (props.size === "lg") return "h-11 sm:h-13 text-xs sm:text-sm";
    return "h-9 sm:h-10 text-[11px] sm:text-xs";
  };

  const highlightSet = () =>
    new Set((props.highlightKeys ?? []).map((k) => k.toUpperCase()));

  return (
    <div
      class={cn(
        "relative w-full rounded-[26px] border p-3.5 transition-colors sm:p-5",
        deckStyle() === "dark"
          ? "border-sub/25 bg-[#121620] text-slate-100 shadow-xl"
          : "border-sub/20 bg-gradient-to-b from-[#e8ecf2] to-[#dfe4ec] text-slate-800 shadow-lg",
      )}
    >
      {/* Top Laptop Deck Bar */}
      <div
        class={cn(
          "mb-3 flex flex-wrap items-center justify-between gap-3 border-b pb-2.5",
          deckStyle() === "dark" ? "border-white/10" : "border-slate-400/25",
        )}
      >
        <div class="flex flex-wrap items-center gap-2">
          <Show
            when={props.activeFinger}
            fallback={
              <span
                class={cn(
                  "inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold tracking-wide uppercase",
                  deckStyle() === "dark"
                    ? "bg-white/10 text-slate-200"
                    : "bg-white/80 text-slate-700 shadow-xs",
                )}
              >
                <span class="h-2 w-2 rounded-full bg-main"></span>
                Noutbuk Klaviaturasi
              </span>
            }
          >
            {(f) => {
              const info = () => FINGER_INFO[f()];
              return (
                <div class="flex flex-wrap items-center gap-2">
                  <span
                    class={cn(
                      "rounded-lg border px-2.5 py-1 text-[11px] font-black",
                      info().badgeClass,
                    )}
                  >
                    {info().label}
                  </span>
                  <Show when={props.targetShift}>
                    <span class="rounded-md border border-main/40 bg-main/15 px-2 py-0.5 text-[11px] font-black text-main">
                      + Shift
                    </span>
                  </Show>
                  <Show
                    when={
                      props.targetChar !== undefined &&
                      props.targetChar !== null
                    }
                  >
                    <span
                      class={cn(
                        "text-xs font-semibold",
                        deckStyle() === "dark"
                          ? "text-slate-300"
                          : "text-slate-700",
                      )}
                    >
                      Tugma:{" "}
                      <kbd
                        class={cn(
                          "rounded-md border px-2 py-0.5 font-mono text-xs font-black",
                          deckStyle() === "dark"
                            ? "border-slate-600 bg-slate-800 text-main"
                            : "border-slate-300 bg-white text-main",
                        )}
                      >
                        {props.targetChar === " " ? "PROBEL" : props.targetChar}
                      </kbd>
                    </span>
                  </Show>
                </div>
              );
            }}
          </Show>
        </div>

        <div class="flex items-center gap-3">
          <Show when={props.handsElement}>{props.handsElement}</Show>

          <div
            class={cn(
              "inline-flex rounded-lg p-0.5 text-[10px] font-bold",
              deckStyle() === "dark"
                ? "border border-white/10 bg-black/30"
                : "border border-slate-400/25 bg-white/70",
            )}
          >
            <button
              type="button"
              onClick={() => setDeckStyle("silver")}
              class={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                deckStyle() === "silver"
                  ? "bg-main text-bg"
                  : deckStyle() === "dark"
                    ? "bg-transparent! text-slate-300 hover:text-white"
                    : "bg-transparent! text-slate-600 hover:text-slate-900",
              )}
            >
              Light
            </button>
            <button
              type="button"
              onClick={() => setDeckStyle("dark")}
              class={cn(
                "rounded-md px-2.5 py-1 transition-colors",
                deckStyle() === "dark"
                  ? "bg-main text-bg"
                  : deckStyle() === "silver"
                    ? "bg-transparent! text-slate-600 hover:text-slate-900"
                    : "bg-transparent! text-slate-300 hover:text-white",
              )}
            >
              Dark
            </button>
          </div>
        </div>
      </div>

      {/* Recessed Keybed Well */}
      <div
        class={cn(
          "flex flex-col gap-1.5 rounded-2xl border p-2.5 sm:p-3",
          deckStyle() === "dark"
            ? "border-black/70 bg-[#0b0e15] shadow-inner"
            : "border-slate-300 bg-slate-300/60 shadow-inner",
        )}
      >
        <For each={KEYBOARD_ROWS}>
          {(row) => (
            <div class="flex w-full gap-1 sm:gap-1.5">
              <For each={row}>
                {(k) => {
                  const isTarget = () =>
                    props.targetCode === k.code ||
                    (props.targetShift === true &&
                      (k.code === "ShiftLeft" || k.code === "ShiftRight"));
                  const isFlashErr = () =>
                    props.flashKey?.code === k.code &&
                    props.flashKey?.ok === false;
                  const isFlashOk = () =>
                    props.flashKey?.code === k.code &&
                    props.flashKey?.ok === true;
                  const label = () =>
                    props.language === "russian" ? k.russian : k.latin;
                  const isHighlighted = () =>
                    highlightSet().has(label().toUpperCase()) ||
                    (k.code === "Space" && highlightSet().has("PROBEL"));
                  const zoneColor = () => FINGER_INFO[k.finger].stripColor;

                  const baseKeyClass = () => {
                    if (deckStyle() === "dark") {
                      return k.isModifier
                        ? "border-slate-700/80 bg-[#181c26] text-slate-400 shadow-[0_2px_0_#05070a]"
                        : "border-slate-700/90 bg-[#1f2431] text-slate-100 shadow-[0_2px_0_#05070a]";
                    }
                    return k.isModifier
                      ? "border-slate-300 bg-[#f1f5f9] text-slate-500 shadow-[0_2px_0_#cbd5e1]"
                      : "border-slate-200 bg-white text-slate-800 shadow-[0_2px_0_#cbd5e1]";
                  };

                  return (
                    <div
                      style={{ flex: `${k.flex ?? 1} 1 0%` }}
                      class={cn(
                        "relative flex flex-col items-center justify-center rounded-lg border font-semibold tracking-tight transition-all duration-75 select-none",
                        keyHeightClass(),
                        k.isModifier ? "text-[9px] sm:text-[10px]" : "",
                        isFlashErr()
                          ? "translate-y-[1px] border-rose-500 bg-rose-600 text-white shadow-md shadow-rose-500/40"
                          : isFlashOk()
                            ? "translate-y-[1px] border-emerald-500 bg-emerald-500 text-white shadow-md shadow-emerald-500/35"
                            : isTarget()
                              ? "border-main bg-main font-black text-bg shadow-md shadow-main/40"
                              : isHighlighted()
                                ? "border-main/65 bg-main/15 font-black text-main"
                                : baseKeyClass(),
                      )}
                    >
                      <span class="truncate px-0.5">{label()}</span>

                      <Show when={k.homeBump}>
                        <span
                          class={cn(
                            "mt-0.5 h-[2px] w-3.5 rounded-full",
                            isTarget() ? "bg-bg" : "bg-main",
                          )}
                        ></span>
                      </Show>

                      <Show
                        when={
                          !k.isModifier &&
                          k.code !== "Space" &&
                          !isTarget() &&
                          !isFlashErr() &&
                          !isFlashOk()
                        }
                      >
                        <span
                          class="absolute top-1 right-1 h-1 w-1 rounded-full opacity-55"
                          style={{ "background-color": zoneColor() }}
                        ></span>
                      </Show>
                    </div>
                  );
                }}
              </For>
            </div>
          )}
        </For>
      </div>
    </div>
  );
}
