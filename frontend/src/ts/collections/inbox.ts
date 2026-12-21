import { AllRewards, MonkeyMail } from "@typeuz/schemas/users";
import { queryCollectionOptions } from "@tanstack/query-db-collection";
import {
  createCollection,
  createPacedMutations,
  eq,
  MutationFnParams,
  not,
  useLiveQuery,
} from "@tanstack/solid-db";
import { Accessor, createSignal, createRoot, createEffect } from "solid-js";
import Ape from "../ape";
import { navigate } from "../controllers/route-controller";
import { queryClient } from "../queries";
import { baseKey } from "../queries/utils/keys";
import { isAuthenticated } from "../states/core";
import { flushDebounceStrategy } from "./utils/flushDebounceStrategy";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../states/notifications";
import * as BadgeController from "../controllers/badge-controller";
import { addBadge, addXp } from "../db";

const flushStrategy = flushDebounceStrategy({ maxWait: 1000 * 60 * 5 });
export function applyPendingInboxActions(): void {
  flushStrategy.flush();
}

const queryKeys = {
  root: () => [...baseKey("inbox", { isUserSpecific: true })],
};

const [maxMailboxSize, setMaxMailboxSize] = createSignal(0);

export { maxMailboxSize };
import { getStoredToken } from "../utils/custom-auth";
import { envConfig } from "virtual:env-config";
export const [hasUnreadInbox, setHasUnreadInbox] = createSignal(false);

let ws: WebSocket | null = null;
function initWs() {
  if (ws) return;
  const token = getStoredToken();
  if (!token) return;
  const backendWsUrl = envConfig.backendUrl.replace('http', 'ws');
  ws = new WebSocket(backendWsUrl + '?token=' + token);
    console.log('WS connecting...');
  ws.onmessage = (e) => {
    try {
      const data = JSON.parse(e.data);
      if (data.type === 'NEW_INBOX') {
          console.log('WS received NEW_INBOX');
        refetchInboxCollection().catch(console.error);
      }
    } catch(e) {}
  };
  ws.onclose = () => { ws = null; setTimeout(() => { if (isAuthenticated()) initWs(); }, 5000); };
}

if (typeof window !== 'undefined') {
  createRoot(() => {
    createEffect(() => {
      if (isAuthenticated()) {
        initWs();
        refetchInboxCollection().catch(console.error);
      } else {
        if (ws) {
          ws.close();
          ws = null;
        }
      }
    });
  });
}
export const [unreadInboxCount, setUnreadInboxCount] = createSignal(0);
export type InboxItem = Omit<MonkeyMail, "read"> & {
  status: "unclaimed" | "unread" | "read" | "deleted";
};
let lastKnownInboxIds = new Set<string>();

const inboxCollection = createCollection(
  queryCollectionOptions({
    staleTime: 1000 * 60 * 5,
    queryKey: queryKeys.root(),
    enabled: isAuthenticated,
    queryFn: async () => {
      const addStatus = (item: MonkeyMail): InboxItem => ({
        ...item,
        status:
          item.rewards.length > 0 && !item.read
            ? "unclaimed"
            : item.read
              ? "read"
              : "unread",
      });

      const response = await Ape.users.getInbox();
      if (response.status !== 200) {
        showErrorNotification(
          `Error fetching user inbox: ${response.body.message}`,
        );
        throw new Error(`Error fetching user inbox: ${response.body.message}`);
      }

      const data = response.body.data.inbox.map(addStatus);

      if (lastKnownInboxIds.size > 0) {
        let hasNew = false;
        for (const item of data) {
          if (!lastKnownInboxIds.has(item.id)) {
            hasNew = true;
          }
        }
        if (hasNew) {
          showSuccessNotification(
            "Sizga yangi xabar keldi! Inboxni tekshiring.",
            {
              customTitle: "Yangi xabar", customIcon: "envelope", durationMs: 8000, important: true,
              onDismiss: (reason) => { if (reason === 'click') { void navigate('/notifications'); } },
            },
          );
          if ("Notification" in window) {
            if (Notification.permission === "granted") {
              new Notification("Yangi xabar (TypeUZ)", {
                body: "Sizga yangi xabar keldi! Inboxni tekshiring.",
              });
            } else if (Notification.permission !== "denied") {
              Notification.requestPermission().then(permission => {
                if (permission === "granted") {
                  new Notification("Yangi xabar (TypeUZ)", {
                    body: "Sizga yangi xabar keldi! Inboxni tekshiring.",
                  });
                }
              });
            }
          }
        }
      }
      lastKnownInboxIds.clear();
      data.forEach((item) => lastKnownInboxIds.add(item.id));

      setMaxMailboxSize(response.body.data.maxMail);
    setHasUnreadInbox(data.some(it => it.status === 'unread' || it.status === 'unclaimed'));
      setUnreadInboxCount(data.filter(it => it.status === 'unread' || it.status === 'unclaimed').length);
      return data;
    },
    queryClient,
    getKey: (it) => it.id,
  }),
);

setInterval(() => {
  if (isAuthenticated() && document.visibilityState === "visible") {
    refetchInboxCollection().catch(console.error);
  }
}, 5 * 60 * 1000);

export async function refetchInboxCollection(): Promise<void> {
  try {
    const response = await Ape.users.getInbox();
    if (response.status === 200) {
      const rawData = response.body.data.inbox;
      
      const addStatus = (item: MonkeyMail): InboxItem => ({
        ...item,
        status: item.rewards.length > 0 && !item.read ? "unclaimed" : item.read ? "read" : "unread",
      });
      const data = rawData.map(addStatus);
      
      const hasUnread = data.some(it => it.status === "unread" || it.status === "unclaimed");
      const unreadCount = data.filter(it => it.status === "unread" || it.status === "unclaimed").length;
      
      setHasUnreadInbox(hasUnread);
      setUnreadInboxCount(unreadCount);
      
      queryClient.setQueryData(queryKeys.root(), data);
      
      if (lastKnownInboxIds.size > 0) {
        let hasNew = false;
        for (const item of data) {
          if (!lastKnownInboxIds.has(item.id)) {
            hasNew = true;
          }
        }
        if (hasNew) {
          showSuccessNotification("Sizga yangi xabar keldi! Inboxni tekshiring.", {
            customTitle: "Yangi xabar", customIcon: "envelope", durationMs: 8000, important: true,
            onDismiss: (reason) => { if (reason === 'click') { void navigate('/notifications'); } },
          });
        }
      }
      
      lastKnownInboxIds.clear();
      data.forEach((item) => lastKnownInboxIds.add(item.id));
    }
  } catch (e) {
    console.error("Failed to fetch inbox manually:", e);
  }
}

const inboxItemIdsToClaim: string[] = [];
export const mutateInboxItem = createPacedMutations<
  Pick<InboxItem, "id" | "status">,
  InboxItem
>({
  onMutate: ({ id, status }) => {
    inboxCollection.update(id, (old) => {
      if (old.status === "unclaimed") {
        inboxItemIdsToClaim.push(old.id);
      }
      old.status = status;
    });
  },
  mutationFn: async (changes) => {
    await flushPendingChanges(changes);

    const allRewards: AllRewards[] = changes.transaction.mutations
      .map((it) => it.modified)
      .filter((it) => inboxItemIdsToClaim.includes(it.id))
      .flatMap((it) => it.rewards);
    inboxItemIdsToClaim.length = 0;
    claimRewards(allRewards);
  },
  strategy: flushStrategy.strategy,
});

function claimRewards(pendingRewards: AllRewards[]): void {
  if (pendingRewards.length === 0) return;

  let totalXp = 0;
  const badgeNames: string[] = [];
  for (const reward of pendingRewards) {
    if (reward.type === "xp") {
      totalXp += reward.item;
    } else if (reward.type === "badge") {
      const badge = BadgeController.getById(reward.item.id);
      if (badge) {
        badgeNames.push(badge.name);
        addBadge(reward.item);
      }
    }
  }
  if (totalXp > 0) {
    addXp(totalXp);
  }

  if (badgeNames.length > 0) {
    showSuccessNotification(
      `New badge${badgeNames.length > 1 ? "s" : ""} unlocked: ${badgeNames.join(", ")}`,
      { durationMs: 5000, customTitle: "Reward", customIcon: "gift" },
    );
  }
}

export function claimAllInboxItems(): void {
  setHasUnreadInbox(false);
  setUnreadInboxCount(0);
  inboxCollection.forEach((it) => {
    if (it.status === "unclaimed") {
      mutateInboxItem({ id: it.id, status: "read" });
    }
  });
  applyPendingInboxActions();
}

export function readAllInboxItems(): void {
  setHasUnreadInbox(false);
  setUnreadInboxCount(0);
  inboxCollection.forEach((it) => {
    if (it.status === "unread" || it.status === "unclaimed") {
      mutateInboxItem({ id: it.id, status: "read" });
    }
  });
  applyPendingInboxActions();
}

export function deleteAllInboxItems(): void {
  inboxCollection.forEach((it) => {
    if (it.status === "unread" || it.status === "read") {
      mutateInboxItem({ id: it.id, status: "deleted" });
    }
  });
  applyPendingInboxActions();
}

async function flushPendingChanges({
  transaction,
}: MutationFnParams<InboxItem>): Promise<unknown> {
  const updatedStatus = Object.groupBy(
    transaction.mutations.map((it) => it.modified),
    (it) => it.status,
  );

  const response = await Ape.users.updateInbox({
    body: {
      mailIdsToMarkRead: updatedStatus.read?.map((it) => it.id),
      mailIdsToDelete: updatedStatus.deleted?.map((it) => it.id),
    },
  });

  if (response.status !== 200) {
    showErrorNotification(
      `Error updating user inbox: ${response.body.message}`,
    );
    throw new Error(`Error updating user inbox: ${response.body.message}`);
  }

  inboxCollection.utils.writeBatch(() => {
    updatedStatus.deleted?.forEach((deleted) =>
      inboxCollection.utils.writeDelete(deleted.id),
    );
    updatedStatus.read?.forEach((read) => {
      inboxCollection.utils.writeUpdate(read);
    });
  });

  return { refetch: false };
}

// oxlint-disable-next-line typescript/explicit-function-return-type
export function useInboxQuery(enabled: Accessor<boolean>) {
  return useLiveQuery((q) => {
    if (!isAuthenticated() || !enabled()) return undefined;
    return q
      .from({ inbox: inboxCollection })
      .where(({ inbox }) => not(eq(inbox.status, "deleted")))
      .orderBy(({ inbox }) => inbox.timestamp, "desc")
      .orderBy(({ inbox }) => inbox.subject, "asc");
  });
}


















