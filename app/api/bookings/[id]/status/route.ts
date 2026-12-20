import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { badRequest, handleApiError, notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { bookingStatusSchema } from "@/lib/validation";
import { createNotification } from "@/services/notifications";

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const currentUser = await requireUser();
    const { id } = await context.params;
    const { status } = bookingStatusSchema.parse(await req.json());

    const booking = await prisma.booking.findUnique({ where: { id } });
    if (!booking) return notFound("Booking not found");
    if (![booking.studentId, booking.mentorId].includes(currentUser.id) && currentUser.role !== "ADMIN") {
      return badRequest("No permission to update this booking");
    }

    const updated = await prisma.booking.update({
      where: { id },
      data: {
        status,
        completedAt: status === "COMPLETED" ? new Date() : null,
        canceledAt: status === "CANCELED" ? new Date() : null
      }
    });

    const recipients = [booking.studentId, booking.mentorId].filter((id) => id !== currentUser.id);
    await Promise.all(
      recipients.map((recipientId) =>
        createNotification({
          recipientId,
          actorId: currentUser.id,
          type: status === "COMPLETED" ? "BOOKING_COMPLETED" : "BOOKING_CANCELED",
          title: status === "COMPLETED" ? "Session marked completed" : "Session was canceled",
          linkUrl: "/booking"
        })
      )
    );

    return ok({ booking: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
