import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { notificationMarkReadSchema } from "@/lib/validation";

export async function GET() {
  try {
    const currentUser = await requireUser();
    const [notifications, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { recipientId: currentUser.id },
        orderBy: { createdAt: "desc" },
        take: 50
      }),
      prisma.notification.count({
        where: { recipientId: currentUser.id, readAt: null }
      })
    ]);

    return ok({ notifications, unreadCount });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const currentUser = await requireUser();
    const { notificationId, markAll } = notificationMarkReadSchema.parse(await req.json());

    if (markAll) {
      await prisma.notification.updateMany({
        where: { recipientId: currentUser.id, readAt: null },
        data: { readAt: new Date() }
      });
      return ok({ success: true });
    }

    await prisma.notification.updateMany({
      where: { id: notificationId, recipientId: currentUser.id },
      data: { readAt: new Date() }
    });

    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
