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
      const ret = retentionRes.status === 200 ? (retentionRes.body.data as any) : null;
      const top = topUsersRes.status === 200 ? (topUsersRes.body.data as any[]) : [];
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
    <AdminLayout active="ai" title="AI tahlil">
      <div class="rounded-2xl border border-sub/10 bg-bg/60 p-6">
        <p class="mb-6 text-sm text-sub">
          Platformaning umumiy faolligi, foydalanuvchilar qaytish ko'rsatkichi
          va eng yuqori natijalari bo'yicha tezkor tahlil.
        </p>
        <button aria-label="Button"
          type="button"
          onClick={run}
          disabled={loading()}
          class="rounded-xl bg-main px-6 py-3 text-sm font-bold text-bg hover:opacity-90 disabled:opacity-50"
        >
          {loading() ? (
            "Yuklanmoqda..."
          ) : (
            <>
              <Fa icon="fa-brain" class="mr-2" />
              Tahlilni ishga tushirish
            </>
          )}
        </button>

        <Show when={result() !== null}>
          <div class="mt-8 rounded-2xl border border-sub/20 bg-sub-alt/30 p-6">
            <h3 class="mb-6 text-base font-bold text-text">
              Platforma tahlili
            </h3>
            <div class="grid grid-cols-2 gap-6 sm:grid-cols-4">
              <div>
                <span class="text-xs text-sub">Foydalanuvchilar</span>
                <div class="text-2xl font-bold text-text">
                  {result()?.totalUsers ?? 0}
                </div>
              </div>
              <div>
                <span class="text-xs text-sub">Yakunlangan testlar</span>
                <div class="text-2xl font-bold text-text">
                  {result()?.totalTestsCompleted ?? 0}
                </div>
              </div>
              <div>
                <span class="text-xs text-sub">24 soatlik faollar</span>
                <div class="text-2xl font-bold text-text">
                  {result()?.activeUsersLast24h ?? 0}
                </div>
              </div>
              <div>
                <span class="text-xs text-sub">Rekord WPM</span>
                <div class="text-2xl font-bold text-main">
                  {result()?.topWpm ?? 0}
                </div>
              </div>
            </div>
            <Show when={result()?.retention}>
              <div class="mt-4 rounded-lg bg-sub-alt/50 p-4 text-sm text-sub">
                <span class="font-semibold text-text">Qaytish (Retention): </span>
                1-kun: {result()?.retention?.day1 ?? 0}% · 7-kun:{" "}
                {result()?.retention?.day7 ?? 0}% · 30-kun:{" "}
                {result()?.retention?.day30 ?? 0}%
              </div>
            </Show>
          </div>
        </Show>
      </div>
    </AdminLayout>
  );
}
