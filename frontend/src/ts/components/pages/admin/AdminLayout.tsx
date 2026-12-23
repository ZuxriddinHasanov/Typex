// oxlint-disable typescript/no-explicit-any, typescript/no-unsafe-assignment, typescript/no-unsafe-member-access, typescript/no-unsafe-call
import { JSXElement, Show, For, createSignal } from "solid-js";

import { signOut } from "../../../auth";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";

type NavItem = {
  id: string;
  label: string;
  icon: string;
  href: string;
  group: "core" | "growth" | "system";
};

const navItems: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    icon: "fa-chart-pie",
    href: "/boshqaruv-paneli-x9/dashboard",
    group: "core",
  },
  {
    id: "users",
    label: "Foydalanuvchilar",
    icon: "fa-users",
    href: "/boshqaruv-paneli-x9/users",
    group: "core",
  },
  {
    id: "analytics",
    label: "Analitika",
    icon: "fa-chart-bar",
    href: "/boshqaruv-paneli-x9/analytics",
    group: "core",
  },
  {
    id: "ai",
    label: "AI tahlil",
    icon: "fa-brain",
    href: "/boshqaruv-paneli-x9/ai",
    group: "core",
  },
  {
    id: "ads",
    label: "Reklama Studiyasi",
    icon: "fa-bullhorn",
    href: "/boshqaruv-paneli-x9/ads",
    group: "growth",
  },
  {
    id: "games",
    label: "3D O'yinlar",
    icon: "fa-gamepad",
    href: "/boshqaruv-paneli-x9/games",
    group: "growth",
  },
  {
    id: "code",
    label: "Code Typing",
    icon: "fa-code",
    href: "/boshqaruv-paneli-x9/code",
    group: "growth",
  },
  {
    id: "certificates",
    label: "Sertifikatlar",
    icon: "fa-certificate",
    href: "/boshqaruv-paneli-x9/certificates",
    group: "growth",
  },
  {
    id: "content",
    label: "Kontent",
    icon: "fa-pencil-alt",
    href: "/boshqaruv-paneli-x9/content",
    group: "growth",
  },
  {
    id: "notifications",
    label: "Bildirishnomalar",
    icon: "fa-bell",
    href: "/boshqaruv-paneli-x9/notifications",
    group: "growth",
  },
  {
    id: "settings",
    label: "Sozlamalar",
    icon: "fa-cog",
    href: "/boshqaruv-paneli-x9/settings",
    group: "system",
  },
];

const groupMeta: Array<{ id: NavItem["group"]; label: string }> = [
  { id: "core", label: "Boshqaruv & Tahlil" },
  { id: "growth", label: "Monetizatsiya & Sayt" },
  { id: "system", label: "Tizim" },
];

export function AdminLayout(props: {
  active: string;
  title: string;
  wide?: boolean;
  children: JSXElement;
}): JSXElement {
  const [mobileOpen, setMobileOpen] = createSignal(false);

  const SidebarBody = () => (
    <div class="flex h-full flex-col bg-sub-alt/35 backdrop-blur-2xl">
      {/* Brand */}
      <div class="flex items-center justify-between border-b border-sub/10 px-5 py-4">
        <a
          href="/boshqaruv-paneli-x9/dashboard"
          router-link
          class="flex items-center gap-3"
        >
          <div class="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-main to-main/75 shadow-md shadow-main/25">
            <Fa icon="fa-bolt" class="text-base text-bg" />
          </div>
          <div>
            <div class="flex items-center gap-2">
              <span class="text-sm font-black tracking-tight text-text">
                TypeX Admin
              </span>
              <span class="rounded-md bg-main/15 px-1.5 py-0.5 text-[10px] font-bold text-main">
                v2
              </span>
            </div>
            <div class="text-[11px] text-sub">Boshqaruv markazi</div>
          </div>
        </a>
        <button
          aria-label="Menyuni yopish"
          type="button"
          onClick={() => setMobileOpen(false)}
          class="grid h-8 w-8 place-items-center rounded-lg text-sub hover:bg-sub/10 hover:text-text lg:hidden"
        >
          <Fa icon="fa-times" />
        </button>
      </div>

      {/* Nav Groups */}
      <nav class="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-5">
        <For each={groupMeta}>
          {(grp) => (
            <div class="flex flex-col gap-1">
              <div class="px-3 pb-1 text-[10px] font-black tracking-widest text-sub uppercase">
                {grp.label}
              </div>
              <For each={navItems.filter((item) => item.group === grp.id)}>
                {(item) => {
                  const isActive = () => props.active === item.id;
                  return (
                    <a
                      href={item.href}
                      router-link
                      onClick={() => setMobileOpen(false)}
                      class={cn(
                        "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[13px] font-semibold transition-all duration-150",
                        isActive()
                          ? "bg-main text-bg shadow-md shadow-main/20"
                          : "text-sub hover:bg-bg/70 hover:text-text",
                      )}
                    >
                      <span
                        class={cn(
                          "grid h-7 w-7 shrink-0 place-items-center rounded-lg text-xs transition-colors",
                          isActive()
                            ? "bg-bg/15 text-bg"
                            : "bg-sub/10 text-sub group-hover:text-main",
                        )}
                      >
                        <Fa icon={item.icon as any} />
                      </span>
                      <span class="truncate">{item.label}</span>
                    </a>
                  );
                }}
              </For>
            </div>
          )}
        </For>
      </nav>

      {/* Footer actions */}
      <div class="border-t border-sub/10 p-3">
        <a
          href="/"
          router-link
          class="mb-2 flex w-full items-center gap-2.5 rounded-xl border border-sub/15 bg-bg/60 px-3.5 py-2.5 text-xs font-bold text-text transition-colors hover:border-main/40 hover:text-main"
        >
          <Fa icon="fa-external-link-alt" class="text-sub" />
          <span>Asosiy saytga o&apos;tish</span>
        </a>
        <button
          aria-label="Chiqish"
          type="button"
          onClick={() => {
            signOut();
            window.location.href = "/";
          }}
          class="flex w-full items-center justify-center gap-2 rounded-xl bg-error/10 px-3.5 py-2.5 text-xs font-bold text-error transition-colors hover:bg-error hover:text-bg"
        >
          <Fa icon="fa-sign-out-alt" />
          <span>Paneldan chiqish</span>
        </button>
      </div>
    </div>
  );

  return (
    <div class="fixed inset-0 z-[100] flex bg-bg font-sans text-text">
      {/* Desktop Sidebar (Expanded) */}
      <aside class="hidden w-72 shrink-0 border-r border-sub/10 lg:block">
        <SidebarBody />
      </aside>

      {/* Mobile Drawer */}
      <Show when={mobileOpen()}>
        <div
          class="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileOpen(false)}
        ></div>
        <aside class="fixed inset-y-0 left-0 z-50 w-72 border-r border-sub/15 bg-bg shadow-2xl lg:hidden">
          <SidebarBody />
        </aside>
      </Show>

      {/* Main Column */}
      <div class="relative flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Topbar */}
        <header class="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-sub/10 bg-bg/80 px-4 backdrop-blur-xl sm:px-8">
          <div class="flex min-w-0 items-center gap-3">
            <button
              aria-label="Menyuni ochish"
              type="button"
              onClick={() => setMobileOpen(true)}
              class="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-sub/15 bg-sub-alt/40 text-text lg:hidden"
            >
              <Fa icon="fa-bars" />
            </button>
            <div class="min-w-0">
              <div class="flex items-center gap-2 text-[11px] font-medium text-sub">
                <span>Admin</span>
                <span>/</span>
                <span class="truncate text-main">{props.title}</span>
              </div>
              <h1 class="truncate text-lg font-black tracking-tight text-text sm:text-xl">
                {props.title}
              </h1>
            </div>
          </div>

          <div class="flex items-center gap-2.5">
            <span class="hidden items-center gap-1.5 rounded-full border border-green-500/25 bg-green-500/10 px-3 py-1 text-[11px] font-bold text-green-500 sm:inline-flex">
              <span class="h-1.5 w-1.5 animate-pulse rounded-full bg-green-500"></span>
              Jonli tizim
            </span>
            <a
              href="/"
              router-link
              class="inline-flex items-center gap-2 rounded-xl border border-sub/15 bg-sub-alt/40 px-3.5 py-2 text-xs font-bold text-text transition-colors hover:border-main/40 hover:text-main"
            >
              <Fa icon="fa-arrow-left" class="text-[11px]" />
              <span class="hidden sm:inline">Saytga qaytish</span>
            </a>
          </div>
        </header>

        {/* Scrollable Content */}
        <main class="flex-1 overflow-y-auto bg-gradient-to-b from-bg via-bg to-sub-alt/15">
          <div
            class={cn(
              "mx-auto w-full p-5 sm:p-8 lg:p-10",
              props.wide ? "max-w-[1840px]" : "max-w-[1520px]",
            )}
          >
            <Show
              when={props.children}
              fallback={
                <div class="flex h-64 items-center justify-center text-sm text-sub">
                  Yuklanmoqda...
                </div>
              }
            >
              {props.children}
            </Show>
          </div>
        </main>
      </div>
    </div>
  );
}
