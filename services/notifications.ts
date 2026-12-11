import { prisma } from "@/lib/prisma";
import type { NotificationType } from "@prisma/client";

/** Best-effort notification insert; never let a notification failure break the calling write path. */
export async function createNotification(params: {
  recipientId: string;
  actorId?: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  linkUrl?: string | null;
}) {
  if (params.recipientId === params.actorId) return;
  try {
    await prisma.notification.create({
      data: {
        recipientId: params.recipientId,
        actorId: params.actorId ?? null,
        type: params.type,
        title: params.title,
        body: params.body ?? null,
        linkUrl: params.linkUrl ?? null
      }
    });
  } catch {
    // Notifications are a side effect; swallow failures rather than failing the parent request.
  }
}
