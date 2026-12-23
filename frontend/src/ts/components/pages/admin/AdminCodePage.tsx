// oxlint-disable solid/prefer-show
import { createQuery } from "@tanstack/solid-query";
import { For, JSXElement, Show, createMemo, createSignal } from "solid-js";

import Ape from "../../../ape";
import {
  CODE_LANGUAGES,
  type CodeDifficulty,
} from "../../../constants/code-snippets";
import { queryClient } from "../../../queries";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

type EditableSnippet = {
  id: string;
  language: string;
  title: string;
  filename: string;
  difficulty: CodeDifficulty;
  description: string;
  code: string;
  isEnabled: boolean;
};

const EMPTY_SNIPPET = (): EditableSnippet => ({
  id: `custom_${Date.now()}`,
  language: "html",
  title: "",
  filename: "exercise.html",
  difficulty: "beginner",
  description: "",
  code: "",
  isEnabled: true,
});

export function AdminCodePage(): JSXElement {
  const [creating, setCreating] = createSignal(false);
  const [editing, setEditing] = createSignal<EditableSnippet | null>(null);
  const [draft, setDraft] = createSignal<EditableSnippet>(EMPTY_SNIPPET());
  const [savingLangs, setSavingLangs] = createSignal(false);
  const [savingSnippet, setSavingSnippet] = createSignal(false);

  const patchForm = <K extends keyof EditableSnippet>(
    key: K,
    val: EditableSnippet[K],
  ): void => {
    const cur = editing();
    if (cur !== null) {
      setEditing({ ...cur, [key]: val });
    } else {
      setDraft({ ...draft(), [key]: val });
    }
  };

  const codeQuery = createQuery(() => ({
    queryKey: ["admin", "codeOverview"],
    queryFn: async () => {
      const res = await Ape.admin.getCodeOverview();
      if (res.status === 200) return res.body.data;
      return { disabledLanguages: [] as string[], customSnippets: [], scores: [] };
    },
  }));

  const disabledSet = createMemo(
    () => new Set(codeQuery.data?.disabledLanguages ?? []),
  );
  const snippets = createMemo(() => codeQuery.data?.customSnippets ?? []);
  const scores = createMemo(() => codeQuery.data?.scores ?? []);

  const avgWpm = createMemo(() => {
    const list = scores();
    if (list.length === 0) return 0;
    return Math.round(list.reduce((s, r) => s + r.wpm, 0) / list.length);
  });

  const topLang = createMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of scores()) {
      counts[r.language] = (counts[r.language] ?? 0) + 1;
    }
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    return sorted[0]?.[0]?.toUpperCase() ?? "HTML";
  });

  const toggleLanguage = async (langId: string): Promise<void> => {
    setSavingLangs(true);
    try {
      const next = new Set(disabledSet());
      if (next.has(langId)) next.delete(langId);
      else next.add(langId);
      const res = await Ape.admin.updateCodeLanguages({
        body: { disabledLanguages: Array.from(next) },
      });
      if (res.status === 200) {
        showSuccessNotification("Til holati yangilandi");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["admin", "codeOverview"] }),
          queryClient.invalidateQueries({ queryKey: ["public", "codeConfig"] }),
        ]);
      } else {
        showErrorNotification("Saqlashda xatolik");
      }
    } catch {
      showErrorNotification("Server bilan bog'lanib bo'lmadi");
    } finally {
      setSavingLangs(false);
    }
  };

  const saveSnippet = async (s: EditableSnippet): Promise<void> => {
    setSavingSnippet(true);
    try {
      const res = await Ape.admin.upsertCodeSnippet({ body: s });
      if (res.status === 200) {
        showSuccessNotification("Kod mashqi saqlandi");
        setCreating(false);
        setEditing(null);
        setDraft(EMPTY_SNIPPET());
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["admin", "codeOverview"] }),
          queryClient.invalidateQueries({ queryKey: ["public", "codeConfig"] }),
        ]);
      } else {
        showErrorNotification("Saqlashda xatolik (kod kamida 10 belgi bo'lsin)");
      }
    } catch {
      showErrorNotification("Server bilan bog'lanib bo'lmadi");
    } finally {
      setSavingSnippet(false);
    }
  };

  const removeSnippet = async (id: string): Promise<void> => {
    if (!window.confirm("Ushbu maxsus kod mashqini o'chirasizmi?")) return;
    try {
      const res = await Ape.admin.deleteCodeSnippet({ params: { id } });
      if (res.status === 200) {
        showSuccessNotification("Kod mashqi o'chirildi");
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["admin", "codeOverview"] }),
          queryClient.invalidateQueries({ queryKey: ["public", "codeConfig"] }),
        ]);
      } else {
        showErrorNotification("O'chirishda xatolik");
      }
    } catch {
      showErrorNotification("Server xatosi");
    }
  };

  return (
    <AdminLayout active="code" title="Code Typing Boshqaruvi" wide>
      <div class="flex flex-col gap-6">
        {/* KPI & Quick Actions Header */}
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sub/20 bg-sub-alt p-5">
          <div>
            <h2 class="text-lg font-black text-text flex items-center gap-2">
              <Fa icon="fa-code" class="text-main" />
              <span>Dasturchilar Kod Yozish Studiyasi</span>
            </h2>
            <p class="mt-0.5 text-xs text-sub">
              Saytdagi 12 ta dasturlash tilini yoqib-o&apos;chiring, maxsus HTML/CSS/JS mashqlar qo&apos;shing va natijalarni kuzating.
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5">
            <a
              href="/code"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-2 rounded-xl border border-sub/25 bg-bg px-4 py-2 text-xs font-bold text-text hover:border-main hover:text-main"
            >
              <span>Saytda ko&apos;rish</span>
              <Fa icon="fa-external-link-alt" />
            </a>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setDraft(EMPTY_SNIPPET());
                setCreating(!creating());
              }}
              class="inline-flex items-center gap-2 rounded-xl bg-main! text-bg! px-4 py-2 text-xs font-black hover:opacity-90"
            >
              <Fa icon="fa-plus" />
              <span>Yangi Mashq Qo&apos;shish</span>
            </button>
          </div>
        </div>

        {/* Summary Stats */}
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div class="rounded-2xl border border-sub/20 bg-sub-alt p-4">
            <div class="text-xs font-semibold text-sub">
              Jami yakunlangan mashqlar
            </div>
            <div class="mt-1 text-2xl font-black font-mono text-text">
              {scores().length}
            </div>
          </div>
          <div class="rounded-2xl border border-sub/20 bg-sub-alt p-4">
            <div class="text-xs font-semibold text-sub">
              O&apos;rtacha kod tezligi
            </div>
            <div class="mt-1 text-2xl font-black font-mono text-main">
              {avgWpm()} WPM
            </div>
          </div>
          <div class="rounded-2xl border border-sub/20 bg-sub-alt p-4">
            <div class="text-xs font-semibold text-sub">
              Eng ommabop til
            </div>
            <div class="mt-1 text-2xl font-black font-mono text-emerald-500">
              {topLang()}
            </div>
          </div>
        </div>

        {/* Create / Edit Snippet Form */}
        <Show when={creating() || editing() !== null}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cur = editing() ?? draft();
              if (!cur.title.trim() || cur.code.trim().length < 10) {
                showErrorNotification("Sarlavha va kamida 10 belgili kod kiriting");
                return;
              }
              void saveSnippet(cur);
            }}
            class="rounded-2xl border border-main/40 bg-sub-alt p-5 flex flex-col gap-4"
          >
            <div class="flex items-center justify-between border-b border-sub/15 pb-3">
              <h3 class="text-sm font-black text-text">
                {editing() !== null
                  ? "Maxsus mashqni tahrirlash"
                  : "Yangi maxsus kod mashqi qo'shish"}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setCreating(false);
                  setEditing(null);
                }}
                class="text-xs font-bold bg-transparent! text-sub hover:text-text"
              >
                Bekor qilish
              </button>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <label class="flex flex-col gap-1">
                <span class="text-xs font-bold text-sub">Til</span>
                <select
                  class="rounded-xl bg-bg border border-sub/25 px-3 py-2 text-sm text-text"
                  value={(editing() ?? draft()).language}
                  onChange={(e) =>
                    patchForm("language", e.currentTarget.value)
                  }
                >
                  <For each={CODE_LANGUAGES}>
                    {(l) => <option value={l.id}>{l.name}</option>}
                  </For>
                </select>
              </label>

              <label class="flex flex-col gap-1">
                <span class="text-xs font-bold text-sub">Sarlavha</span>
                <input
                  type="text"
                  required
                  class="rounded-xl bg-bg border border-sub/25 px-3 py-2 text-sm text-text"
                  value={(editing() ?? draft()).title}
                  onInput={(e) => patchForm("title", e.currentTarget.value)}
                  placeholder="Masalan: Flexbox Navbar"
                />
              </label>

              <label class="flex flex-col gap-1">
                <span class="text-xs font-bold text-sub">Fayl nomi</span>
                <input
                  type="text"
                  required
                  class="rounded-xl bg-bg border border-sub/25 px-3 py-2 text-sm font-mono text-text"
                  value={(editing() ?? draft()).filename}
                  onInput={(e) =>
                    patchForm("filename", e.currentTarget.value)
                  }
                  placeholder="navbar.html"
                />
              </label>

              <label class="flex flex-col gap-1">
                <span class="text-xs font-bold text-sub">Qiyinlik</span>
                <select
                  class="rounded-xl bg-bg border border-sub/25 px-3 py-2 text-sm text-text"
                  value={(editing() ?? draft()).difficulty}
                  onChange={(e) =>
                    patchForm(
                      "difficulty",
                      e.currentTarget.value as CodeDifficulty,
                    )
                  }
                >
                  <option value="beginner">Boshlang&apos;ich</option>
                  <option value="intermediate">O&apos;rta</option>
                  <option value="advanced">Murakkab</option>
                </select>
              </label>
            </div>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-bold text-sub">Qisqa izoh</span>
              <input
                type="text"
                class="rounded-xl bg-bg border border-sub/25 px-3 py-2 text-sm text-text"
                value={(editing() ?? draft()).description}
                onInput={(e) =>
                  patchForm("description", e.currentTarget.value)
                }
                placeholder="Foydalanuvchi nimani mashq qiladi..."
              />
            </label>

            <label class="flex flex-col gap-1">
              <span class="text-xs font-bold text-sub">Kod matni</span>
              <textarea
                rows={7}
                required
                class="rounded-xl bg-[#0d1117] border border-sub/25 px-3.5 py-2.5 text-sm font-mono text-[#e6edf3] outline-none focus:border-main resize-y"
                value={(editing() ?? draft()).code}
                onInput={(e) => patchForm("code", e.currentTarget.value)}
                placeholder="<div class=&quot;card&quot;>...</div>"
              ></textarea>
            </label>

            <div class="flex justify-end">
              <button
                type="submit"
                disabled={savingSnippet()}
                class="inline-flex items-center gap-2 rounded-xl bg-main! text-bg! px-5 py-2 text-xs font-black hover:opacity-90"
              >
                <Fa icon="fa-save" />
                <span>
                  {savingSnippet() ? "Saqlanmoqda..." : "Mashqni Saqlash"}
                </span>
              </button>
            </div>
          </form>
        </Show>

        {/* Languages Toggle Grid */}
        <div class="rounded-2xl border border-sub/20 bg-sub-alt p-5 flex flex-col gap-4">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-black text-text">
              Dasturlash tillarini yoqish / o&apos;chirish (12 ta til)
            </h3>
            <span class="text-xs text-sub">
              O&apos;chirilgan til saytdagi `/code` ro&apos;yxatidan yashiriladi
            </span>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <For each={CODE_LANGUAGES}>
              {(lang) => {
                const enabled = () => !disabledSet().has(lang.id);
                return (
                  <button
                    type="button"
                    disabled={savingLangs()}
                    onClick={() => void toggleLanguage(lang.id)}
                    class={cn(
                      "flex items-center justify-between rounded-xl border p-3 text-left transition-all",
                      enabled()
                        ? "bg-bg! border-sub/25 hover:border-main"
                        : "bg-bg/40! border-sub/15 opacity-55",
                    )}
                  >
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span
                        class="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{
                          "background-color": `${lang.accent}22`,
                          color: lang.accent,
                        }}
                      >
                        <Fa
                          variant={lang.icon.variant}
                          icon={lang.icon.icon as never}
                        />
                      </span>
                      <div class="truncate">
                        <div class="text-xs font-bold text-text truncate">
                          {lang.name}
                        </div>
                        <div class="text-[10px] text-sub">
                          {enabled() ? "Yoqilgan" : "Yashirin"}
                        </div>
                      </div>
                    </div>

                    <span
                      class={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-extrabold",
                        enabled()
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-sub/15 text-sub",
                      )}
                    >
                      {enabled() ? "ON" : "OFF"}
                    </span>
                  </button>
                );
              }}
            </For>
          </div>
        </div>

        {/* Custom Snippets List */}
        <div class="rounded-2xl border border-sub/20 bg-sub-alt p-5 flex flex-col gap-3">
          <h3 class="text-sm font-black text-text">
            Admin qo&apos;shgan maxsus kod mashqlari ({snippets().length})
          </h3>

          <Show
            when={snippets().length > 0}
            fallback={
              <div class="rounded-xl border border-dashed border-sub/25 bg-bg/40 p-5 text-center text-xs text-sub">
                Hali maxsus mashq qo&apos;shilmagan. &quot;Yangi Mashq Qo&apos;shish&quot; tugmasini bosib qo&apos;shishingiz mumkin (36+ tayyor mashq saytda doimiy ishlaydi).
              </div>
            }
          >
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <For each={snippets()}>
                {(snip) => (
                  <div class="rounded-xl border border-sub/20 bg-bg p-4 flex items-center justify-between gap-3">
                    <div class="min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="rounded bg-main/15 px-2 py-0.5 text-[10px] font-black uppercase text-main">
                          {snip.language}
                        </span>
                        <span class="text-xs font-mono text-sub truncate">
                          {snip.filename}
                        </span>
                      </div>
                      <div class="mt-1 text-sm font-bold text-text truncate">
                        {snip.title}
                      </div>
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setCreating(false);
                          setEditing({ ...snip });
                        }}
                        class="rounded-lg bg-transparent! border border-sub/25 px-2.5 py-1.5 text-xs text-text hover:border-main"
                      >
                        <Fa icon="fa-edit" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeSnippet(snip.id)}
                        class="rounded-lg bg-transparent! border border-error/30 px-2.5 py-1.5 text-xs text-error hover:bg-error/10!"
                      >
                        <Fa icon="fa-trash-alt" />
                      </button>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>

        {/* Recent Code Typing Telemetry Scores */}
        <div class="rounded-2xl border border-sub/20 bg-sub-alt p-5 flex flex-col gap-3">
          <h3 class="text-sm font-black text-text">
            So&apos;nggi kod yozish natijalari ({scores().length})
          </h3>

          <Show
            when={scores().length > 0}
            fallback={
              <div class="rounded-xl border border-dashed border-sub/25 bg-bg/40 p-5 text-center text-xs text-sub">
                Hali foydalanuvchilar kod yozish testini yakunlamagan.
              </div>
            }
          >
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs">
                <thead>
                  <tr class="border-b border-sub/20 text-sub">
                    <th class="py-2 pr-3 font-bold">Foydalanuvchi</th>
                    <th class="py-2 pr-3 font-bold">Til</th>
                    <th class="py-2 pr-3 font-bold">Mashq</th>
                    <th class="py-2 pr-3 font-bold">WPM</th>
                    <th class="py-2 pr-3 font-bold">CPM</th>
                    <th class="py-2 pr-3 font-bold">Aniqlik</th>
                    <th class="py-2 font-bold">Vaqt</th>
                  </tr>
                </thead>
                <tbody>
                  <For each={scores().slice(0, 30)}>
                    {(s) => (
                      <tr class="border-b border-sub/10">
                        <td class="py-2.5 pr-3 font-bold text-text">
                          {s.playerName}
                        </td>
                        <td class="py-2.5 pr-3 uppercase font-mono text-main font-bold">
                          {s.language}
                        </td>
                        <td class="py-2.5 pr-3 text-sub">{s.snippetTitle}</td>
                        <td class="py-2.5 pr-3 font-mono font-bold text-text">
                          {s.wpm}
                        </td>
                        <td class="py-2.5 pr-3 font-mono text-sub">{s.cpm}</td>
                        <td class="py-2.5 pr-3 font-mono font-bold text-emerald-500">
                          {s.acc}%
                        </td>
                        <td class="py-2.5 font-mono text-sub">
                          {(s.timeMs / 1000).toFixed(1)}s
                        </td>
                      </tr>
                    )}
                  </For>
                </tbody>
              </table>
            </div>
          </Show>
        </div>
      </div>
    </AdminLayout>
  );
}
