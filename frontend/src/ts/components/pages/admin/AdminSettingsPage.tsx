// oxlint-disable react/no-unescaped-entities, solid/prefer-show, typescript/no-explicit-any, typescript/strict-boolean-expressions, curly, dot-notation, no-unnecessary-type-assertion, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-return, typescript/no-unsafe-call, @tanstack/query/exhaustive-deps
import { createQuery } from "@tanstack/solid-query";
import { JSXElement, Show, createSignal, For } from "solid-js";
import { envConfig } from "virtual:env-config";

import Ape from "../../../ape";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { getStoredToken } from "../../../utils/custom-auth";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

const PRESET_COLORS = [
  "#ff5a1f",
  "#3b82f6",
  "#10b981",
  "#8b5cf6",
  "#ec4899",
  "#f59e0b",
];

export function AdminSettingsPage(): JSXElement {
  const [accentColor, setAccentColor] = createSignal("#ff5a1f");
  const [isDark, setIsDark] = createSignal(true);
  const [pwdResult, setPwdResult] = createSignal("");
  const [pwdState, setPwdState] = createSignal<
    "idle" | "loading" | "success" | "error"
  >("idle");

  createQuery(() => ({
    queryKey: ["admin", "theme", "settings"],
    queryFn: async () => {
      const r = await Ape.admin.getThemeSettings();
      if (r.status === 200) {
        const d = r.body.data as { accentColor?: string; isDark?: boolean };
        if (d?.accentColor) setAccentColor(d.accentColor);
        if (d?.isDark !== undefined) setIsDark(d.isDark);
      }
      return null;
    },
  }));

  const saveTheme = async () => {
    try {
      const res = await Ape.admin.updateThemeSettings({
        body: { accentColor: accentColor(), isDark: isDark() },
      });
      if (res.status === 200) {
        document.documentElement.style.setProperty("--main-color", accentColor());
        document.documentElement.style.setProperty(
          "--caret-color",
          accentColor(),
        );
        showSuccessNotification("Rang saqlandi");
      } else {
        showErrorNotification(`Xatolik: ${res.status}`);
      }
    } catch {
      showErrorNotification("Xatolik");
    }
  };

  const changePassword = async (e: Event) => {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement;
    const fd = new FormData(form);
    const cp = fd.get("currentPassword") as string;
    const np = fd.get("newPassword") as string;
    const cf = fd.get("confirmPassword") as string;
    if (np !== cf) {
      setPwdResult("Yangi parollar mos emas");
      setPwdState("error");
      return;
    }
    if (np.length < 8) {
      setPwdResult("Kamida 8 belgi");
      setPwdState("error");
      return;
    }
    setPwdState("loading");
    try {
      const token = getStoredToken();
      const res = await fetch(
        `${envConfig.backendUrl}/auth/admin/change-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ currentPassword: cp, newPassword: np }),
        },
      );
      const json = (await res.json()) as { message: string };
      if (res.ok) {
        setPwdResult("Parol o'zgartirildi");
        setPwdState("success");
        form.reset();
      } else {
        setPwdResult(`Xatolik: ${json.message}`);
        setPwdState("error");
      }
    } catch {
      setPwdResult("Server xatosi");
      setPwdState("error");
    }
  };

  return (
    <AdminLayout active="settings" title="Sozlamalar" wide>
      <div class="grid gap-6 lg:grid-cols-2">
        {/* Theme */}
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
          <h2 class="mb-1 text-base font-black text-text">
            Sayt akkent rangi va tema
          </h2>
          <p class="mb-5 text-xs text-sub">
            Platformaning asosiy urg&apos;u rangini tanlang.
          </p>

          <div class="flex flex-wrap items-center gap-4">
            <input
              aria-label="Asosiy rang"
              type="color"
              value={accentColor()}
              onInput={(e) => setAccentColor(e.currentTarget.value)}
              class="h-12 w-20 cursor-pointer rounded-xl border border-sub/20 bg-transparent p-1"
            />
            <div class="flex flex-wrap gap-2">
              <For each={PRESET_COLORS}>
                {(hex) => (
                  <button
                    aria-label={hex}
                    type="button"
                    onClick={() => setAccentColor(hex)}
                    class={cn(
                      "h-8 w-8 rounded-full border-2 transition-transform hover:scale-110",
                      accentColor().toLowerCase() === hex
                        ? "border-text scale-110"
                        : "border-transparent",
                    )}
                    style={{ "background-color": hex }}
                  ></button>
                )}
              </For>
            </div>
            <div class="ml-auto font-mono text-xs font-bold text-text">
              {accentColor()}
            </div>
          </div>

          <div class="mt-6 flex items-center gap-3">
            <span class="text-xs font-bold text-sub uppercase">Ko&apos;rinish:</span>
            <button
              type="button"
              onClick={() => setIsDark(true)}
              class={cn(
                "rounded-xl px-4 py-2 text-xs font-bold transition-colors",
                isDark()
                  ? "bg-main text-bg shadow-sm"
                  : "border border-sub/15 bg-bg/60 text-sub hover:text-text",
              )}
            >
              Qorong&apos;i (Dark)
            </button>
            <button
              type="button"
              onClick={() => setIsDark(false)}
              class={cn(
                "rounded-xl px-4 py-2 text-xs font-bold transition-colors",
                !isDark()
                  ? "bg-main text-bg shadow-sm"
                  : "border border-sub/15 bg-bg/60 text-sub hover:text-text",
              )}
            >
              Yorug&apos; (Light)
            </button>
          </div>

          <button
            type="button"
            onClick={saveTheme}
            class="mt-6 inline-flex items-center gap-2 rounded-xl bg-main px-5 py-2.5 text-xs font-black text-bg shadow-md shadow-main/20 hover:opacity-90"
          >
            <Fa icon="fa-save" />
            <span>Tema sozlamasini saqlash</span>
          </button>
        </div>

        {/* Password */}
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6">
          <h2 class="mb-1 text-base font-black text-text">
            Admin parolini yangilash
          </h2>
          <p class="mb-5 text-xs text-sub">
            Kamida 8 belgidan iborat mustahkam parol kiriting.
          </p>

          <form onSubmit={changePassword} class="flex flex-col gap-3.5">
            <input
              aria-label="Joriy parol"
              name="currentPassword"
              type="password"
              placeholder="Joriy parol"
              autocomplete="current-password"
              required
              minLength={1}
              class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
            />
            <input
              aria-label="Yangi parol"
              name="newPassword"
              type="password"
              placeholder="Yangi parol (8+ belgi)"
              autocomplete="new-password"
              required
              minLength={8}
              class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
            />
            <input
              aria-label="Yangi parolni takrorlang"
              name="confirmPassword"
              type="password"
              placeholder="Yangi parolni takrorlang"
              autocomplete="new-password"
              required
              minLength={8}
              class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
            />
            <button
              type="submit"
              disabled={pwdState() === "loading"}
              class="mt-1 rounded-xl bg-main px-5 py-3 text-xs font-black text-bg shadow-md shadow-main/20 hover:opacity-90 disabled:opacity-50"
            >
              {pwdState() === "loading"
                ? "Yuborilmoqda..."
                : "Parolni yangilash"}
            </button>
            <Show when={pwdResult()}>
              <p
                class={cn(
                  "text-xs font-bold",
                  pwdState() === "success" ? "text-emerald-500" : "text-error",
                )}
              >
                {pwdResult()}
              </p>
            </Show>
          </form>
        </div>
      </div>
    </AdminLayout>
  );
}
