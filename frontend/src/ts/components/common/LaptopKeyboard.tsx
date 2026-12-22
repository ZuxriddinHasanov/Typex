// oxlint-disable react/no-unknown-property
import { For, JSXElement, Show, createSignal } from "solid-js";

import {
  type AcademyLanguage,
  FINGER_INFO,
  type FingerId,
  KEYBOARD_ROWS,
} from "../../constants/academy-lessons";
import { cn } from "../../utils/cn";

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
  const [deckStyle, setDeckStyle] = createSignal<"dark" | "silver">("dark");

  const keyHeightClass = () => {
    if (props.size === "sm") return "h-8 sm:h-9 text-[10px] sm:text-[11px]";
    if (props.size === "lg") return "h-11 sm:h-13 text-xs sm:text-sm";
    return "h-9 sm:h-11 text-[11px] sm:text-xs";
  };

  const highlightSet = () =>
    new Set((props.highlightKeys ?? []).map((k) => k.toUpperCase()));

  return (
    <div
      class={cn(
        "relative w-full rounded-[26px] border p-3 transition-colors sm:p-4",
        deckStyle() === "dark"
          ? "border-slate-700/90 bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 text-slate-100 shadow-[0_24px_60px_rgba(15,23,42,0.38)]"
          : "border-slate-300 bg-gradient-to-b from-slate-200 via-slate-200 to-slate-300 text-slate-800 shadow-[0_20px_50px_rgba(15,23,42,0.14)]",
      )}
    >
      {/* Top Laptop Hinge & Finger Status Bar */}
      <div
        class={cn(
          "mb-3 flex flex-wrap items-center justify-between gap-3 border-b pb-2.5",
          deckStyle() === "dark" ? "border-white/10" : "border-slate-400/30",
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
                    : "bg-slate-800/10 text-slate-700",
                )}
              >
                <span class="h-2 w-2 rounded-full bg-cyan-400 shadow-[0_0_8px_#22d3ee]"></span>
                Noutbuk Standart Klaviaturasi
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
                    <span class="rounded-md border border-indigo-400/40 bg-indigo-500/20 px-2 py-0.5 text-[11px] font-black text-indigo-300">
                      + Shift
                    </span>
                  </Show>
                  <Show when={props.targetChar !== undefined && props.targetChar !== null}>
                    <span
                      class={cn(
                        "text-xs font-semibold",
                        deckStyle() === "dark" ? "text-slate-300" : "text-slate-700",
                      )}
                    >
                      Tugma:{" "}
                      <kbd
                        class={cn(
                          "rounded-md border px-2 py-0.5 font-mono text-xs font-black",
                          deckStyle() === "dark"
                            ? "border-slate-600 bg-slate-800 text-cyan-300"
                            : "border-slate-400 bg-white text-indigo-600",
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

          {/* Laptop chassis color toggle */}
          <div
            class={cn(
              "inline-flex rounded-lg p-0.5 text-[10px] font-bold",
              deckStyle() === "dark"
                ? "border border-white/10 bg-black/30"
                : "border border-slate-400/30 bg-white/60",
            )}
          >
            <button
              type="button"
              onClick={() => setDeckStyle("dark")}
              class={cn(
                "rounded-md px-2 py-1 transition-colors",
                deckStyle() === "dark"
                  ? "bg-indigo-500 text-white"
                  : "bg-transparent! text-slate-600 hover:text-slate-900",
              )}
            >
              Space Gray
            </button>
            <button
              type="button"
              onClick={() => setDeckStyle("silver")}
              class={cn(
                "rounded-md px-2 py-1 transition-colors",
                deckStyle() === "silver"
                  ? "bg-slate-800 text-white"
                  : "bg-transparent! text-slate-300 hover:text-white",
              )}
            >
              Silver
            </button>
          </div>
        </div>
      </div>

      {/* Recessed Laptop Keybed Well */}
      <div
        class={cn(
          "flex flex-col gap-1.5 rounded-2xl border p-2 sm:p-2.5",
          deckStyle() === "dark"
            ? "border-black/80 bg-[#0b0e14] shadow-inner"
            : "border-slate-400/50 bg-slate-300/70 shadow-inner",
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
                      ? "border-slate-400/70 bg-slate-200 text-slate-600 shadow-[0_2px_0_#94a3b8]"
                      : "border-slate-300 bg-white text-slate-800 shadow-[0_2px_0_#94a3b8]";
                  };

                  return (
                    <div
                      style={{ flex: `${k.flex ?? 1} 1 0%` }}
                      class={cn(
                        "relative flex flex-col items-center justify-center rounded-lg border font-semibold tracking-tight transition-all duration-75 select-none",
                        keyHeightClass(),
                        k.isModifier ? "text-[9px] sm:text-[10px]" : "",
                        isFlashErr()
                          ? "translate-y-[1px] border-rose-400 bg-rose-600 text-white shadow-[0_0_16px_rgba(244,63,94,0.85)]"
                          : isFlashOk()
                            ? "translate-y-[1px] border-emerald-400 bg-emerald-500 text-white shadow-[0_0_14px_rgba(16,185,129,0.75)]"
                            : isTarget()
                              ? "border-cyan-300 bg-gradient-to-b from-cyan-400 to-indigo-600 font-black text-white shadow-[0_0_18px_rgba(34,211,238,0.6)]"
                              : isHighlighted()
                                ? "border-indigo-400/70 bg-indigo-500/25 font-black text-cyan-200"
                                : baseKeyClass(),
                      )}
                    >
                      <span class="truncate px-0.5">{label()}</span>

                      {/* Tactile Home Row Ridge Bumps on F / J */}
                      <Show when={k.homeBump}>
                        <span
                          class={cn(
                            "mt-0.5 h-[2px] w-3.5 rounded-full",
                            isTarget() ? "bg-white" : "bg-cyan-400/80",
                          )}
                        ></span>
                      </Show>

                      {/* Minimal Finger Zone Micro-Dot */}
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

      {/* Subtle Laptop Trackpad Accent Notch */}
      <div class="mt-2.5 flex justify-center">
        <div
          class={cn(
            "h-1.5 w-24 rounded-full",
            deckStyle() === "dark" ? "bg-slate-700/70" : "bg-slate-400/50",
          )}
        ></div>
      </div>
    </div>
  );
}
