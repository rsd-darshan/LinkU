import { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { handleApiError, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { userRemoveSchema } from "@/lib/validation";
import { recordAuditLog } from "@/services/audit-log";

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireRole(["ADMIN"]);
    const { userId } = userRemoveSchema.parse(await req.json());

    await prisma.user.update({
      where: { id: userId },
      data: { isActive: false }
    });

    await recordAuditLog({
      actorId: admin.id,
      action: "user.deactivate",
      targetType: "User",
      targetId: userId
    });

    return ok({ success: true });
  } catch (error) {
    return handleApiError(error);
  }
}
