"use client";

import { useEffect, useState } from "react";

export type NotificationSummary = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  readAt: string | null;
  createdAt: string;
};

const POLL_INTERVAL_MS = 60_000;

/** Polls unread notification count + latest items so the bell icon and sidebar stay in sync. */
export function useNotificationsSummary(enabled: boolean) {
  const [unreadCount, setUnreadCount] = useState(0);
  const [latest, setLatest] = useState<NotificationSummary[]>([]);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;

    async function load() {
      try {
        const res = await fetch("/api/notifications");
        if (!res.ok) return;
        const data = (await res.json()) as { notifications?: NotificationSummary[]; unreadCount?: number };
        if (cancelled) return;
        setUnreadCount(data.unreadCount ?? 0);
        setLatest((data.notifications ?? []).slice(0, 3));
      } catch {
        // Silent — the bell/sidebar just keep their last known values.
      }
    }

    void load();
    const interval = setInterval(load, POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [enabled]);

  return { unreadCount, latest };
}
