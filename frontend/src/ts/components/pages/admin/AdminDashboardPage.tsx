// oxlint-disable react/no-unescaped-entities, solid/prefer-show, typescript/no-explicit-any, typescript/strict-boolean-expressions, curly, dot-notation, no-unnecessary-type-assertion, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call, typescript/no-unsafe-return, typescript/no-unsafe-argument
import { createQuery } from "@tanstack/solid-query";
import { JSXElement, For, Show } from "solid-js";

import Ape from "../../../ape";
import { cn } from "../../../utils/cn";
import { DiscordAvatar } from "../../common/DiscordAvatar";
import { Fa } from "../../common/Fa";
import { LineChart } from "../../common/LineChart";
import { AdminLayout } from "./AdminLayout";

function StatCard(props: {
  label: string;
  hint: string;
  value: string | number;
  icon: string;
  accentClass: string;
}): JSXElement {
  return (
    <div class="group relative overflow-hidden rounded-2xl border border-sub/20 bg-sub-alt/40 p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-main/45 hover:bg-sub-alt/60 hover:shadow-lg">
      <div class="flex items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="text-[11px] font-extrabold tracking-wider text-sub uppercase">
            {props.label}
          </div>
          <div class="mt-2 text-3xl font-black tracking-tight text-text tabular-nums">
            {props.value}
          </div>
          <div class="mt-1 truncate text-[11px] font-medium text-sub">{props.hint}</div>
        </div>
        <div
          class={cn(
            "grid h-11 w-11 shrink-0 place-items-center rounded-xl text-base shadow-sm transition-transform group-hover:scale-105",
            props.accentClass,
          )}
        >
          <Fa icon={props.icon as any} />
        </div>
      </div>
    </div>
  );
}

function RetentionBar(props: {
  label: string;
  subtitle: string;
  pct: number;
  barColor: string;
}): JSXElement {
  const safePct = () => Math.max(0, Math.min(100, Number(props.pct) || 0));
  return (
    <div class="rounded-2xl border border-sub/15 bg-sub-alt/25 p-5">
      <div class="flex items-baseline justify-between">
        <div>
          <div class="text-xs font-bold text-text">{props.label}</div>
          <div class="text-[11px] text-sub">{props.subtitle}</div>
        </div>
        <div class="text-2xl font-black text-main tabular-nums">
          {safePct()}%
        </div>
      </div>
      <div class="mt-3 h-2 w-full overflow-hidden rounded-full bg-sub/15">
        <div
          class={cn("h-full rounded-full transition-all duration-500", props.barColor)}
          style={{ width: `${safePct()}%` }}
        ></div>
      </div>
    </div>
  );
}

export function AdminDashboardPage(): JSXElement {
  const analyticsQuery = createQuery(() => ({
    queryKey: ["admin", "analytics"],
    queryFn: async () => {
      const res = await Ape.admin.getAnalytics();
      return res.status === 200 ? (res.body.data as any) : null;
    },
    refetchInterval: 30_000,
  }));

  const signupsQuery = createQuery(() => ({
    queryKey: ["admin", "signups"],
    queryFn: async () => {
      const res = await Ape.admin.getSignupsByDay();
      return res.status === 200 ? (res.body.data as any) : [];
    },
  }));

  const dauQuery = createQuery(() => ({
    queryKey: ["admin", "dau"],
    queryFn: async () => {
      const res = await Ape.admin.getDau();
      return res.status === 200 ? (res.body.data as any) : [];
    },
  }));

  const retentionQuery = createQuery(() => ({
    queryKey: ["admin", "retention"],
    queryFn: async () => {
      const res = await Ape.admin.getRetention();
      return res.status === 200 ? (res.body.data as any) : null;
    },
  }));

  const topUsersQuery = createQuery(() => ({
    queryKey: ["admin", "topUsers"],
    queryFn: async () => {
      const res = await Ape.admin.getTopUsers();
      return res.status === 200 ? (res.body.data as any[]) : [];
    },
  }));

  const activityQuery = createQuery(() => ({
    queryKey: ["admin", "activity"],
    queryFn: async () => {
      const res = await Ape.admin.getActivity();
      if (res.status === 200 && (res.body.data as any)?.data)
        return (res.body.data as any).data as any[];
      return [];
    },
  }));

  const completionRate = () => {
    const started = Number((analyticsQuery.data as any)?.totalTestsStarted ?? 0);
    const completed = Number((analyticsQuery.data as any)?.totalTestsCompleted ?? 0);
    if (!started) return "—";
    return `${Math.min(100, Math.round((completed / started) * 100))}%`;
  };

  return (
    <AdminLayout active="dashboard" title="Dashboard" wide>
      {/* Top Hero / Quick Actions */}
      <div class="mb-6 flex flex-col justify-between gap-4 rounded-2xl border border-sub/15 bg-gradient-to-r from-main/10 via-sub-alt/30 to-sub-alt/10 p-6 sm:flex-row sm:items-center">
        <div>
          <div class="mb-1 inline-flex items-center gap-1.5 rounded-full bg-main/15 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wider text-main uppercase">
            <Fa icon="fa-bolt" /> Real-time Monitoring
          </div>
          <h2 class="text-xl font-black tracking-tight text-text sm:text-2xl">
            Platforma ko&apos;rsatkichlari
          </h2>
          <p class="mt-1 text-xs text-sub">
            Foydalanuvchilar o&apos;sishi, test faolligi va qaytish darajasi (har 30 soniyada yangilanadi).
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <a
            href="/boshqaruv-paneli-x9/games"
            router-link
            class="inline-flex items-center gap-2 rounded-xl border border-sub/25 bg-bg px-4 py-2.5 text-xs font-black text-text shadow-xs transition-colors hover:border-main hover:text-main"
          >
            <Fa icon="fa-gamepad" />
            <span>3D O&apos;yinlar</span>
          </a>
          <a
            href="/boshqaruv-paneli-x9/code"
            router-link
            class="inline-flex items-center gap-2 rounded-xl border border-sub/25 bg-bg px-4 py-2.5 text-xs font-black text-text shadow-xs transition-colors hover:border-main hover:text-main"
          >
            <Fa icon="fa-code" />
            <span>Code Typing</span>
          </a>
          <a
            href="/boshqaruv-paneli-x9/certificates"
            router-link
            class="inline-flex items-center gap-2 rounded-xl border border-sub/25 bg-bg px-4 py-2.5 text-xs font-black text-text shadow-xs transition-colors hover:border-main hover:text-main"
          >
            <Fa icon="fa-certificate" />
            <span>Sertifikatlar</span>
          </a>
          <a
            href="/boshqaruv-paneli-x9/ads"
            router-link
            class="inline-flex items-center gap-2 rounded-xl bg-main px-4 py-2.5 text-xs font-black text-bg shadow-md shadow-main/20 transition-opacity hover:opacity-90"
          >
            <Fa icon="fa-bullhorn" />
            <span>Reklama Studiyasi</span>
          </a>
          <a
            href="/boshqaruv-paneli-x9/users"
            router-link
            class="inline-flex items-center gap-2 rounded-xl border border-sub/25 bg-bg px-4 py-2.5 text-xs font-bold text-text transition-colors hover:border-main hover:text-main"
          >
            <Fa icon="fa-users" />
            <span>Foydalanuvchilar</span>
          </a>
        </div>
      </div>

      {/* KPI Cards */}
      <div class="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Foydalanuvchilar"
          hint="Jami ro'yxatdan o'tganlar"
          value={(analyticsQuery.data as any)?.totalUsers ?? "—"}
          icon="fa-users"
          accentClass="bg-blue-500/15 text-blue-500"
        />
        <StatCard
          label="Tugatilgan testlar"
          hint={`Yakunlash nisbati: ${completionRate()}`}
          value={(analyticsQuery.data as any)?.totalTestsCompleted ?? "—"}
          icon="fa-keyboard"
          accentClass="bg-emerald-500/15 text-emerald-500"
        />
        <StatCard
          label="Boshlangan"
          hint="Umumiy test sessiyalari"
          value={(analyticsQuery.data as any)?.totalTestsStarted ?? "—"}
          icon="fa-play"
          accentClass="bg-violet-500/15 text-violet-500"
        />
        <StatCard
          label="Yozish vaqti"
          hint="Platformadagi umumiy soat"
          value={
            analyticsQuery.data
              ? `${Math.round((analyticsQuery.data as any).totalTimeTyping / 3600)} s`
              : "—"
          }
          icon="fa-clock"
          accentClass="bg-amber-500/15 text-amber-500"
        />
        <StatCard
          label="24 soatda faol"
          hint="Oxirgi sutkadagi faollar"
          value={(analyticsQuery.data as any)?.activeUsersLast24h ?? "—"}
          icon="fa-fire"
          accentClass="bg-main/15 text-main"
        />
      </div>

      {/* Retention */}
      <Show when={retentionQuery.data}>
        <div class="mb-6 grid gap-4 sm:grid-cols-3">
          <RetentionBar
            label="1-kun qaytish (D1)"
            subtitle="Ertasi kuni qaytganlar"
            pct={(retentionQuery.data as any)?.day1 ?? 0}
            barColor="bg-emerald-500"
          />
          <RetentionBar
            label="7-kun qaytish (D7)"
            subtitle="1 haftada qaytganlar"
            pct={(retentionQuery.data as any)?.day7 ?? 0}
            barColor="bg-amber-500"
          />
          <RetentionBar
            label="30-kun qaytish (D30)"
            subtitle="1 oyda qaytganlar"
            pct={(retentionQuery.data as any)?.day30 ?? 0}
            barColor="bg-main"
          />
        </div>
      </Show>

      {/* Charts */}
      <div class="mb-6 grid gap-6 lg:grid-cols-2">
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <div class="mb-4 flex items-center justify-between">
            <div>
              <h3 class="text-sm font-black text-text">Ro&apos;yxatdan o&apos;tishlar</h3>
              <p class="text-[11px] text-sub">So&apos;nggi 30 kunlik dinamika</p>
            </div>
            <span class="rounded-lg bg-sub/10 px-2.5 py-1 text-[10px] font-bold text-sub">
              30 kun
            </span>
          </div>
          <LineChart
            data={signupsQuery.data ?? []}
            labelKey="date"
            valueKey="count"
            color="var(--main-color)"
          />
        </div>

        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <div class="mb-4 flex items-center justify-between">
            <div>
              <h3 class="text-sm font-black text-text">Kunlik faol foydalanuvchilar (DAU)</h3>
              <p class="text-[11px] text-sub">Kunlik aktivlik grafigi</p>
            </div>
            <span class="rounded-lg bg-sub/10 px-2.5 py-1 text-[10px] font-bold text-sub">
              30 kun
            </span>
          </div>
          <LineChart
            data={dauQuery.data ?? []}
            labelKey="date"
            valueKey="count"
            color="var(--main-color)"
          />
        </div>
      </div>

      {/* Bottom Tables */}
      <div class="grid gap-6 lg:grid-cols-2">
        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <div class="mb-4 flex items-center justify-between">
            <h3 class="text-sm font-black text-text">Kunlik test faolligi</h3>
            <span class="text-[11px] font-semibold text-sub">Oxirgi sanalar</span>
          </div>
          <Show
            when={(activityQuery.data ?? []).length > 0}
            fallback={<p class="py-8 text-center text-xs text-sub">Ma&apos;lumot yo&apos;q</p>}
          >
            <div class="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              <For each={activityQuery.data}>
                {(p: any) => (
                  <div class="flex items-center justify-between rounded-xl border border-sub/10 bg-bg/60 px-4 py-2.5 text-xs">
                    <span class="font-mono font-semibold text-text">{p.date}</span>
                    <div class="flex items-center gap-4 tabular-nums">
                      <span class="font-semibold text-sub">
                        <Fa icon="fa-keyboard" class="mr-1.5 text-main" />
                        {p.tests} test
                      </span>
                      <span class="rounded-md bg-sub/10 px-2 py-0.5 font-semibold text-text">
                        <Fa icon="fa-user" class="mr-1 text-sub" />
                        {p.users}
                      </span>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </div>

        <div class="rounded-2xl border border-sub/15 bg-sub-alt/20 p-5">
          <div class="mb-4 flex items-center justify-between">
            <h3 class="text-sm font-black text-text">Eng faol peshqadamlar (Top 20)</h3>
            <a
              href="/boshqaruv-paneli-x9/users"
              router-link
              class="text-xs font-bold text-main hover:underline"
            >
              Hammasi →
            </a>
          </div>
          <Show
            when={(topUsersQuery.data ?? []).length > 0}
            fallback={<p class="py-8 text-center text-xs text-sub">Ma&apos;lumot yo&apos;q</p>}
          >
            <div class="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              <For each={topUsersQuery.data}>
                {(u: any, i) => (
                  <a
                    href={`/boshqaruv-paneli-x9/users/${u.uid}`}
                    class="flex items-center justify-between rounded-xl border border-sub/10 bg-bg/60 px-3.5 py-2 text-xs transition-colors hover:border-main/30 hover:bg-bg"
                  >
                    <div class="flex min-w-0 items-center gap-3">
                      <span class="w-6 text-right font-black text-main tabular-nums">
                        #{i() + 1}
                      </span>
                      <DiscordAvatar
                        discordId={u.discordId}
                        discordAvatar={u.discordAvatar}
                        avatar={u.avatar}
                        class="h-7 w-7 shrink-0 text-sm"
                        imgClass="rounded-full object-cover"
                        fallbackIcon="user"
                      />
                      <span class="truncate font-bold text-text">{u.name}</span>
                    </div>
                    <div class="flex shrink-0 items-center gap-3 tabular-nums">
                      <span class="text-sub">{u.tests} test</span>
                      <span class="rounded-lg bg-main/15 px-2.5 py-0.5 font-black text-main">
                        {Math.round(u.wpm)} WPM
                      </span>
                    </div>
                  </a>
                )}
              </For>
            </div>
          </Show>
        </div>
      </div>
    </AdminLayout>
  );
}
