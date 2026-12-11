import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NotificationsClient } from "@/components/notifications/notifications-client";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const currentUser = await requireUser();

  const notifications = await prisma.notification.findMany({
    where: { recipientId: currentUser.id },
    orderBy: { createdAt: "desc" },
    take: 50
  });

  return (
    <section className="page-content route-shell route-notifications" aria-labelledby="notifications-title">
      <div className="page-header route-hero">
        <span className="route-badge">Activity inbox</span>
        <h1 id="notifications-title" className="page-title">Notifications</h1>
        <p className="page-description">
          Track your latest activity across connections, messages, channels, and mentoring.
        </p>
      </div>
      <NotificationsClient
        initialNotifications={notifications.map((n) => ({
          id: n.id,
          type: n.type,
          title: n.title,
          body: n.body,
          linkUrl: n.linkUrl,
          readAt: n.readAt ? n.readAt.toISOString() : null,
          createdAt: n.createdAt.toISOString()
        }))}
      />
    </section>
  );
}
