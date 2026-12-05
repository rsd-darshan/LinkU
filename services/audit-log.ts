import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

/** Best-effort audit log insert; never let logging failure break the calling write path. */
export async function recordAuditLog(params: {
  actorId: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  metadata?: Prisma.InputJsonValue;
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId ?? null,
        metadata: params.metadata
      }
    });
  } catch {
    // Audit logging is a side effect; swallow failures rather than failing the parent request.
  }
}
