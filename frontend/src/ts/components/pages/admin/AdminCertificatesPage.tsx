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

export function AdminCertificatesPage(): JSXElement {
  const [subTab, setSubTab] = createSignal<"certs" | "attempts">("certs");
  const [search, setSearch] = createSignal("");
  const [editingId, setEditingId] = createSignal<string | null>(null);
  const [editName, setEditName] = createSignal("");
  const [editTier, setEditTier] = createSignal("");

  const overviewQuery = createQuery(() => ({
    queryKey: ["admin", "certificatesOverview"],
    queryFn: async () => {
      const r = await Ape.admin.getCertificatesOverview();
      if (r.status === 200) return r.body.data;
      return { certificates: [], attempts: [] };
    },
  }));

  const certs = createMemo(() => overviewQuery.data?.certificates ?? []);
  const attempts = createMemo(() => overviewQuery.data?.attempts ?? []);

  const filteredCerts = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return certs();
    return certs().filter(
      (c) =>
        c.id.toLowerCase().includes(q) ||
        c.recipientName.toLowerCase().includes(q) ||
        c.tier.toLowerCase().includes(q),
    );
  });

  const filteredAttempts = createMemo(() => {
    const q = search().trim().toLowerCase();
    if (!q) return attempts();
    return attempts().filter(
      (a) =>
        a.recipientName.toLowerCase().includes(q) ||
        (a.reason ?? "").toLowerCase().includes(q),
    );
  });

  const passRate = createMemo(() => {
    const all = attempts();
    if (all.length === 0) return 0;
    const ok = all.filter((a) => a.passed).length;
    return Math.round((ok / all.length) * 100);
  });

  const saveEdit = async (id: string) => {
    try {
      const res = await Ape.admin.updateCertificate({
        params: { id },
        body: {
          recipientName: editName().trim() || undefined,
          tier: editTier().trim() || undefined,
        },
      });
      if (res.status === 200) {
        showSuccessNotification("Sertifikat yangilandi");
        setEditingId(null);
        void overviewQuery.refetch();
      } else {
        showErrorNotification("Saqlashda xatolik");
      }
    } catch {
      showErrorNotification("Server bilan ulanishda xatolik");
    }
  };

  const removeCert = async (id: string) => {
    if (!window.confirm(`${id} sertifikatini bekor qilib o'chirasizmi?`)) return;
    try {
      const res = await Ape.admin.deleteCertificate({ params: { id } });
      if (res.status === 200) {
        showSuccessNotification("Sertifikat o'chirildi");
        void overviewQuery.refetch();
      } else {
        showErrorNotification("O'chirishda xatolik");
      }
    } catch {
      showErrorNotification("Server bilan ulanishda xatolik");
    }
  };

  return (
    <AdminLayout active="certificates" title="Sertifikatlar & Imtihonlar" wide>
      {/* KPI Overview */}
      <div class="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/25 p-5">
          <div class="text-xs font-bold text-sub uppercase">
            Berilgan Sertifikatlar
          </div>
          <div class="mt-2 text-3xl font-black text-text tabular-nums">
            {certs().length}
          </div>
        </div>
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/25 p-5">
          <div class="text-xs font-bold text-sub uppercase">
            Jami Topshirganlar
          </div>
          <div class="mt-2 text-3xl font-black text-main tabular-nums">
            {attempts().length}
          </div>
        </div>
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/25 p-5">
          <div class="text-xs font-bold text-sub uppercase">O&apos;tish Darajasi</div>
          <div class="mt-2 text-3xl font-black text-emerald-500 tabular-nums">
            {passRate()}%
          </div>
        </div>
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/25 p-5">
          <div class="text-xs font-bold text-sub uppercase">Minimal Talab</div>
          <div class="mt-2 text-xl font-black text-text">
            30+ WPM · 900+ ball
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div class="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div class="inline-flex rounded-xl border border-sub/15 bg-sub-alt/30 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setSubTab("certs")}
            class={cn(
              "rounded-lg px-4 py-2 transition-colors",
              subTab() === "certs"
                ? "bg-main text-bg"
                : "bg-transparent! text-sub hover:text-text!",
            )}
          >
            Sertifikat olganlar ({certs().length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("attempts")}
            class={cn(
              "rounded-lg px-4 py-2 transition-colors",
              subTab() === "attempts"
                ? "bg-main text-bg"
                : "bg-transparent! text-sub hover:text-text!",
            )}
          >
            Imtihon topshirganlar ({attempts().length})
          </button>
        </div>

        <input
          value={search()}
          onInput={(e) => setSearch(e.currentTarget.value)}
          placeholder="Ism, ID yoki sabab bo'yicha qidirish..."
          class="w-full rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-semibold text-text outline-none focus:border-main sm:w-72"
        />
      </div>

      {/* TAB 1: ISSUED CERTIFICATES TABLE */}
      <Show when={subTab() === "certs"}>
        <div class="overflow-x-auto rounded-2xl border border-sub/15 bg-bg shadow-sm">
          <table class="w-full text-left text-xs">
            <thead class="border-b border-sub/15 bg-sub-alt/25 text-[11px] font-black text-sub uppercase">
              <tr>
                <th class="px-4 py-3">Sertifikat ID</th>
                <th class="px-4 py-3">Egasi</th>
                <th class="px-4 py-3">WPM</th>
                <th class="px-4 py-3">Ball (/1000)</th>
                <th class="px-4 py-3">Daraja</th>
                <th class="px-4 py-3">Til</th>
                <th class="px-4 py-3">Sana</th>
                <th class="px-4 py-3 text-right">Boshqaruv</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-sub/10">
              <For
                each={filteredCerts()}
                fallback={
                  <tr>
                    <td colSpan={8} class="p-8 text-center text-sub">
                      Sertifikatlar topilmadi
                    </td>
                  </tr>
                }
              >
                {(c) => (
                  <tr class="hover:bg-sub-alt/15">
                    <td class="px-4 py-3 font-mono font-bold text-main">
                      <a
                        href={`/verify/${c.id}`}
                        target="_blank"
                        rel="noreferrer"
                        class="hover:underline"
                      >
                        {c.id}
                      </a>
                    </td>
                    <td class="px-4 py-3 font-bold text-text">
                      <Show
                        when={editingId() === c.id}
                        fallback={c.recipientName}
                      >
                        <input
                          value={editName()}
                          onInput={(e) => setEditName(e.currentTarget.value)}
                          class="rounded border border-main bg-bg px-2 py-1 text-xs text-text"
                        />
                      </Show>
                    </td>
                    <td class="px-4 py-3 font-black tabular-nums text-text">
                      {Math.round(c.wpm)}
                    </td>
                    <td class="px-4 py-3 font-bold tabular-nums text-emerald-500">
                      {c.score} ({c.acc}%)
                    </td>
                    <td class="px-4 py-3">
                      <Show when={editingId() === c.id} fallback={c.tier}>
                        <input
                          value={editTier()}
                          onInput={(e) => setEditTier(e.currentTarget.value)}
                          class="w-28 rounded border border-main bg-bg px-2 py-1 text-xs text-text"
                        />
                      </Show>
                    </td>
                    <td class="px-4 py-3 uppercase text-sub">{c.language}</td>
                    <td class="px-4 py-3 text-sub">
                      {new Date(c.issuedAt).toLocaleString("uz-UZ")}
                    </td>
                    <td class="px-4 py-3 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        <Show
                          when={editingId() === c.id}
                          fallback={
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(c.id);
                                setEditName(c.recipientName);
                                setEditTier(c.tier);
                              }}
                              class="rounded-lg bg-sub-alt/50 px-2.5 py-1 text-[11px] font-bold text-text hover:bg-main hover:text-bg"
                            >
                              Tahrirlash
                            </button>
                          }
                        >
                          <button
                            type="button"
                            onClick={() => void saveEdit(c.id)}
                            class="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white"
                          >
                            Saqlash
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            class="rounded-lg bg-sub/20 px-2 py-1 text-[11px] text-text"
                          >
                            Bekor
                          </button>
                        </Show>
                        <button
                          type="button"
                          onClick={() => void removeCert(c.id)}
                          class="rounded-lg bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-500 hover:bg-rose-600 hover:text-white"
                        >
                          <Fa icon="fa-trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </Show>

      {/* TAB 2: ALL EXAM ATTEMPTS (PASSED + FAILED) */}
      <Show when={subTab() === "attempts"}>
        <div class="overflow-x-auto rounded-2xl border border-sub/15 bg-bg shadow-sm">
          <table class="w-full text-left text-xs">
            <thead class="border-b border-sub/15 bg-sub-alt/25 text-[11px] font-black text-sub uppercase">
              <tr>
                <th class="px-4 py-3">Nomzod</th>
                <th class="px-4 py-3">Holat</th>
                <th class="px-4 py-3">WPM</th>
                <th class="px-4 py-3">Ball (/1000)</th>
                <th class="px-4 py-3">Til</th>
                <th class="px-4 py-3">Sabab / Sertifikat ID</th>
                <th class="px-4 py-3">Vaqti</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-sub/10">
              <For
                each={filteredAttempts()}
                fallback={
                  <tr>
                    <td colSpan={7} class="p-8 text-center text-sub">
                      Hali imtihon urinishlari qayd etilmagan
                    </td>
                  </tr>
                }
              >
                {(a) => (
                  <tr class="hover:bg-sub-alt/15">
                    <td class="px-4 py-3 font-bold text-text">
                      {a.recipientName}
                    </td>
                    <td class="px-4 py-3">
                      <span
                        class={cn(
                          "rounded-md px-2 py-0.5 text-[10px] font-black uppercase",
                          a.passed
                            ? "bg-emerald-500/15 text-emerald-500"
                            : "bg-rose-500/15 text-rose-500",
                        )}
                      >
                        {a.passed ? "O'tdi" : "Yiqildi"}
                      </span>
                    </td>
                    <td class="px-4 py-3 font-black tabular-nums text-text">
                      {Math.round(a.wpm)}
                    </td>
                    <td class="px-4 py-3 tabular-nums text-sub">
                      {a.score} ({a.acc}%)
                    </td>
                    <td class="px-4 py-3 uppercase text-sub">{a.language}</td>
                    <td class="px-4 py-3 text-sub">
                      {a.certId ? (
                        <a
                          href={`/verify/${a.certId}`}
                          target="_blank"
                          rel="noreferrer"
                          class="font-mono font-bold text-main hover:underline"
                        >
                          {a.certId}
                        </a>
                      ) : (
                        (a.reason ?? "—")
                      )}
                    </td>
                    <td class="px-4 py-3 text-sub">
                      {new Date(a.createdAt).toLocaleString("uz-UZ")}
                    </td>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </Show>
    </AdminLayout>
  );
}
