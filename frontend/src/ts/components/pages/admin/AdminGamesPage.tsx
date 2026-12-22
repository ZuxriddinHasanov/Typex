// oxlint-disable react/no-unescaped-entities, solid/prefer-show, typescript/no-explicit-any, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return
import { createQuery } from "@tanstack/solid-query";
import { For, JSXElement, Show, createMemo, createSignal } from "solid-js";

import Ape from "../../../ape";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

type EditableGame = {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  badge: string;
  isEnabled: boolean;
  sortOrder: number;
};

export function AdminGamesPage(): JSXElement {
  const [editing, setEditing] = createSignal<EditableGame | null>(null);
  const [creating, setCreating] = createSignal(false);
  const [newGame, setNewGame] = createSignal<EditableGame>({
    id: "",
    slug: "",
    title: "",
    subtitle: "",
    badge: "3D",
    isEnabled: true,
    sortOrder: 4,
  });

  const gamesQuery = createQuery(() => ({
    queryKey: ["admin", "gamesOverview"],
    queryFn: async () => {
      const r = await Ape.admin.getGamesOverview();
      if (r.status === 200) return r.body.data;
      return { games: [], scores: [] };
    },
  }));

  const games = createMemo(() => gamesQuery.data?.games ?? []);
  const scores = createMemo(() => gamesQuery.data?.scores ?? []);

  const saveGame = async (g: EditableGame) => {
    try {
      const res = await Ape.admin.upsertGameConfig({ body: g });
      if (res.status === 200) {
        showSuccessNotification("O'yin sozlamalari saqlandi");
        setEditing(null);
        setCreating(false);
        void gamesQuery.refetch();
      } else {
        showErrorNotification("Saqlashda xatolik");
      }
    } catch {
      showErrorNotification("Server bilan ulanishda xatolik");
    }
  };

  const toggleEnabled = async (g: EditableGame) => {
    await saveGame({ ...g, isEnabled: !g.isEnabled });
  };

  const removeGame = async (id: string) => {
    if (!window.confirm(`"${id}" o'yinini o'chirib tashlaysizmi?`)) return;
    try {
      const res = await Ape.admin.deleteGameConfig({ params: { id } });
      if (res.status === 200) {
        showSuccessNotification("O'yin o'chirildi");
        void gamesQuery.refetch();
      } else {
        showErrorNotification("O'chirishda xatolik");
      }
    } catch {
      showErrorNotification("Server xatosi");
    }
  };

  return (
    <AdminLayout active="games" title="3D O'yinlar Boshqaruvi" wide>
      {/* Top Action Strip */}
      <div class="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sub/15 bg-sub-alt/25 p-5">
        <div>
          <h2 class="text-lg font-black text-text">
            Saytdagi 3D O&apos;yinlar ({games().length})
          </h2>
          <p class="mt-0.5 text-xs text-sub">
            O&apos;yin nomlarini tahrirlang, ko&apos;rinadigan/yashirin qiling
            yoki yangi o&apos;yin qo&apos;shing.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreating(!creating())}
          class="inline-flex items-center gap-2 rounded-xl bg-main px-4 py-2.5 text-xs font-black text-bg shadow-md"
        >
          <Fa icon="fa-plus" />
          <span>Yangi O&apos;yin Qo&apos;shish</span>
        </button>
      </div>

      {/* Add New Game Drawer */}
      <Show when={creating()}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const g = newGame();
            if (!g.id.trim() || !g.title.trim()) return;
            void saveGame({ ...g, slug: g.slug.trim() || g.id.trim() });
          }}
          class="mb-6 grid gap-3 rounded-2xl border border-main/30 bg-sub-alt/20 p-5 sm:grid-cols-2 lg:grid-cols-3"
        >
          <input
            required
            placeholder="ID / Slug (masalan: race)"
            value={newGame().id}
            onInput={(e) =>
              setNewGame((p) => ({
                ...p,
                id: e.currentTarget.value,
                slug: e.currentTarget.value,
              }))
            }
            class="rounded-xl border border-sub/20 bg-bg px-3.5 py-2.5 text-xs text-text outline-none focus:border-main"
          />
          <input
            required
            placeholder="O'yin nomi"
            value={newGame().title}
            onInput={(e) =>
              setNewGame((p) => ({ ...p, title: e.currentTarget.value }))
            }
            class="rounded-xl border border-sub/20 bg-bg px-3.5 py-2.5 text-xs text-text outline-none focus:border-main"
          />
          <input
            placeholder="Tavsifi"
            value={newGame().subtitle}
            onInput={(e) =>
              setNewGame((p) => ({ ...p, subtitle: e.currentTarget.value }))
            }
            class="rounded-xl border border-sub/20 bg-bg px-3.5 py-2.5 text-xs text-text outline-none focus:border-main"
          />
          <input
            placeholder="Badge (masalan: 3D Poyga)"
            value={newGame().badge}
            onInput={(e) =>
              setNewGame((p) => ({ ...p, badge: e.currentTarget.value }))
            }
            class="rounded-xl border border-sub/20 bg-bg px-3.5 py-2.5 text-xs text-text outline-none focus:border-main"
          />
          <input
            type="number"
            min="1"
            max="99"
            placeholder="Tartib raqami"
            value={newGame().sortOrder}
            onInput={(e) =>
              setNewGame((p) => ({
                ...p,
                sortOrder: Number(e.currentTarget.value) || 1,
              }))
            }
            class="rounded-xl border border-sub/20 bg-bg px-3.5 py-2.5 text-xs text-text outline-none focus:border-main"
          />
          <button
            type="submit"
            class="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-black text-white"
          >
            Saqlash va Qo&apos;shish
          </button>
        </form>
      </Show>

      {/* Games Config Table */}
      <div class="mb-8 overflow-x-auto rounded-2xl border border-sub/15 bg-bg shadow-sm">
        <table class="w-full text-left text-xs">
          <thead class="border-b border-sub/15 bg-sub-alt/25 text-[11px] font-black text-sub uppercase">
            <tr>
              <th class="px-4 py-3">Tartib</th>
              <th class="px-4 py-3">ID / Slug</th>
              <th class="px-4 py-3">Nomi</th>
              <th class="px-4 py-3">Tavsifi</th>
              <th class="px-4 py-3">Badge</th>
              <th class="px-4 py-3">Holat</th>
              <th class="px-4 py-3 text-right">Boshqaruv</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-sub/10">
            <For each={games()}>
              {(g) => {
                const isEd = () => editing()?.id === g.id;
                return (
                  <tr class="hover:bg-sub-alt/15">
                    <td class="px-4 py-3 font-mono font-bold">
                      <Show when={isEd()} fallback={g.sortOrder}>
                        <input
                          type="number"
                          value={editing()?.sortOrder ?? g.sortOrder}
                          onInput={(e) =>
                            setEditing((p) =>
                              p
                                ? {
                                    ...p,
                                    sortOrder: Number(e.currentTarget.value) || 1,
                                  }
                                : null,
                            )
                          }
                          class="w-16 rounded border border-main bg-bg px-2 py-1 text-xs"
                        />
                      </Show>
                    </td>
                    <td class="px-4 py-3 font-mono font-bold text-main">
                      {g.slug}
                    </td>
                    <td class="px-4 py-3 font-bold text-text">
                      <Show when={isEd()} fallback={g.title}>
                        <input
                          value={editing()?.title ?? g.title}
                          onInput={(e) =>
                            setEditing((p) =>
                              p ? { ...p, title: e.currentTarget.value } : null,
                            )
                          }
                          class="w-full rounded border border-main bg-bg px-2 py-1 text-xs"
                        />
                      </Show>
                    </td>
                    <td class="px-4 py-3 text-sub">
                      <Show when={isEd()} fallback={g.subtitle}>
                        <input
                          value={editing()?.subtitle ?? g.subtitle}
                          onInput={(e) =>
                            setEditing((p) =>
                              p
                                ? { ...p, subtitle: e.currentTarget.value }
                                : null,
                            )
                          }
                          class="w-full rounded border border-main bg-bg px-2 py-1 text-xs"
                        />
                      </Show>
                    </td>
                    <td class="px-4 py-3">
                      <Show when={isEd()} fallback={g.badge}>
                        <input
                          value={editing()?.badge ?? g.badge}
                          onInput={(e) =>
                            setEditing((p) =>
                              p ? { ...p, badge: e.currentTarget.value } : null,
                            )
                          }
                          class="w-28 rounded border border-main bg-bg px-2 py-1 text-xs"
                        />
                      </Show>
                    </td>
                    <td class="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void toggleEnabled(g)}
                        class={cn(
                          "rounded-lg px-3 py-1 text-[11px] font-black",
                          g.isEnabled
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-slate-500/20 text-sub",
                        )}
                      >
                        {g.isEnabled ? "Ko'rinadi" : "Yashirin"}
                      </button>
                    </td>
                    <td class="px-4 py-3 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        <Show
                          when={isEd()}
                          fallback={
                            <button
                              type="button"
                              onClick={() => setEditing({ ...g })}
                              class="rounded-lg bg-sub-alt/50 px-2.5 py-1 text-[11px] font-bold text-text hover:bg-main hover:text-bg"
                            >
                              Tahrirlash
                            </button>
                          }
                        >
                          <button
                            type="button"
                            onClick={() => {
                              const ed = editing();
                              if (ed) void saveGame(ed);
                            }}
                            class="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Saqlash
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            class="rounded-lg bg-sub/20 px-2 py-1 text-[11px]"
                          >
                            Bekor
                          </button>
                        </Show>
                        <button
                          type="button"
                          onClick={() => void removeGame(g.id)}
                          class="rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-500 hover:bg-rose-600 hover:text-white"
                        >
                          <Fa icon="fa-trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }}
            </For>
          </tbody>
        </table>
      </div>

      {/* Live Game Plays Telemetry */}
      <h3 class="mb-3 text-sm font-black text-text">
        Oxirgi O&apos;yin Natijalari ({scores().length})
      </h3>
      <div class="overflow-x-auto rounded-2xl border border-sub/15 bg-bg shadow-sm">
        <table class="w-full text-left text-xs">
          <thead class="border-b border-sub/15 bg-sub-alt/25 text-[11px] font-black text-sub uppercase">
            <tr>
              <th class="px-4 py-3">O&apos;yinchi</th>
              <th class="px-4 py-3">O&apos;yin</th>
              <th class="px-4 py-3">Tezlik (WPM)</th>
              <th class="px-4 py-3">Ball</th>
              <th class="px-4 py-3">Natija</th>
              <th class="px-4 py-3">Sana</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-sub/10">
            <For
              each={scores()}
              fallback={
                <tr>
                  <td colSpan={6} class="p-8 text-center text-sub">
                    Hali o&apos;yin natijalari yozilmagan
                  </td>
                </tr>
              }
            >
              {(s) => (
                <tr class="hover:bg-sub-alt/15">
                  <td class="px-4 py-3 font-bold text-text">{s.playerName}</td>
                  <td class="px-4 py-3 font-mono font-bold text-main uppercase">
                    {s.gameId}
                  </td>
                  <td class="px-4 py-3 font-black tabular-nums">
                    {Math.round(s.wpm)}
                  </td>
                  <td class="px-4 py-3 tabular-nums text-sub">{s.score}</td>
                  <td class="px-4 py-3">
                    <span
                      class={cn(
                        "rounded px-2 py-0.5 text-[10px] font-black",
                        s.won
                          ? "bg-emerald-500/15 text-emerald-500"
                          : "bg-slate-500/15 text-sub",
                      )}
                    >
                      {s.rankOrStage ?? (s.won ? "G'alaba" : "Yutqazdi")}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-sub">
                    {new Date(s.createdAt).toLocaleString("uz-UZ")}
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </AdminLayout>
  );
}
