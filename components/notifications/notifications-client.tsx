"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";

type Notification = {
  id: string;
  type: string;
  title: string;
  body: string | null;
  linkUrl: string | null;
  readAt: string | null;
  createdAt: string;
};

export function NotificationsClient({ initialNotifications }: { initialNotifications: Notification[] }) {
  const [notifications, setNotifications] = useState(initialNotifications);
  const [markingAll, setMarkingAll] = useState(false);

  const unreadCount = notifications.filter((n) => !n.readAt).length;

  async function markRead(notificationId: string) {
    setNotifications((prev) =>
      prev.map((n) => (n.id === notificationId ? { ...n, readAt: new Date().toISOString() } : n))
    );
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId })
      });
    } catch {
      // Best-effort; the item stays visually read even if the sync retries later.
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    const now = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => ({ ...n, readAt: n.readAt ?? now })));
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true })
      });
    } finally {
      setMarkingAll(false);
    }
  }

  if (notifications.length === 0) {
    return (
      <div className="card-app p-8 text-center">
        <p className="text-body-sm font-medium text-slate-900">No notifications yet</p>
        <p className="mt-1 text-body-sm text-slate-600">
          Connection requests, booking updates, and reviews will appear here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {unreadCount > 0 && (
        <div className="flex items-center justify-between">
          <p className="text-body-sm text-slate-600">{unreadCount} unread</p>
          <Button variant="secondary" onClick={markAllRead} loading={markingAll}>
            Mark all read
          </Button>
        </div>
      )}
      <ul className="grid gap-3" role="list">
        {notifications.map((n, index) => {
          const content = (
            <article
              className={`card-app-section transition-colors ${n.readAt ? "" : "border-brand-300 bg-brand-50/40"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-title-sm text-slate-900">{n.title}</h2>
                  {n.body && <p className="mt-1 text-body-sm text-slate-600">{n.body}</p>}
                  <p className="mt-2 text-caption text-slate-500">{new Date(n.createdAt).toLocaleString()}</p>
                </div>
                {!n.readAt && (
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-500" aria-label="Unread" />
                )}
              </div>
            </article>
          );

          return (
            <li key={n.id} className="animate-fade-in-up" style={{ animationDelay: `${Math.min(index, 8) * 40}ms`, animationFillMode: "backwards" }}>
              {n.linkUrl ? (
                <Link href={n.linkUrl} onClick={() => !n.readAt && markRead(n.id)} className="focus-ring block rounded-2xl">
                  {content}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => !n.readAt && markRead(n.id)}
                  className="focus-ring block w-full rounded-2xl text-left"
                >
                  {content}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
