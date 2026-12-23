import { QueryClientProvider } from "@tanstack/solid-query";
import { JSXElement, Show } from "solid-js";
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
import { CodeTypingPage } from "./pages/code/CodeTypingPage";
import { CertificatesPage } from "./pages/certificates/CertificatesPage";
import { VerifyCertificatePage } from "./pages/certificates/VerifyCertificatePage";
import { GamesPage } from "./pages/games/GamesPage";
import { SeoPage } from "./pages/seo/SeoPage";
import { AccountPage } from "./pages/account/AccountPage";
import { MyProfile } from "./pages/account/MyProfile";
import { AdminAdsPage } from "./pages/admin/AdminAdsPage";
import { AdminCodePage } from "./pages/admin/AdminCodePage";
import { AdminAIPage } from "./pages/admin/AdminAIPage";
import { AdminAnalyticsPage } from "./pages/admin/AdminAnalyticsPage";
import { AdminCertificatesPage } from "./pages/admin/AdminCertificatesPage";
import { AdminContentPage } from "./pages/admin/AdminContentPage";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdminGamesPage } from "./pages/admin/AdminGamesPage";
import { AdminNotificationsPage } from "./pages/admin/AdminNotificationsPage";
import { AdminSettingsPage } from "./pages/admin/AdminSettingsPage";
import { AdminUserDetailPage } from "./pages/admin/AdminUserDetailPage";
import { AdminUsersPage } from "./pages/admin/AdminUsersPage";
import { LandingPage } from "./pages/landing/LandingPage";
import { LeaderboardPage } from "./pages/leaderboard/LeaderboardPage";
import { NotificationsPage } from "./pages/notifications/NotificationsPage";
import { PrivacyPolicyPage } from "./pages/legal/PrivacyPolicyPage";
import { SecurityPolicyPage } from "./pages/legal/SecurityPolicyPage";
import { TermsOfServicePage } from "./pages/legal/TermsOfServicePage";
import { AdminLoginPage } from "./pages/login/AdminLoginPage";
import { LoginPage } from "./pages/login/LoginPage";
import { OnboardingPage } from "./pages/onboarding/OnboardingPage";
import { ProfilePage } from "./pages/profile/ProfilePage";
import { Keymap } from "./pages/test/Keymap";
import { LiveStatsBar } from "./pages/test/LiveStatsBar";
import { TestModesNotice } from "./pages/test/modes-notice/TestModesNotice";
import { Monkey } from "./pages/test/Monkey";
import { TestConfig } from "./pages/test/TestConfig";
import { Popups } from "./popups/Popups";

const components: Record<string, () => JSXElement> = {
  admindashboardpage: () => (
    <Show when={getActivePage() === "adminDashboard"}>
      <AdminDashboardPage />
    </Show>
  ),
  adminuserspage: () => (
    <Show when={getActivePage() === "adminUsers"}>
      <AdminUsersPage />
    </Show>
  ),
  adminuserdetailpage: () => (
    <Show when={getActivePage() === "adminUserDetail"}>
      {(() => {
        const match = location.pathname.match(
          /\/boshqaruv-paneli-x9\/users\/([^/]+)/,
        );
        return <AdminUserDetailPage uid={match?.[1] ?? ""} />;
      })()}
    </Show>
  ),
  admincontentpage: () => (
    <Show when={getActivePage() === "adminContent"}>
      <AdminContentPage />
    </Show>
  ),
  adminanalyticspage: () => (
    <Show when={getActivePage() === "adminAnalytics"}>
      <AdminAnalyticsPage />
    </Show>
  ),
  adminalipage: () => (
    <Show when={getActivePage() === "adminAi"}>
      <AdminAIPage />
    </Show>
  ),
  adminnotificationspage: () => (
    <Show when={getActivePage() === "adminNotifications"}>
      <AdminNotificationsPage />
    </Show>
  ),
  adminadspage: () => (
    <Show when={getActivePage() === "adminAds"}>
      <AdminAdsPage />
    </Show>
  ),
  admingamespage: () => (
    <Show when={getActivePage() === "adminGames"}>
      <AdminGamesPage />
    </Show>
  ),
  admincodepage: () => (
    <Show when={getActivePage() === "adminCode"}>
      <AdminCodePage />
    </Show>
  ),
  admincertificatespage: () => (
    <Show when={getActivePage() === "adminCertificates"}>
      <AdminCertificatesPage />
    </Show>
  ),
  adminsettingspage: () => (
    <Show when={getActivePage() === "adminSettings"}>
      <AdminSettingsPage />
    </Show>
  ),
  adminloginpage: () => (
    <Show when={getActivePage() === "adminLogin"}>
      <AdminLoginPage />
    </Show>
  ),
  landingpage: () => <LandingPage />,
  footer: () => <Footer />,
  academypage: () => (
    <Show when={getActivePage() === "academy"}>
      <AcademyPage />
    </Show>
  ),
  codepage: () => (
    <Show when={getActivePage() === "code"}>
      <CodeTypingPage />
    </Show>
  ),
  gamespage: () => (
    <Show when={getActivePage() === "games"}>
      <GamesPage />
    </Show>
  ),
  certificatespage: () => (
    <Show when={getActivePage() === "certificates"}>
      <CertificatesPage />
    </Show>
  ),
  verifycertificatepage: () => (
    <Show when={getActivePage() === "verifyCert"}>
      <VerifyCertificatePage />
    </Show>
  ),
  aboutpage: () => <AboutPage />,
  seopage: () => <SeoPage />,
  accountpage: () => <AccountPage />,
  loginpage: () => <LoginPage />,
  leaderboardpage: () => <LeaderboardPage />,
  notificationspage: () => <NotificationsPage />,
  profilepage: () => <ProfilePage />,
  myprofile: () => <MyProfile />,
  modals: () => <Modals />,
  popups: () => <Popups />,
  overlays: () => <Overlays />,
  theme: () => <Theme />,
  header: () => <Header />,
  testconfig: () => <TestConfig />,
  livestatsbar: () => <LiveStatsBar />,
  commandlinehotkey: () => <CommandlineHotkey />,
  testmodesnotice: () => <TestModesNotice />,
  notfoundpage: () => <NotFoundPage />,
  keymap: () => <Keymap />,
  monkey: () => <Monkey />,
  onboardingpage: () => <OnboardingPage />,
  privacypolicypage: () => <PrivacyPolicyPage />,
  termsofservicepage: () => <TermsOfServicePage />,
  securitypolicypage: () => <SecurityPolicyPage />,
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
}

