// oxlint-disable react/no-unescaped-entities, solid/prefer-show, typescript/no-explicit-any, typescript/strict-boolean-expressions, curly, dot-notation, no-unnecessary-type-assertion, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-argument
import { JSXElement, Show, createSignal } from "solid-js";

import Ape from "../../../ape";
import { showErrorNotification } from "../../../states/notifications";
import { Fa } from "../../common/Fa";
import { AdminLayout } from "./AdminLayout";

type PlatformSummary = {
  totalUsers: number;
  totalTestsCompleted: number;
  totalTimeTyping: number;
  activeUsersLast24h: number;
  retention: { day1: number; day7: number; day30: number } | null;
  topWpm: number;
};

export function AdminAIPage(): JSXElement {
  const [result, setResult] = createSignal<PlatformSummary | null>(null);
  const [loading, setLoading] = createSignal(false);

  const run = async () => {
    setLoading(true);
    setResult(null);
    try {
      const [analyticsRes, retentionRes, topUsersRes] = await Promise.all([
        Ape.admin.getAnalytics(),
        Ape.admin.getRetention(),
        Ape.admin.getTopUsers(),
      ]);
      if (analyticsRes.status !== 200) {
        showErrorNotification("Tahlil xatosi");
        return;
      }
      const a = analyticsRes.body.data as any;
      const ret =
        retentionRes.status === 200 ? (retentionRes.body.data as any) : null;
      const top =
        topUsersRes.status === 200 ? (topUsersRes.body.data as any[]) : [];
      setResult({
        totalUsers: a?.totalUsers ?? 0,
        totalTestsCompleted: a?.totalTestsCompleted ?? 0,
        totalTimeTyping: a?.totalTimeTyping ?? 0,
        activeUsersLast24h: a?.activeUsersLast24h ?? 0,
        retention: ret,
        topWpm: top?.[0]?.wpm ?? 0,
      });
    } catch {
      showErrorNotification("Server xatosi");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AdminLayout active="ai" title="AI tahlil" wide>
      <div class="rounded-2xl border border-sub/15 bg-sub-alt/25 p-6 sm:p-8">
        <div class="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div class="flex items-start gap-4">
            <div class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-main/15 text-xl text-main">
              <Fa icon="fa-brain" />
            </div>
            <div>
              <h2 class="text-lg font-black text-text">
                Tezkor Platforma Auditi
              </h2>
              <p class="mt-1 max-w-xl text-xs text-sub">
                Foydalanuvchilar faolligi, qaytish ko&apos;rsatkichlari va rekord
                tezliklar bo&apos;yicha yig&apos;ma tahlil hisobotini yarating.
              </p>
            </div>
          </div>
          <button
            aria-label="Tahlilni ishga tushirish"
            type="button"
            onClick={run}
            disabled={loading()}
            class="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-main px-5 py-3 text-xs font-black text-bg shadow-md shadow-main/20 transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Fa icon={loading() ? "fa-circle-notch" : "fa-bolt"} class={loading() ? "animate-spin" : ""} />
            <span>{loading() ? "Hisoblanmoqda..." : "Hisobot yaratish"}</span>
          </button>
        </div>

        <Show when={result() !== null}>
          <div class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div class="rounded-2xl border border-sub/15 bg-bg/70 p-5">
              <span class="text-[11px] font-bold text-sub uppercase">
                Foydalanuvchilar
              </span>
              <div class="mt-2 text-3xl font-black text-text tabular-nums">
                {result()?.totalUsers ?? 0}
              </div>
            </div>
            <div class="rounded-2xl border border-sub/15 bg-bg/70 p-5">
              <span class="text-[11px] font-bold text-sub uppercase">
                Yakunlangan testlar
              </span>
              <div class="mt-2 text-3xl font-black text-text tabular-nums">
                {result()?.totalTestsCompleted ?? 0}
              </div>
            </div>
            <div class="rounded-2xl border border-sub/15 bg-bg/70 p-5">
              <span class="text-[11px] font-bold text-sub uppercase">
                24 soatlik faollar
              </span>
              <div class="mt-2 text-3xl font-black text-text tabular-nums">
                {result()?.activeUsersLast24h ?? 0}
              </div>
            </div>
            <div class="rounded-2xl border border-sub/15 bg-bg/70 p-5">
              <span class="text-[11px] font-bold text-sub uppercase">
                Rekord WPM
              </span>
              <div class="mt-2 text-3xl font-black text-main tabular-nums">
                {result()?.topWpm ?? 0} WPM
              </div>
            </div>
          </div>

          <Show when={result()?.retention}>
            <div class="mt-6 grid gap-4 sm:grid-cols-3">
              <div class="rounded-2xl border border-sub/15 bg-bg/70 p-4 text-sm">
                <span class="text-xs text-sub">1-kun qaytish</span>
                <div class="mt-1 text-xl font-black text-emerald-500 tabular-nums">
                  {result()?.retention?.day1 ?? 0}%
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg/70 p-4 text-sm">
                <span class="text-xs text-sub">7-kun qaytish</span>
                <div class="mt-1 text-xl font-black text-amber-500 tabular-nums">
                  {result()?.retention?.day7 ?? 0}%
                </div>
              </div>
              <div class="rounded-2xl border border-sub/15 bg-bg/70 p-4 text-sm">
                <span class="text-xs text-sub">30-kun qaytish</span>
                <div class="mt-1 text-xl font-black text-main tabular-nums">
                  {result()?.retention?.day30 ?? 0}%
                </div>
              </div>
            </div>
          </Show>
        </Show>
      </div>
    </AdminLayout>
  );
}
