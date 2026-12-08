import { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { mentorApproveSchema } from "@/lib/validation";
import { recordAuditLog } from "@/services/audit-log";

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireRole(["ADMIN"]);
    const { mentorUserId } = mentorApproveSchema.parse(await req.json());

    const mentor = await prisma.mentorProfile.update({
      where: { userId: mentorUserId },
      data: {
        verificationStatus: "APPROVED",
        verificationBadge: true
      }
    });

    await recordAuditLog({
      actorId: admin.id,
      action: "mentor.approve",
      targetType: "User",
      targetId: mentorUserId
    });

    return ok({ mentor });
  } catch (error) {
    return handleApiError(error);
  }
}
