"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@clerk/nextjs";
import { ChannelsTrendingSidebar } from "@/components/layout/channels-trending-sidebar";
import { useNotificationsSummary } from "@/lib/use-notifications-summary";

function panelClass() {
  return "rounded-2xl border border-line bg-page-subtle p-4 transition-shadow duration-normal hover:shadow-elevated";
}

function timeAgo(iso: string) {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diffMs / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

const linkIconClass = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600";

function GraduationIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="m3 9 9-4 9 4-9 4-9-4Z" strokeLinecap="round" strokeLinejoin="round" /><path d="M7 11v4c0 1.5 2.2 3 5 3s5-1.5 5-3v-4" strokeLinecap="round" /></svg>;
}
function UsersIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="9" cy="8" r="3" /><circle cx="17" cy="10" r="2.5" /><path d="M3 20c0-3.5 3-6 6-6s6 2.5 6 6M15 20c0-2.3 1.6-4 4-4" strokeLinecap="round" /></svg>;
}
function ChatIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 5h16v10H8l-4 4V5Z" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
function GlobeIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" /></svg>;
}
function SearchIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" strokeLinecap="round" /></svg>;
}
function BulbIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.5.4.8 1 .8 1.6v.5h5.4v-.5c0-.6.3-1.2.8-1.6A6 6 0 0 0 12 3Z" />
    </svg>
  );
}

const suggestions = [
  { href: "/mentors", label: "Find mentors and book a session", icon: <GraduationIcon /> },
  { href: "/networking", label: "Find connections", icon: <UsersIcon /> },
  { href: "/messages", label: "Message your connections", icon: <ChatIcon /> },
  { href: "/channels", label: "Browse channels", icon: <GlobeIcon /> },
  { href: "/search", label: "Search people & posts", icon: <SearchIcon /> }
];

const tips = [
  "Post clear questions to get faster responses.",
  "Join channels before posting for better visibility.",
  "Keep your profile updated for better matching."
];

export function RightSidebarConditional() {
  const pathname = usePathname();
  const clerkEnabled = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);
  const { isSignedIn } = useAuth();
  const { unreadCount, latest } = useNotificationsSummary(clerkEnabled && Boolean(isSignedIn));

  if (pathname?.startsWith("/channels")) return <ChannelsTrendingSidebar />;

  return (
    <aside className="min-w-0" aria-label="Right sidebar">
      <div className="space-y-3">
        <section className={panelClass()} aria-labelledby="notifications-sidebar-heading">
          <div className="flex items-center justify-between">
            <h2 id="notifications-sidebar-heading" className="text-title font-bold text-ink">
              Notifications
            </h2>
            {unreadCount > 0 && (
              <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-like px-1.5 text-caption font-bold text-white">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </div>
          {latest.length > 0 ? (
            <ul className="mt-3 space-y-0 divide-y divide-line" role="list">
              {latest.map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.linkUrl ?? "/notifications"}
                    className="focus-ring block py-2.5 transition-colors duration-fast hover:text-brand-500"
                  >
                    <p className={`text-body-sm ${n.readAt ? "font-medium text-ink-secondary" : "font-semibold text-ink"}`}>
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-caption text-ink-tertiary">{timeAgo(n.createdAt)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-body-sm text-ink-secondary">Connection requests, replies, and booking activity.</p>
          )}
          <Link href="/notifications" className="btn-app-secondary mt-4 w-full font-bold">
            View all notifications
          </Link>
        </section>
        <section className={panelClass()} aria-labelledby="what-you-can-do-heading">
          <h2 id="what-you-can-do-heading" className="text-title font-bold text-ink">
            Try this next
          </h2>
          <ul className="mt-3 space-y-0 divide-y divide-line" role="list">
            {suggestions.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="focus-ring group flex items-center gap-3 py-2.5">
                  <span className={linkIconClass}>{item.icon}</span>
                  <span className="text-body-sm font-semibold text-ink group-hover:text-brand-600">{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        <section className={panelClass()} aria-labelledby="tips-heading">
          <h2 id="tips-heading" className="text-title font-bold text-ink">
            Tips
          </h2>
          <ul className="mt-3 space-y-3" role="list">
            {tips.map((tip, idx) => (
              <li key={idx} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                  <BulbIcon />
                </span>
                <span className="text-body-sm text-ink-secondary">{tip}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </aside>
  );
}
