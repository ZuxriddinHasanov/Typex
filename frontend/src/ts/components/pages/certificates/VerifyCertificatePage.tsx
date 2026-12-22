import { createQuery } from "@tanstack/solid-query";
import { JSXElement, Show, createSignal } from "solid-js";

import Ape from "../../../ape";
import { getVerifyCertId, setVerifyCertId } from "../../../states/core";
import { showSuccessNotification } from "../../../states/notifications";
import { Fa } from "../../common/Fa";
import { Page } from "../../common/Page";
import {
  CertificateCard,
  downloadCertificatePng,
  getVerifyUrl,
} from "./CertificateCard";

export function VerifyCertificatePage(): JSXElement {
  const [searchInput, setSearchInput] = createSignal(getVerifyCertId());

  const certId = () => getVerifyCertId().trim();

  const verifyQuery = createQuery(() => ({
    queryKey: ["public", "certificate", certId()],
    queryFn: async () => {
      const id = certId();
      if (!id) return null;
      const r = await Ape.public.verifyCertificate({ params: { id } });
      if (r.status === 200) return r.body.data;
      return null;
    },
    enabled: certId() !== "",
    retry: false,
  }));

  const submitLookup = (e: Event) => {
    e.preventDefault();
    const cleaned = searchInput().trim();
    if (!cleaned) return;
    setVerifyCertId(cleaned);
    window.history.replaceState(
      {},
      "",
      `/verify/${encodeURIComponent(cleaned)}`,
    );
  };

  return (
    <Page id="verifyCert">
      <div class="mx-auto flex w-full max-w-5xl flex-col gap-6 pb-16">
        {/* Verification Search Header */}
        <div class="flex flex-col justify-between gap-4 rounded-3xl border border-sub/15 bg-sub-alt/25 p-6 sm:flex-row sm:items-center">
          <div>
            <div class="mb-1 inline-flex items-center gap-2 rounded-full bg-main/15 px-3 py-1 text-[11px] font-black text-main uppercase">
              <Fa icon="fa-shield-alt" />
              <span>Rasmiy Tekshiruv Markazi</span>
            </div>
            <h1 class="text-xl font-black text-text sm:text-2xl">
              Sertifikat haqiqiyligini tekshirish
            </h1>
          </div>

          <form onSubmit={submitLookup} class="flex gap-2 sm:min-w-[320px]">
            <input
              aria-label="Sertifikat kodi"
              value={searchInput()}
              onInput={(e) => setSearchInput(e.currentTarget.value)}
              placeholder="TX-2026-XXXXXXXX"
              class="min-w-0 flex-1 rounded-xl border border-sub/20 bg-bg px-3.5 py-2 font-mono text-xs text-text outline-none focus:border-main"
            />
            <button
              type="submit"
              class="rounded-xl bg-main px-4 py-2 text-xs font-black text-bg hover:opacity-90"
            >
              Tekshirish
            </button>
          </form>
        </div>

        <Show
          when={certId() !== ""}
          fallback={
            <div class="rounded-3xl border border-sub/15 bg-sub-alt/15 p-10 text-center text-sm text-sub">
              Yuqoridagi maydonga sertifikat kodini kiriting (masalan:{" "}
              <span class="font-mono text-text">TX-2026-A1B2C3D4</span>) yoki
              sertifikatdagi QR kodni skanerlang.
            </div>
          }
        >
          <Show
            when={!verifyQuery.isLoading}
            fallback={
              <div class="flex h-48 items-center justify-center text-sm text-sub">
                Sertifikat bazadan tekshirilmoqda...
              </div>
            }
          >
            <Show
              when={verifyQuery.data}
              fallback={
                <div class="flex flex-col items-center gap-3 rounded-3xl border border-error/30 bg-error/10 p-10 text-center">
                  <Fa icon="fa-times-circle" class="text-4xl text-error" />
                  <h2 class="text-xl font-black text-text">
                    Sertifikat topilmadi
                  </h2>
                  <p class="max-w-md text-xs text-sub">
                    Kiritilgan{" "}
                    <span class="font-mono font-bold text-text">
                      {certId()}
                    </span>{" "}
                    raqamli sertifikat TypeX bazasida mavjud emas yoki kodi
                    noto&apos;g&apos;ri kiritilgan.
                  </p>
                </div>
              }
            >
              {(cert) => (
                <div class="flex flex-col gap-6">
                  <div
                    class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-6 py-4"
                    style={{
                      "border-color": "rgba(16, 185, 129, 0.45)",
                      "background-color": "rgba(16, 185, 129, 0.10)",
                    }}
                  >
                    <div class="flex items-center gap-3">
                      <div
                        class="grid h-10 w-10 place-items-center rounded-full text-lg"
                        style={{
                          "background-color": "#059669",
                          color: "#ffffff",
                        }}
                      >
                        <Fa icon="fa-check-circle" />
                      </div>
                      <div>
                        <div
                          class="text-sm font-black"
                          style={{ color: "#059669" }}
                        >
                          HAQIQIY RASMIY SERTIFIKAT TASDIQLANDI
                        </div>
                        <div class="text-xs text-sub">
                          Ushbu hujjat TypeX.uz serveri tomonidan{" "}
                          <span class="font-mono font-bold text-text">
                            {cert().id}
                          </span>{" "}
                          kodi bilan rasman berilgan.
                        </div>
                      </div>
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
                        onClick={() => window.print()}
                        class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-bold text-text"
                      >
                        <Fa icon="fa-print" />
                        <span>Chop etish / PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(
                            getVerifyUrl(cert().id),
                          );
                          showSuccessNotification("Havola nusxalandi!");
                        }}
                        class="inline-flex items-center gap-2 rounded-xl border border-sub/20 bg-bg px-4 py-2 text-xs font-bold text-text"
                      >
                        <Fa icon="fa-copy" />
                        <span>Nusxalash</span>
                      </button>
                    </div>
                  </div>

                  <CertificateCard cert={cert()} />
                </div>
              )}
            </Show>
          </Show>
        </Show>
      </div>
    </Page>
  );
}
