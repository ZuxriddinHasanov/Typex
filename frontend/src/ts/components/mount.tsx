import { QueryClientProvider } from "@tanstack/solid-query";
import { Component, JSXElement, Show, createEffect, createSignal } from "solid-js";
import { render } from "solid-js/web";

import { queryClient } from "../queries";
import { getActivePage } from "../states/core";
import { qsa } from "../utils/dom";
import { TypeXAdSlot } from "./common/TypeXAdSlot";
import { Theme } from "./core/Theme";
import { CommandlineHotkey } from "./hotkeys/CommandlineHotkey";
import { Footer } from "./layout/footer/Footer";
import { Header } from "./layout/header/Header";
import { Overlays } from "./layout/overlays/Overlays";
import { Modals } from "./modals/Modals";
import { NotFoundPage } from "./pages/404Page";
import { AboutPage } from "./pages/AboutPage";
import { AcademyPage } from "./pages/academy/AcademyPage";
import { AccountPage } from "./pages/account/AccountPage";
import { MyProfile } from "./pages/account/MyProfile";
import { CertificatesPage } from "./pages/certificates/CertificatesPage";
import { VerifyCertificatePage } from "./pages/certificates/VerifyCertificatePage";
import { CodeTypingPage } from "./pages/code/CodeTypingPage";
import { LandingPage } from "./pages/landing/LandingPage";
import { LeaderboardPage } from "./pages/leaderboard/LeaderboardPage";
import { PrivacyPolicyPage } from "./pages/legal/PrivacyPolicyPage";
import { SecurityPolicyPage } from "./pages/legal/SecurityPolicyPage";
import { TermsOfServicePage } from "./pages/legal/TermsOfServicePage";
import { LoginPage } from "./pages/login/LoginPage";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { OnboardingPage } from "./pages/onboarding/OnboardingPage";
import { ProfilePage } from "./pages/profile/ProfilePage";
import { SeoPage } from "./pages/seo/SeoPage";
import { Keymap } from "./pages/test/Keymap";
import { LiveStatsBar } from "./pages/test/LiveStatsBar";
import { TestModesNotice } from "./pages/test/modes-notice/TestModesNotice";
import { Monkey } from "./pages/test/Monkey";
import { TestConfig } from "./pages/test/TestConfig";
import { Popups } from "./popups/Popups";

/**
 * Custom non-Suspense dynamic module loader so heavy modules (Three.js 3D Games
 * and all 13 Admin pages) stay split out of the visitor bundle WITHOUT causing
 * SolidJS <Suspense> to hang on background TanStack Query API fetches.
 */
function createAsyncPage<P extends object = Record<string, never>>(
  loader: () => Promise<Component<P>>,
): Component<P> & { preload: () => void } {
  let cached: Component<P> | undefined;
  let promise: Promise<Component<P>> | null = null;

  const load = (): Promise<Component<P>> => {
    if (cached !== undefined) return Promise.resolve(cached);
    if (promise === null) {
      promise = loader().then((Comp) => {
        cached = Comp;
        return Comp;
      });
    }
    return promise;
  };

  const Wrapper = (props: P): JSXElement => {
    const [Comp, setComp] = createSignal<Component<P> | undefined>(cached);
    createEffect(() => {
      if (Comp() === undefined) {
        void load().then((resolved) => setComp(() => resolved));
      }
    });
    return (
      <Show when={Comp()}>
        {(Resolved) => Resolved()(props)}
      </Show>
    );
  };

  Wrapper.preload = (): void => {
    void load();
  };

  return Wrapper as Component<P> & { preload: () => void };
}

const GamesPage = createAsyncPage(() =>
  import("./pages/games/GamesPage").then((m) => m.GamesPage),
);
const AdminLoginPage = createAsyncPage(() =>
  import("./pages/login/AdminLoginPage").then((m) => m.AdminLoginPage),
);
const AdminDashboardPage = createAsyncPage(() =>
  import("./pages/admin/AdminDashboardPage").then((m) => m.AdminDashboardPage),
);
const AdminUsersPage = createAsyncPage(() =>
  import("./pages/admin/AdminUsersPage").then((m) => m.AdminUsersPage),
);
const AdminUserDetailPage = createAsyncPage(() =>
  import("./pages/admin/AdminUserDetailPage").then(
    (m) => m.AdminUserDetailPage,
  ),
);
const AdminContentPage = createAsyncPage(() =>
  import("./pages/admin/AdminContentPage").then((m) => m.AdminContentPage),
);
const AdminAnalyticsPage = createAsyncPage(() =>
  import("./pages/admin/AdminAnalyticsPage").then((m) => m.AdminAnalyticsPage),
);
const AdminAIPage = createAsyncPage(() =>
  import("./pages/admin/AdminAIPage").then((m) => m.AdminAIPage),
);
const AdminNotificationsPage = createAsyncPage(() =>
  import("./pages/admin/AdminNotificationsPage").then(
    (m) => m.AdminNotificationsPage,
  ),
);
const AdminAdsPage = createAsyncPage(() =>
  import("./pages/admin/AdminAdsPage").then((m) => m.AdminAdsPage),
);
const AdminGamesPage = createAsyncPage(() =>
  import("./pages/admin/AdminGamesPage").then((m) => m.AdminGamesPage),
);
const AdminCodePage = createAsyncPage(() =>
  import("./pages/admin/AdminCodePage").then((m) => m.AdminCodePage),
);
const AdminCertificatesPage = createAsyncPage(() =>
  import("./pages/admin/AdminCertificatesPage").then(
    (m) => m.AdminCertificatesPage,
  ),
);
const AdminSettingsPage = createAsyncPage(() =>
  import("./pages/admin/AdminSettingsPage").then((m) => m.AdminSettingsPage),
);

function RouteGate(props: { page: string; children: JSXElement }): JSXElement {
  return <Show when={getActivePage() === props.page}>{props.children}</Show>;
}

let prefetched = false;
function scheduleAdminPrefetch(): void {
  if (
    prefetched ||
    typeof window === "undefined" ||
    !window.location.pathname.startsWith("/boshqaruv-paneli-x9")
  ) {
    return;
  }
  prefetched = true;
  const run = (): void => {
    AdminDashboardPage.preload();
    AdminUsersPage.preload();
    AdminAnalyticsPage.preload();
    AdminAdsPage.preload();
    AdminGamesPage.preload();
    AdminCodePage.preload();
    AdminCertificatesPage.preload();
    AdminContentPage.preload();
    AdminNotificationsPage.preload();
    AdminSettingsPage.preload();
  };
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 1200 });
  } else {
    setTimeout(run, 600);
  }
}

const components: Record<string, () => JSXElement> = {
  admindashboardpage: () => (
    <RouteGate page="adminDashboard">
      <AdminDashboardPage />
    </RouteGate>
  ),
  adminuserspage: () => (
    <RouteGate page="adminUsers">
      <AdminUsersPage />
    </RouteGate>
  ),
  adminuserdetailpage: () => (
    <RouteGate page="adminUserDetail">
      {(() => {
        const match = location.pathname.match(
          /\/boshqaruv-paneli-x9\/users\/([^/]+)/,
        );
        return <AdminUserDetailPage uid={match?.[1] ?? ""} />;
      })()}
    </RouteGate>
  ),
  admincontentpage: () => (
    <RouteGate page="adminContent">
      <AdminContentPage />
    </RouteGate>
  ),
  adminanalyticspage: () => (
    <RouteGate page="adminAnalytics">
      <AdminAnalyticsPage />
    </RouteGate>
  ),
  adminalipage: () => (
    <RouteGate page="adminAi">
      <AdminAIPage />
    </RouteGate>
  ),
  adminnotificationspage: () => (
    <RouteGate page="adminNotifications">
      <AdminNotificationsPage />
    </RouteGate>
  ),
  adminadspage: () => (
    <RouteGate page="adminAds">
      <AdminAdsPage />
    </RouteGate>
  ),
  admingamespage: () => (
    <RouteGate page="adminGames">
      <AdminGamesPage />
    </RouteGate>
  ),
  admincodepage: () => (
    <RouteGate page="adminCode">
      <AdminCodePage />
    </RouteGate>
  ),
  admincertificatespage: () => (
    <RouteGate page="adminCertificates">
      <AdminCertificatesPage />
    </RouteGate>
  ),
  adminsettingspage: () => (
    <RouteGate page="adminSettings">
      <AdminSettingsPage />
    </RouteGate>
  ),
  adminloginpage: () => (
    <RouteGate page="adminLogin">
      <AdminLoginPage />
    </RouteGate>
  ),
  landingpage: () => (
    <RouteGate page="landing">
      <LandingPage />
    </RouteGate>
  ),
  footer: () => <Footer />,
  academypage: () => (
    <RouteGate page="academy">
      <AcademyPage />
    </RouteGate>
  ),
  codepage: () => (
    <RouteGate page="code">
      <CodeTypingPage />
    </RouteGate>
  ),
  gamespage: () => (
    <RouteGate page="games">
      <GamesPage />
    </RouteGate>
  ),
  certificatespage: () => (
    <RouteGate page="certificates">
      <CertificatesPage />
    </RouteGate>
  ),
  verifycertificatepage: () => (
    <RouteGate page="verifyCert">
      <VerifyCertificatePage />
    </RouteGate>
  ),
  aboutpage: () => (
    <RouteGate page="about">
      <AboutPage />
    </RouteGate>
  ),
  seopage: () => (
    <RouteGate page="seo">
      <SeoPage />
    </RouteGate>
  ),
  accountpage: () => (
    <RouteGate page="account">
      <AccountPage />
    </RouteGate>
  ),
  loginpage: () => (
    <RouteGate page="login">
      <LoginPage />
    </RouteGate>
  ),
  leaderboardpage: () => (
    <RouteGate page="leaderboards">
      <LeaderboardPage />
    </RouteGate>
  ),
  notificationspage: () => (
    <RouteGate page="notifications">
      <NotificationsPage />
    </RouteGate>
  ),
  profilepage: () => (
    <RouteGate page="profile">
      <ProfilePage />
    </RouteGate>
  ),
  myprofile: () => (
    <RouteGate page="account">
      <MyProfile />
    </RouteGate>
  ),
  modals: () => <Modals />,
  popups: () => <Popups />,
  overlays: () => <Overlays />,
  theme: () => <Theme />,
  header: () => <Header />,
  testconfig: () => <TestConfig />,
  livestatsbar: () => <LiveStatsBar />,
  commandlinehotkey: () => <CommandlineHotkey />,
  testmodesnotice: () => <TestModesNotice />,
  notfoundpage: () => (
    <RouteGate page="404">
      <NotFoundPage />
    </RouteGate>
  ),
  keymap: () => <Keymap />,
  monkey: () => <Monkey />,
  onboardingpage: () => (
    <RouteGate page="onboarding">
      <OnboardingPage />
    </RouteGate>
  ),
  privacypolicypage: () => (
    <RouteGate page="privacy">
      <PrivacyPolicyPage />
    </RouteGate>
  ),
  termsofservicepage: () => (
    <RouteGate page="terms">
      <TermsOfServicePage />
    </RouteGate>
  ),
  securitypolicypage: () => (
    <RouteGate page="security">
      <SecurityPolicyPage />
    </RouteGate>
  ),
  "ad-result": () => <TypeXAdSlot slotId="ad-result" class="mt-4" />,
  "ad-test-bottom": () => <TypeXAdSlot slotId="ad-test-bottom" class="mt-4" />,
};

function mountToMountpoint(name: string, component: () => JSXElement): void {
  for (const mountPoint of qsa(name)) {
    render(
      () => (
        <QueryClientProvider client={queryClient}>
          {component()}
        </QueryClientProvider>
      ),
      mountPoint.native,
    );
  }
}

export function mountComponents(): void {
  for (const [query, component] of Object.entries(components)) {
    try {
      mountToMountpoint(`mount[data-component=${query}]`, component);
    } catch (e) {
      console.error(`Failed to mount ${query}`, e);
    }
  }
  scheduleAdminPrefetch();
}
