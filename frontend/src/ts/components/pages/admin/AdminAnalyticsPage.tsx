// oxlint-disable react/no-unescaped-entities, solid/prefer-show, typescript/no-explicit-any, typescript/strict-boolean-expressions, curly, dot-notation, no-unnecessary-type-assertion, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-argument, eslint/no-unused-vars
import { createQuery } from "@tanstack/solid-query";
import { JSXElement, Show, For } from "solid-js";

import Ape from "../../../ape";
import { BarChart } from "../../common/BarChart";
import { LineChart } from "../../common/LineChart";
import { AdminLayout } from "./AdminLayout";

export function AdminAnalyticsPage(): JSXElement {
  const signupsQuery = createQuery(() => ({
    queryKey: ["admin", "signups"],
    queryFn: async () => {
      const r = await Ape.admin.getSignupsByDay();
      return r.status === 200 ? ((r.body.data as any) ?? []) : [];
    },
  }));
  const loginsQuery = createQuery(() => ({
    queryKey: ["admin", "loginsDay"],
    queryFn: async () => {
      const r = await Ape.admin.getLoginsByDay();
      return r.status === 200 ? ((r.body.data as any) ?? []) : [];
    },
  }));
  const dauQuery = createQuery(() => ({
    queryKey: ["admin", "dau"],
    queryFn: async () => {
      const r = await Ape.admin.getDau();
      return r.status === 200 ? ((r.body.data as any) ?? []) : [];
    },
  }));
  const retentionQuery = createQuery(() => ({
    queryKey: ["admin", "retention"],
    queryFn: async () => {
      const r = await Ape.admin.getRetention();
      return r.status === 200 ? (r.body.data as any) : null;
    },
  }));
  const wpmQuery = createQuery(() => ({
    queryKey: ["admin", "wpm"],
    queryFn: async () => {
      const r = await Ape.admin.getWpmDistribution();
      return r.status === 200 ? ((r.body.data as any) ?? []) : [];
    },
  }));
  const topUsersQuery = createQuery(() => ({
    queryKey: ["admin", "topUsers"],
    queryFn: async () => {
      const r = await Ape.admin.getTopUsers();
      return r.status === 200 ? ((r.body.data as any) ?? []) : [];
    },
  }));
  const growthQuery = createQuery(() => ({
    queryKey: ["admin", "growth"],
    queryFn: async () => {
      const r = await Ape.admin.getUserGrowth();
      return r.status === 200 ? ((r.body.data as any) ?? []) : [];
    },
  }));
  const adWatchersQuery = createQuery(() => ({
    queryKey: ["admin", "topAdWatchers"],
    queryFn: async () => {
      const r = await Ape.admin.getTopAdWatchers();
      return r.status === 200 ? ((r.body.data as any) ?? []) : [];
    },
  }));

  return (
    <AdminLayout active="analytics" title="Analitika" wide>
      {/* Retention KPIs */}
      <Show when={retentionQuery.data}>
        <div class="mb-6 grid gap-4 sm:grid-cols-3">
          <For
            each={[
              {
                title: "1-kunlik qaytish (D1)",
                val: (retentionQuery.data as any)?.day1 ?? 0,
                color: "text-emerald-500",
                bar: "bg-emerald-500",
              },
              {
                title: "7-kunlik qaytish (D7)",
                val: (retentionQuery.data as any)?.day7 ?? 0,
                color: "text-amber-500",
                bar: "bg-amber-500",
              },
              {
                title: "30-kunlik qaytish (D30)",
                val: (retentionQuery.data as any)?.day30 ?? 0,
                color: "text-main",
                bar: "bg-main",
              },
            ]}
          >
            {(item) => (
              <div class="rounded-2xl border border-sub/15 bg-sub-alt/25 p-5">
                <div class="flex items-baseline justify-between">
                  <span class="text-xs font-bold text-sub uppercase">
                    {item.title}
                  </span>
                  <span class={`text-3xl font-black tabular-nums ${item.color}`}>
                    {item.val}%
                  </span>
                </div>
                <div class="mt-3 h-2 overflow-hidden rounded-full bg-sub/15">
                  <div
                    class={`h-full rounded-full ${item.bar}`}
                    style={{ width: `${Math.min(100, item.val)}%` }}
                  ></div>
                </div>
              </div>
            )}
          </For>
        </div>
      </Show>

      {/* Main Charts */}
      <div class="mb-6 grid gap-6 lg:grid-cols-2">
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <h2 class="mb-1 text-sm font-black text-text">Ro&apos;yxatdan o&apos;tishlar</h2>
          <p class="mb-4 text-[11px] text-sub">Kunlik yangi foydalanuvchilar soni</p>
          <LineChart
            data={signupsQuery.data}
            labelKey="date"
            valueKey="count"
            color="#22c55e"
          />
        </div>
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <h2 class="mb-1 text-sm font-black text-text">Tizimga kirishlar</h2>
          <p class="mb-4 text-[11px] text-sub">Kunlik autentifikatsiya faolligi</p>
          <LineChart
            data={loginsQuery.data}
            labelKey="date"
            valueKey="count"
            color="#3b82f6"
          />
        </div>
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <h2 class="mb-1 text-sm font-black text-text">DAU (Kunlik faollar)</h2>
          <p class="mb-4 text-[11px] text-sub">Har kuni test yozgan unikal foydalanuvchilar</p>
          <LineChart
            data={dauQuery.data}
            labelKey="date"
            valueKey="count"
            color="#a855f7"
          />
        </div>
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <h2 class="mb-1 text-sm font-black text-text">Auditoriya o&apos;sishi</h2>
          <p class="mb-4 text-[11px] text-sub">Yangi qo&apos;shilgan foydalanuvchilar trendi</p>
          <LineChart
            data={growthQuery.data}
            labelKey="date"
            valueKey="newUsers"
            color="#f59e0b"
          />
        </div>
      </div>

      {/* Distribution & Top users */}
      <div class="mb-6 grid gap-6 lg:grid-cols-2">
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <h2 class="mb-4 text-sm font-black text-text">WPM tezlik taqsimoti</h2>
          <Show
            when={(wpmQuery.data?.length ?? 0) > 0}
            fallback={<p class="py-8 text-center text-xs text-sub">Ma&apos;lumot yo&apos;q</p>}
          >
            <div class="space-y-3">
              <For each={wpmQuery.data}>
                {(b: any) => {
                  const maxCount = Math.max(
                    ...(wpmQuery.data?.map((x: any) => x.count) ?? [1]),
                    1,
                  );
                  const width = (b.count / maxCount) * 100;
                  return (
                    <div class="flex items-center gap-3 text-xs">
                      <span class="w-16 font-mono font-semibold text-sub">
                        {b.range}
                      </span>
                      <div class="h-3 flex-1 overflow-hidden rounded-full bg-sub/15">
                        <div
                          class="h-full rounded-full bg-main transition-all"
                          style={{ width: `${width}%` }}
                        ></div>
                      </div>
                      <span class="w-14 text-right font-bold text-text tabular-nums">
                        {b.count} ta
                      </span>
                    </div>
                  );
                }}
              </For>
            </div>
          </Show>
        </div>

        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <h2 class="mb-4 text-sm font-black text-text">Top 20 foydalanuvchilar</h2>
          <Show
            when={topUsersQuery.data?.length > 0}
            fallback={<p class="py-8 text-center text-xs text-sub">Ma&apos;lumot yo&apos;q</p>}
          >
            <div class="max-h-80 space-y-1.5 overflow-y-auto pr-1">
              <For each={topUsersQuery.data}>
                {(u: any, i) => (
                  <a
                    href={`/boshqaruv-paneli-x9/users/${u.uid}`}
                    class="flex items-center justify-between rounded-xl border border-sub/10 bg-bg/60 px-3.5 py-2 text-xs transition-colors hover:border-main/30"
                  >
                    <div class="flex items-center gap-3">
                      <span class="w-6 font-black text-main tabular-nums">
                        #{i() + 1}
                      </span>
                      <span class="font-semibold text-text">{u.name}</span>
                    </div>
                    <div class="flex items-center gap-4 tabular-nums">
                      <span class="font-bold text-main">{u.wpm} WPM</span>
                      <span class="text-sub">{u.tests} test</span>
                    </div>
                  </a>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>

      {/* Ad watchers */}
      <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
        <h2 class="mb-4 text-sm font-black text-text">
          Eng ko&apos;p reklama ko&apos;rgan foydalanuvchilar
        </h2>
        <Show
          when={adWatchersQuery.data?.length > 0}
          fallback={<p class="py-6 text-center text-xs text-sub">Ma&apos;lumot yo&apos;q</p>}
        >
          <BarChart
            data={adWatchersQuery.data}
            labelKey="name"
            valueKey="adViews"
            color="#ff5a1f"
            label="Reklama ko'rishlar"
          />
        </Show>
      </div>
    </AdminLayout>
  );
}
