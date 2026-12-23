import { QueryClientProvider } from "@tanstack/solid-query";
import { JSXElement, Show, Suspense, lazy } from "solid-js";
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
import { Keymap } from "./pages/test/Keymap";
import { LiveStatsBar } from "./pages/test/LiveStatsBar";
import { TestModesNotice } from "./pages/test/modes-notice/TestModesNotice";
import { Monkey } from "./pages/test/Monkey";
import { TestConfig } from "./pages/test/TestConfig";
import { Popups } from "./popups/Popups";

// Code-split secondary pages & Admin Panel so initial page load stays ultra-fast
const LandingPage = lazy(() =>
  import("./pages/landing/LandingPage").then((m) => ({ default: m.LandingPage })),
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage })),
);
const AcademyPage = lazy(() =>
  import("./pages/academy/AcademyPage").then((m) => ({ default: m.AcademyPage })),
);
const CodeTypingPage = lazy(() =>
  import("./pages/code/CodeTypingPage").then((m) => ({
    default: m.CodeTypingPage,
  })),
);
const GamesPage = lazy(() =>
  import("./pages/games/GamesPage").then((m) => ({ default: m.GamesPage })),
);
const CertificatesPage = lazy(() =>
  import("./pages/certificates/CertificatesPage").then((m) => ({
    default: m.CertificatesPage,
  })),
);
const VerifyCertificatePage = lazy(() =>
  import("./pages/certificates/VerifyCertificatePage").then((m) => ({
    default: m.VerifyCertificatePage,
  })),
);
const LeaderboardPage = lazy(() =>
  import("./pages/leaderboard/LeaderboardPage").then((m) => ({
    default: m.LeaderboardPage,
  })),
);
const SeoPage = lazy(() =>
  import("./pages/seo/SeoPage").then((m) => ({ default: m.SeoPage })),
);
const AccountPage = lazy(() =>
  import("./pages/account/AccountPage").then((m) => ({ default: m.AccountPage })),
);
const MyProfile = lazy(() =>
  import("./pages/account/MyProfile").then((m) => ({ default: m.MyProfile })),
);
const LoginPage = lazy(() =>
  import("./pages/login/LoginPage").then((m) => ({ default: m.LoginPage })),
);
const OnboardingPage = lazy(() =>
  import("./pages/onboarding/OnboardingPage").then((m) => ({
    default: m.OnboardingPage,
  })),
);
const NotificationsPage = lazy(() =>
  import("./pages/notifications/NotificationsPage").then((m) => ({
    default: m.NotificationsPage,
  })),
);
const ProfilePage = lazy(() =>
  import("./pages/profile/ProfilePage").then((m) => ({ default: m.ProfilePage })),
);
const NotFoundPage = lazy(() =>
  import("./pages/404Page").then((m) => ({ default: m.NotFoundPage })),
);
const PrivacyPolicyPage = lazy(() =>
  import("./pages/legal/PrivacyPolicyPage").then((m) => ({
    default: m.PrivacyPolicyPage,
  })),
);
const TermsOfServicePage = lazy(() =>
  import("./pages/legal/TermsOfServicePage").then((m) => ({
    default: m.TermsOfServicePage,
  })),
);
const SecurityPolicyPage = lazy(() =>
  import("./pages/legal/SecurityPolicyPage").then((m) => ({
    default: m.SecurityPolicyPage,
  })),
);

// Lazy-loaded Admin Panel routes (never downloaded by regular typing visitors)
const AdminLoginPage = lazy(() =>
  import("./pages/login/AdminLoginPage").then((m) => ({
    default: m.AdminLoginPage,
  })),
);
const AdminDashboardPage = lazy(() =>
  import("./pages/admin/AdminDashboardPage").then((m) => ({
    default: m.AdminDashboardPage,
  })),
);
const AdminUsersPage = lazy(() =>
  import("./pages/admin/AdminUsersPage").then((m) => ({
    default: m.AdminUsersPage,
  })),
);
const AdminUserDetailPage = lazy(() =>
  import("./pages/admin/AdminUserDetailPage").then((m) => ({
    default: m.AdminUserDetailPage,
  })),
);
const AdminContentPage = lazy(() =>
  import("./pages/admin/AdminContentPage").then((m) => ({
    default: m.AdminContentPage,
  })),
);
const AdminAnalyticsPage = lazy(() =>
  import("./pages/admin/AdminAnalyticsPage").then((m) => ({
    default: m.AdminAnalyticsPage,
  })),
);
const AdminAIPage = lazy(() =>
  import("./pages/admin/AdminAIPage").then((m) => ({ default: m.AdminAIPage })),
);
const AdminNotificationsPage = lazy(() =>
  import("./pages/admin/AdminNotificationsPage").then((m) => ({
    default: m.AdminNotificationsPage,
  })),
);
const AdminAdsPage = lazy(() =>
  import("./pages/admin/AdminAdsPage").then((m) => ({ default: m.AdminAdsPage })),
);
const AdminGamesPage = lazy(() =>
  import("./pages/admin/AdminGamesPage").then((m) => ({
    default: m.AdminGamesPage,
  })),
);
const AdminCodePage = lazy(() =>
  import("./pages/admin/AdminCodePage").then((m) => ({
    default: m.AdminCodePage,
  })),
);
const AdminCertificatesPage = lazy(() =>
  import("./pages/admin/AdminCertificatesPage").then((m) => ({
    default: m.AdminCertificatesPage,
  })),
);
const AdminSettingsPage = lazy(() =>
  import("./pages/admin/AdminSettingsPage").then((m) => ({
    default: m.AdminSettingsPage,
  })),
);

function RouteSkeleton(): JSXElement {
  return (
    <div class="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-8 animate-pulse">
      <div class="h-10 w-56 rounded-2xl bg-sub-alt/70"></div>
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div class="h-36 rounded-2xl bg-sub-alt/60"></div>
        <div class="h-36 rounded-2xl bg-sub-alt/75"></div>
        <div class="h-36 rounded-2xl bg-sub-alt/60"></div>
      </div>
      <div class="h-56 w-full rounded-3xl bg-sub-alt/50"></div>
    </div>
  );
}

let prefetched = false;
function scheduleIdlePrefetch(): void {
  if (prefetched || typeof window === "undefined") return;
  prefetched = true;

  const run = (): void => {
    if (window.location.pathname.startsWith("/boshqaruv-paneli-x9")) {
      void AdminDashboardPage.preload();
      void AdminUsersPage.preload();
      void AdminAnalyticsPage.preload();
      void AdminAdsPage.preload();
      void AdminGamesPage.preload();
      void AdminCodePage.preload();
      void AdminCertificatesPage.preload();
      void AdminContentPage.preload();
      void AdminNotificationsPage.preload();
      void AdminSettingsPage.preload();
      return;
    }
    void LandingPage.preload();
    void AcademyPage.preload();
    void CodeTypingPage.preload();
    void LeaderboardPage.preload();
    void CertificatesPage.preload();
    void AboutPage.preload();
    void GamesPage.preload();
  };

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(run, { timeout: 1500 });
  } else {
    setTimeout(run, 900);
  }
}

function LazyRoute(props: { page: string; children: JSXElement }): JSXElement {
  return (
    <Show when={getActivePage() === props.page}>
      <Suspense fallback={<RouteSkeleton />}>{props.children}</Suspense>
    </Show>
  );
}

const components: Record<string, () => JSXElement> = {
  admindashboardpage: () => (
    <LazyRoute page="adminDashboard">
      <AdminDashboardPage />
    </LazyRoute>
  ),
  adminuserspage: () => (
    <LazyRoute page="adminUsers">
      <AdminUsersPage />
    </LazyRoute>
  ),
  adminuserdetailpage: () => (
    <LazyRoute page="adminUserDetail">
      {(() => {
        const match = location.pathname.match(
          /\/boshqaruv-paneli-x9\/users\/([^/]+)/,
        );
        return <AdminUserDetailPage uid={match?.[1] ?? ""} />;
      })()}
    </LazyRoute>
  ),
  admincontentpage: () => (
    <LazyRoute page="adminContent">
      <AdminContentPage />
    </LazyRoute>
  ),
  adminanalyticspage: () => (
    <LazyRoute page="adminAnalytics">
      <AdminAnalyticsPage />
    </LazyRoute>
  ),
  adminalipage: () => (
    <LazyRoute page="adminAi">
      <AdminAIPage />
    </LazyRoute>
  ),
  adminnotificationspage: () => (
    <LazyRoute page="adminNotifications">
      <AdminNotificationsPage />
    </LazyRoute>
  ),
  adminadspage: () => (
    <LazyRoute page="adminAds">
      <AdminAdsPage />
    </LazyRoute>
  ),
  admingamespage: () => (
    <LazyRoute page="adminGames">
      <AdminGamesPage />
    </LazyRoute>
  ),
  admincodepage: () => (
    <LazyRoute page="adminCode">
      <AdminCodePage />
    </LazyRoute>
  ),
  admincertificatespage: () => (
    <LazyRoute page="adminCertificates">
      <AdminCertificatesPage />
    </LazyRoute>
  ),
  adminsettingspage: () => (
    <LazyRoute page="adminSettings">
      <AdminSettingsPage />
    </LazyRoute>
  ),
  adminloginpage: () => (
    <LazyRoute page="adminLogin">
      <AdminLoginPage />
    </LazyRoute>
  ),
  landingpage: () => (
    <LazyRoute page="landing">
      <LandingPage />
    </LazyRoute>
  ),
  footer: () => <Footer />,
  academypage: () => (
    <LazyRoute page="academy">
      <AcademyPage />
    </LazyRoute>
  ),
  codepage: () => (
    <LazyRoute page="code">
      <CodeTypingPage />
    </LazyRoute>
  ),
  gamespage: () => (
    <LazyRoute page="games">
      <GamesPage />
    </LazyRoute>
  ),
  certificatespage: () => (
    <LazyRoute page="certificates">
      <CertificatesPage />
    </LazyRoute>
  ),
  verifycertificatepage: () => (
    <LazyRoute page="verifyCert">
      <VerifyCertificatePage />
    </LazyRoute>
  ),
  aboutpage: () => (
    <LazyRoute page="about">
      <AboutPage />
    </LazyRoute>
  ),
  seopage: () => (
    <LazyRoute page="seo">
      <SeoPage />
    </LazyRoute>
  ),
  accountpage: () => (
    <LazyRoute page="account">
      <AccountPage />
    </LazyRoute>
  ),
  loginpage: () => (
    <LazyRoute page="login">
      <LoginPage />
    </LazyRoute>
  ),
  leaderboardpage: () => (
    <LazyRoute page="leaderboards">
      <LeaderboardPage />
    </LazyRoute>
  ),
  notificationspage: () => (
    <LazyRoute page="notifications">
      <NotificationsPage />
    </LazyRoute>
  ),
  profilepage: () => (
    <LazyRoute page="profile">
      <ProfilePage />
    </LazyRoute>
  ),
  myprofile: () => (
    <LazyRoute page="account">
      <MyProfile />
    </LazyRoute>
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
    <LazyRoute page="404">
      <NotFoundPage />
    </LazyRoute>
  ),
  keymap: () => <Keymap />,
  monkey: () => <Monkey />,
  onboardingpage: () => (
    <LazyRoute page="onboarding">
      <OnboardingPage />
    </LazyRoute>
  ),
  privacypolicypage: () => (
    <LazyRoute page="privacy">
      <PrivacyPolicyPage />
    </LazyRoute>
  ),
  termsofservicepage: () => (
    <LazyRoute page="terms">
      <TermsOfServicePage />
    </LazyRoute>
  ),
  securitypolicypage: () => (
    <LazyRoute page="security">
      <SecurityPolicyPage />
    </LazyRoute>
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
  scheduleIdlePrefetch();
}
