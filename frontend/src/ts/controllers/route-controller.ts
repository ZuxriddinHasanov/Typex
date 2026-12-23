import * as PageController from "./page-controller";
import * as PageTransition from "../legacy-states/page-transition";
import { isAuthAvailable } from "../firebase";
import { isAuthenticated } from "../states/core";
import * as TestState from "../test/test-state";
import { navigationEvent, type NavigateOptions } from "../events/navigation";
import { authEvent } from "../events/auth";
import { isDevEnvironment } from "../utils/env";
import { getStoredToken } from "../utils/custom-auth";

function isAdminTokenStored(): boolean {
  const token = getStoredToken();
  if (token === null) return false;
  try {
    const payloadPart = token.split(".")[1];
    if (!payloadPart) return false;
    const base64 = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(atob(padded)) as {
      admin?: unknown;
      exp?: unknown;
    };
    if (payload.admin !== true) return false;
    if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function loadAdminPage(
  page: Parameters<typeof PageController.change>[0],
  options: NavigateOptions,
  params?: Record<string, string>,
): Promise<void> {
  if (!isAdminTokenStored()) {
    await navigate("/boshqaruv-paneli-x9", options);
    return;
  }
  await PageController.change(page, params ? { ...options, params } : options);
}

//source: https://www.youtube.com/watch?v=OstALBk-jTc
// https://www.youtube.com/watch?v=OstALBk-jTc

function pathToRegex(path: string): RegExp {
  return new RegExp(`^${path.replace(/\//g, "\\/").replace(/:\w+/g, "(.+)")}\\/?$`);
}

function getParams(match: {
  route: Route;
  result: RegExpMatchArray;
}): Record<string, string> {
  const values = match.result.slice(1);
  const keys = Array.from(match.route.path.matchAll(/:(\w+)/g)).map(
    (result) => result[1],
  );

  const a = keys.map((key, index) => [key, values[index]]);
  return Object.fromEntries(a) as Record<string, string>;
}

type Route = {
  path: string;
  load: (
    params: Record<string, string>,
    navigateOptions: NavigateOptions,
  ) => Promise<void>;
};

const route404: Route = {
  path: "404",
  load: async (_params, options) => {
    await PageController.change("404", options);
  },
};

// NOTE: whenever adding a route add the pathname to the `firebase.json` rewrite rule
const routes: Route[] = [
  {
    path: "/",
    load: async (_params, options) => {
      await PageController.change("test", options);
    },
  },
  {
    path: "/landing",
    load: async (_params, options) => {
      await PageController.change("landing", options);
    },
  },
  {
    path: "/seo-typing-test",
    load: async (_params, options) => {
      await PageController.change("seo", options);
    },
  },
  {
    path: "/test",
    load: async (_params, options) => {
      await PageController.change("test", options);
    },
  },
  {
    path: "/academy",
    load: async (_params, options) => {
      await PageController.change("academy", options);
    },
  },
  {
    path: "/code",
    load: async (_params, options) => {
      await PageController.change("code", options);
    },
  },
  {
    path: "/games",
    load: async (_params, options) => {
      await PageController.change("games", options);
    },
  },
  {
    path: "/certificates",
    load: async (_params, options) => {
      await PageController.change("certificates", options);
    },
  },
  {
    path: "/verify/:id",
    load: async (params, options) => {
      await PageController.change("verifyCert", { ...options, params });
    },
  },
  {
    path: "/verify",
    load: async (_params, options) => {
      const sp = new URLSearchParams(window.location.search);
      if (sp.has("code") || sp.has("state")) {
        await PageController.change("test", options);
        return;
      }
      const queryId = sp.get("id") ?? "";
      await PageController.change("verifyCert", {
        ...options,
        params: queryId ? { id: queryId } : undefined,
      });
    },
  },
  {
    path: "/notifications",
    load: async (_params, options) => {
      await PageController.change("notifications", options);
    },
  },
  {
    path: "/leaderboards",
    load: async (_params, options) => {
      await PageController.change("leaderboards", options);
    },
  },
  {
    path: "/about",
    load: async (_params, options) => {
      await PageController.change("about", options);
    },
  },
  {
    path: "/privacy-policy",
    load: async (_params, options) => {
      await PageController.change("privacy", options);
    },
  },
  {
    path: "/terms-of-service",
    load: async (_params, options) => {
      await PageController.change("terms", options);
    },
  },
  {
    path: "/security-policy",
    load: async (_params, options) => {
      await PageController.change("security", options);
    },
  },
  {
    path: "/login",
    load: async (_params, options) => {
      if (isAuthenticated()) {
        await navigate("/onboarding", options);
        return;
      }
      await PageController.change("login", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9",
    load: async (_params, options) => {
      await PageController.change("adminLogin", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/dashboard",
    load: async (_params, options) => {
      await loadAdminPage("adminDashboard", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/users",
    load: async (_params, options) => {
      await loadAdminPage("adminUsers", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/users/:uid",
    load: async (params, options) => {
      await loadAdminPage("adminUserDetail", options, params);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/content",
    load: async (_params, options) => {
      await loadAdminPage("adminContent", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/analytics",
    load: async (_params, options) => {
      await loadAdminPage("adminAnalytics", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/ai",
    load: async (_params, options) => {
      await loadAdminPage("adminAi", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/notifications",
    load: async (_params, options) => {
      await loadAdminPage("adminNotifications", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/ads",
    load: async (_params, options) => {
      await loadAdminPage("adminAds", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/games",
    load: async (_params, options) => {
      await loadAdminPage("adminGames", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/code",
    load: async (_params, options) => {
      await loadAdminPage("adminCode", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/certificates",
    load: async (_params, options) => {
      await loadAdminPage("adminCertificates", options);
    },
  },
  {
    path: "/boshqaruv-paneli-x9/settings",
    load: async (_params, options) => {
      await loadAdminPage("adminSettings", options);
    },
  },
  {
    path: "/onboarding",
    load: async (_params, options) => {
      if (!isAuthAvailable() && !isDevEnvironment()) {
        await navigate("/", options);
        return;
      }
      if (!isAuthenticated()) {
        await navigate("/login", options);
        return;
      }
      if (localStorage.getItem("typeuz_onboarding_done") !== null) {
        await navigate("/account", options);
        return;
      }
      await PageController.change("onboarding", options);
    },
  },
  {
    path: "/account",
    load: async (_params, options) => {
      if (!isAuthAvailable() && !isDevEnvironment()) {
        await navigate("/", options);
        return;
      }
      if (!isAuthenticated()) {
        await navigate("/login", options);
        return;
      }
      await PageController.change("account", options);
    },
  },
  {
    path: "/profile/:uidOrName",
    load: async (params, options) => {
      await PageController.change("profile", { ...options, params });
    },
  },
];

export async function navigate(
  url = window.location.pathname +
    window.location.search +
    window.location.hash,
  options = {} as NavigateOptions,
): Promise<void> {
  if (
    !options.force &&
    (TestState.testRestarting ||
      TestState.resultCalculating ||
      PageTransition.get())
  ) {
    console.debug(
      `navigate: ${url} ignored, page is busy (testRestarting: ${
        TestState.testRestarting
      }, resultCalculating: ${
        TestState.resultCalculating
      }, pageTransition: ${PageTransition.get()})`,
    );
    return;
  }

  url = url.replace(/\/$/, "");
  if (url === "") url = "/";

  // only push to history if we're navigating to a different URL
  const currentUrl = new URL(window.location.href);
  const targetUrl = new URL(url, window.location.origin);

  if (
    currentUrl.pathname + currentUrl.search + currentUrl.hash !==
    targetUrl.pathname + targetUrl.search + targetUrl.hash
  ) {
    history.pushState(null, "", url);
  }

  await router(options);
}

async function router(options = {} as NavigateOptions): Promise<void> {
  const matches = routes.map((r) => {
    return {
      route: r,
      result: location.pathname.match(pathToRegex(r.path)),
    };
  });

  const match = matches.find((m) => m.result !== null) as {
    route: Route;
    result: RegExpMatchArray;
  };

  if (match === undefined) {
    await route404.load(
      {},
      {
        force: true,
      },
    );
    return;
  }

  await match.route.load(getParams(match), options);
}

window.addEventListener("popstate", () => {
  void router();
});

document.addEventListener("DOMContentLoaded", () => {
  document.body.addEventListener("click", (e) => {
    const link = (e.target as HTMLElement).closest<HTMLAnchorElement>(
      "[router-link]",
    );
    if (link) {
      e.preventDefault();
      void navigate(link.getAttribute("href") ?? link.pathname);
    }
  });
});

navigationEvent.subscribe(({ url, options }) => {
  void navigate(url, options);
});

authEvent.subscribe((event) => {
  if (event.type === "authStateChanged") {
    let keyframes = [
      {
        percentage: 90,
        durationMs: 1000,
        text: "Downloading user data...",
      },
    ];

    //undefined means navigate to whatever the current window.location.pathname is
    void navigate(undefined, {
      force: true,
      loadingOptions: {
        loadingMode: () => {
          return "none";
        },
        loadingPromise: async () => {
          await event.data.loadPromise;
        },
        style: "bar",
        keyframes: keyframes,
      },
    }).finally(() => {
      document.body.classList.remove("loading");
    });
  }
});

