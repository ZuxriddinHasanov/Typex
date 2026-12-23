// oxlint-disable react/no-unescaped-entities, solid/prefer-show, typescript/no-explicit-any, typescript/strict-boolean-expressions, curly, dot-notation, no-unnecessary-type-assertion, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-argument
import { createForm } from "@tanstack/solid-form";
import { createQuery } from "@tanstack/solid-query";
import { JSXElement, Show, createSignal, For, createEffect } from "solid-js";

import Ape from "../../../ape";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

export function AdminNotificationsPage(): JSXElement {
  const [sendAll, setSendAll] = createSignal(false);
  const [result, setResult] = createSignal("");
  const [history, setHistory] = createSignal<any[]>([]);

  const notifQuery = createQuery(() => ({
    queryKey: ["admin", "notifications"],
    queryFn: async () => {
      const r = await Ape.admin.getNotifications();
      return r.status === 200 ? ((r.body.data as any) ?? []) : [];
    },
  }));

  createEffect(() => {
    const d = notifQuery.data;
    if (d !== undefined && Array.isArray(d)) setHistory(d);
  });

  const form = createForm(() => ({
    defaultValues: { uid: "", subject: "", body: "" },
    onSubmit: async ({ value }) => {
      try {
        const uid = sendAll() ? "*" : value.uid;
        const res = await Ape.admin.sendNotification({
          body: { uid, subject: value.subject, body: value.body },
        });
        if (res.status === 200) {
          setResult(sendAll() ? "Barchaga yuborildi" : "Yuborildi");
          showSuccessNotification("Bildirishnoma yuborildi");
          void notifQuery.refetch();
        } else {
          showErrorNotification(`Xatolik: ${res.status}`);
        }
      } catch {
        showErrorNotification("Xatolik");
      }
    },
  }));

  return (
    <AdminLayout active="notifications" title="Bildirishnomalar" wide>
      <div class="grid gap-6 lg:grid-cols-12">
        {/* Send form */}
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6 lg:col-span-5">
          <h2 class="mb-1 text-base font-black text-text">
            Yangi bildirishnoma yuborish
          </h2>
          <p class="mb-5 text-xs text-sub">
            Muayyan foydalanuvchiga yoki butun platformaga e&apos;lon yo&apos;llang.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void form.handleSubmit();
            }}
            class="flex flex-col gap-4"
          >
            <div class="grid grid-cols-2 gap-1.5 rounded-xl border border-sub/15 bg-bg/60 p-1">
              <button
                type="button"
                class={cn(
                  "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all",
                  !sendAll()
                    ? "bg-main text-bg shadow-sm"
                    : "bg-transparent! text-sub hover:text-text!",
                )}
                onClick={() => setSendAll(false)}
              >
                <Fa icon="fa-user" />
                <span>Shaxsiy xabar</span>
              </button>
              <button
                type="button"
                class={cn(
                  "flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition-all",
                  sendAll()
                    ? "bg-main text-bg shadow-sm"
                    : "bg-transparent! text-sub hover:text-text!",
                )}
                onClick={() => setSendAll(true)}
              >
                <Fa icon="fa-bullhorn" />
                <span>Umumiy e&apos;lon</span>
              </button>
            </div>

            <Show
              when={!sendAll()}
              fallback={
                <div class="rounded-xl border border-main/25 bg-main/10 px-4 py-3 text-xs font-semibold text-main">
                  <Fa icon="fa-info-circle" class="mr-1.5" />
                  Xabar barcha foydalanuvchilar pochta qutisiga yuboriladi.
                </div>
              }
            >
              <form.Field name="uid">
                {(f) => (
                  <input
                    aria-label="Foydalanuvchi UID"
                    value={f().state.value}
                    onInput={(e) => f().handleChange(e.currentTarget.value)}
                    placeholder="Foydalanuvchi UID..."
                    class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                  />
                )}
              </form.Field>
            </Show>

            <form.Field name="subject">
              {(f) => (
                <input
                  aria-label="Mavzu"
                  value={f().state.value}
                  onInput={(e) => f().handleChange(e.currentTarget.value)}
                  placeholder="Xabar sarlavhasi (Mavzu)..."
                  class="w-full rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
                />
              )}
            </form.Field>
            <form.Field name="body">
              {(f) => (
                <textarea
                  value={f().state.value}
                  onInput={(e) => f().handleChange(e.currentTarget.value)}
                  placeholder="Xabar matni..."
                  rows={5}
                  class="w-full resize-none rounded-xl border border-sub/15 bg-bg/70 p-3.5 text-sm text-text outline-none focus:border-main"
                ></textarea>
              )}
            </form.Field>

            <button
              type="submit"
              class="rounded-xl bg-main px-5 py-3 text-xs font-black text-bg shadow-md shadow-main/20 transition-opacity hover:opacity-90"
            >
              {sendAll() ? "Barchaga yuborish" : "Xabarni yuborish"}
            </button>
            <Show when={result()}>
              <p class="text-xs font-semibold text-main">{result()}</p>
            </Show>
          </form>
        </div>

        {/* History */}
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-6 lg:col-span-7">
          <div class="mb-4 flex items-center justify-between">
            <div>
              <h2 class="text-base font-black text-text">
                Yuborilgan xabarlar tarixi
              </h2>
              <p class="text-xs text-sub">Jami {history().length} ta yozuv</p>
            </div>
            <button
              type="button"
              onClick={() => void notifQuery.refetch()}
              class="inline-flex items-center gap-1.5 rounded-xl border border-sub/15 bg-bg/70 px-3.5 py-2 text-xs font-bold text-sub hover:border-main/30 hover:text-text"
            >
              <Fa icon="fa-sync" />
              <span>Yangilash</span>
            </button>
          </div>
          <Show
            when={history().length > 0}
            fallback={
              <p class="py-12 text-center text-xs text-sub">
                Hali bildirishnomalar yo&apos;q
              </p>
            }
          >
            <div class="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
              <For each={history()}>
                {(n: any) => (
                  <div class="rounded-xl border border-sub/10 bg-bg/65 p-4 text-xs">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="font-bold text-text">{n.subject}</span>
                      <span class="text-[11px] text-sub">
                        {new Date(n.timestamp).toLocaleString()}
                      </span>
                    </div>
                    <p class="mt-1.5 leading-relaxed text-sub">
                      {n.body?.slice(0, 180) ?? ""}
                      {n.body?.length > 180 ? "..." : ""}
                    </p>
                    <div class="mt-2 inline-block rounded bg-sub/10 px-2 py-0.5 font-mono text-[10px] text-sub">
                      Qabul qiluvchi: {n.uid === "*" ? "Barcha foydalanuvchilar (*)" : (n.uid ?? "").slice(0, 18)}
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
    </AdminLayout>
  );
}
