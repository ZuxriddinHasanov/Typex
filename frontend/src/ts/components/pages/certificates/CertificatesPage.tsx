import type { CertificateInfo } from "@typeuz/contracts/public";
import { createQuery } from "@tanstack/solid-query";
import { For, JSXElement, Show, createEffect, createSignal } from "solid-js";

import Ape from "../../../ape";
import { isAuthenticated } from "../../../states/core";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../../states/notifications";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";
import {
  CertificateCard,
  downloadCertificatePng,
  getVerifyUrl,
} from "./CertificateCard";

export function CertificatesPage(): JSXElement {
  const [recipientName, setRecipientName] = createSignal(
    localStorage.getItem("guest_name") ?? "",
  );
  const [selectedResultId, setSelectedResultId] = createSignal("");
  const [issuing, setIssuing] = createSignal(false);
  const [activeCert, setActiveCert] = createSignal<CertificateInfo | null>(
    null,
  );
  const [verifyCodeInput, setVerifyCodeInput] = createSignal("");

  const userQuery = createQuery(() => ({
    queryKey: ["user", "profileForCert"],
    queryFn: async () => {
      const r = await Ape.users.get();
      return r.status === 200 ? r.body.data : null;
    },
    enabled: isAuthenticated(),
  }));

  const certsQuery = createQuery(() => ({
    queryKey: ["users", "certificates"],
    queryFn: async () => {
      const r = await Ape.users.listCertificates();
      return r.status === 200 ? r.body.data : [];
    },
    enabled: isAuthenticated(),
  }));

  const resultsQuery = createQuery(() => ({
    queryKey: ["users", "certResults"],
    queryFn: async () => {
      const r = await Ape.results.get({ query: { limit: 25 } });
      return r.status === 200 ? r.body.data : [];
    },
    enabled: isAuthenticated(),
  }));

  createEffect(() => {
    const u = userQuery.data;
    if (u?.name && recipientName().trim() === "") {
      setRecipientName(u.name);
    }
  });

  createEffect(() => {
    const list = certsQuery.data;
    if (list && list.length > 0 && activeCert() === null) {
      const first = list[0];
      if (first) setActiveCert(first);
    }
  });

  const handleIssue = async (e: Event) => {
    e.preventDefault();
    if (!isAuthenticated()) {
      showErrorNotification("Avval tizimga kiring yoki test topshiring");
      return;
    }
    setIssuing(true);
    try {
      const res = await Ape.users.issueCertificate({
        body: {
          resultId: selectedResultId() || undefined,
          recipientName: recipientName().trim() || undefined,
        },
      });
      if (res.status === 200) {
        setActiveCert(res.body.data);
        showSuccessNotification(
          `Rasmiy sertifikat yaratildi: ${res.body.data.id}`,
        );
        void certsQuery.refetch();
      } else {
        const msg =
          (res.body as { message?: string } | undefined)?.message ??
          "Sertifikat yaratishda xatolik";
        showErrorNotification(msg);
      }
    } catch {
      showErrorNotification("Server bilan ulanishda xatolik");
    } finally {
      setIssuing(false);
    }
  };

  return (
    <Page id="certificates">
      <div class="mx-auto flex w-full max-w-6xl flex-col gap-8 pb-16">
        {/* Hero */}
        <div class="flex flex-col justify-between gap-6 rounded-3xl border border-sub/15 bg-gradient-to-br from-main/10 via-sub-alt/30 to-bg p-6 sm:p-8 lg:flex-row lg:items-center">
          <div class="max-w-2xl">
            <div class="mb-2 inline-flex items-center gap-2 rounded-full border border-main/25 bg-main/10 px-3 py-1 text-xs font-black text-main uppercase">
              <Fa icon="fa-certificate" />
              <span>QR-Kodli Rasmiy Hujjat</span>
            </div>
            <h1 class="text-2xl font-black tracking-tight text-text sm:text-4xl">
              Tasdiqlangan WPM Sertifikatlar
            </h1>
            <p class="mt-2 text-sm leading-relaxed text-sub">
              IT kompaniyalar, HR menejerlar va o&apos;quv markazlari uchun
              haqiqiyligi{" "}
              <span class="font-mono font-bold text-text">
                typex.uz/verify/...
              </span>{" "}
              orqali tekshiriladigan rasmiy sertifikat oling.
            </p>
          </div>

          {/* Quick Verify Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const code = verifyCodeInput().trim();
              if (!code) return;
              window.location.href = `/verify/${encodeURIComponent(code)}`;
            }}
            class="flex flex-col gap-2 rounded-2xl border border-sub/15 bg-bg/80 p-4 sm:min-w-[320px]"
          >
            <label class="text-[11px] font-bold text-sub uppercase">
              HR / Ish beruvchi tekshiruvi
            </label>
            <div class="flex gap-2">
              <input
                aria-label="Sertifikat ID"
                value={verifyCodeInput()}
                onInput={(e) => setVerifyCodeInput(e.currentTarget.value)}
                placeholder="TX-2026-XXXXXXXX"
                class="min-w-0 flex-1 rounded-xl border border-sub/20 bg-sub-alt/30 px-3 py-2 font-mono text-xs text-text outline-none focus:border-main"
              />
              <button
                type="submit"
                class="shrink-0 rounded-xl bg-main px-4 py-2 text-xs font-black text-bg hover:opacity-90"
              >
                Tekshirish
              </button>
            </div>
          </form>
        </div>

        {/* Issue Form */}
        <Show
          when={isAuthenticated()}
          fallback={
            <div class="flex flex-col items-center gap-4 rounded-3xl border border-sub/15 bg-sub-alt/20 p-10 text-center">
              <Fa icon="fa-certificate" class="text-4xl text-main" />
              <h2 class="text-xl font-black text-text">
                Sertifikat olish uchun tizimga kiring yoki test topshiring
              </h2>
              <p class="max-w-lg text-xs text-sub">
                Sertifikat faqat real qayd etilgan test natijangiz asosida
                beriladi. Test topshirib tizimga kirsangiz natijangiz darhol
                sertifikatga tayyor bo&apos;ladi.
              </p>
              <div class="flex flex-wrap justify-center gap-3">
                <a
                  href="/test"
                  router-link
                  class="rounded-xl bg-main px-6 py-3 text-xs font-black text-bg"
                >
                  Test topshirish
                </a>
                <a
                  href="/login"
                  router-link
                  class="rounded-xl border border-sub/20 px-6 py-3 text-xs font-bold text-text"
                >
                  Tizimga kirish
                </a>
              </div>
            </div>
          }
        >
          <form
            onSubmit={(e) => void handleIssue(e)}
            class="grid gap-4 rounded-3xl border border-sub/15 bg-sub-alt/20 p-6 md:grid-cols-12 md:items-end"
          >
            <div class="md:col-span-4">
              <label class="mb-1.5 block text-[11px] font-bold text-sub uppercase">
                Sertifikatdagi To&apos;liq Ism-Familiya
              </label>
              <input
                aria-label="To'liq ism"
                required
                minLength={2}
                maxLength={60}
                value={recipientName()}
                onInput={(e) => setRecipientName(e.currentTarget.value)}
                placeholder="Masalan: Azizbek Karimov"
                class="w-full rounded-xl border border-sub/20 bg-bg px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
              />
            </div>

            <div class="md:col-span-5">
              <label class="mb-1.5 block text-[11px] font-bold text-sub uppercase">
                Natijani tanlang
              </label>
              <select
                aria-label="Natijani tanlash"
                value={selectedResultId()}
                onChange={(e) => setSelectedResultId(e.currentTarget.value)}
                class="w-full rounded-xl border border-sub/20 bg-bg px-3.5 py-2.5 text-sm text-text outline-none focus:border-main"
              >
                <option value="">Eng yuqori natijam (Avtomatik)</option>
                <For each={(resultsQuery.data ?? []).slice(0, 20)}>
                  {(r) => (
                    <option value={String(r._id)}>
                      {Math.round(r.wpm)} WPM · {Math.round(r.acc)}% · {r.mode}{" "}
                      {r.mode2} ({r.language ?? "uzbek"})
                    </option>
                  )}
                </For>
              </select>
            </div>

            <div class="md:col-span-3">
              <button
                type="submit"
                disabled={issuing()}
                class="w-full rounded-xl bg-main px-5 py-2.5 text-sm font-black text-bg shadow-md shadow-main/20 transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {issuing() ? "Yaratilmoqda..." : "Sertifikat yaratish"}
              </button>
            </div>
          </form>

          {/* Active Certificate Render */}
          <Show when={activeCert()}>
            {(cert) => (
              <div class="flex flex-col gap-4">
                <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sub/15 bg-sub-alt/25 px-5 py-3">
                  <div class="text-xs font-bold text-text">
                    Sertifikat kodi:{" "}
                    <span class="font-mono text-main">{cert().id}</span>
                  </div>
                  <div class="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void downloadCertificatePng(cert())}
                      class="inline-flex items-center gap-2 rounded-xl bg-main px-4 py-2 text-xs font-black text-bg hover:opacity-90"
                    >
                      <Fa icon="fa-download" />
                      <span>PNG yuklab olish</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(
                          getVerifyUrl(cert().id),
                        );
                        showSuccessNotification(
                          "Tekshirish havolasi nusxalandi!",
                        );
                      }}
                      class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-bold text-text hover:border-main/40"
                    >
                      <Fa icon="fa-copy" />
                      <span>Havolani nusxalash</span>
                    </button>
                    <a
                      href={`/verify/${encodeURIComponent(cert().id)}`}
                      router-link
                      class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-bold text-main hover:border-main/40"
                    >
                      <Fa icon="fa-qrcode" />
                      <span>Rasmiy tekshiruv</span>
                    </a>
                  </div>
                </div>

                <CertificateCard cert={cert()} />
              </div>
            )}
          </Show>

          {/* History */}
          <Show when={(certsQuery.data ?? []).length > 0}>
            <div class="rounded-3xl border border-sub/15 bg-sub-alt/20 p-6">
              <h2 class="mb-4 text-base font-black text-text">
                Sizning Sertifikatlaringiz ({certsQuery.data?.length ?? 0})
              </h2>
              <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <For each={certsQuery.data}>
                  {(item) => (
                    <button
                      type="button"
                      onClick={() => setActiveCert(item)}
                      class={cn(
                        "flex flex-col gap-1.5 rounded-2xl border p-4 text-left transition-all",
                        activeCert()?.id === item.id
                          ? "border-main bg-main/10"
                          : "border-sub/15 bg-bg/70 hover:border-main/40",
                      )}
                    >
                      <div class="flex items-center justify-between">
                        <span class="font-mono text-xs font-black text-main">
                          {item.id}
                        </span>
                        <span class="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
                          Tasdiqlangan
                        </span>
                      </div>
                      <div class="truncate text-sm font-black text-text">
                        {item.recipientName}
                      </div>
                      <div class="flex items-center justify-between text-xs text-sub tabular-nums">
                        <span>
                          <b class="text-text">{Math.round(item.wpm)} WPM</b> ·{" "}
                          {item.acc.toFixed(1)}%
                        </span>
                        <span>
                          {new Date(item.issuedAt).toLocaleDateString("uz-UZ")}
                        </span>
                      </div>
                    </button>
                  )}
                </For>
              </div>
            </div>
          </Show>
        </Show>
      </div>
    </Page>
  );
}
