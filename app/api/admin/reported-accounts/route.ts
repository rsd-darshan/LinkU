import { NextRequest } from "next/server";
import { requireRole } from "@/lib/auth";
import { badRequest, handleApiError, notFound, ok } from "@/lib/http";
import { prisma } from "@/lib/prisma";
import { reportActionSchema } from "@/lib/validation";
import { recordAuditLog } from "@/services/audit-log";

export async function GET(req: NextRequest) {
  try {
    await requireRole(["ADMIN"]);
    const statusParam = req.nextUrl.searchParams.get("status");
    const status = statusParam === "RESOLVED" || statusParam === "DISMISSED" ? statusParam : "PENDING";

    const reports = await prisma.report.findMany({
      where: { status },
      include: {
        reporter: { select: { id: true, email: true } },
        reportedUser: {
          select: {
            id: true,
            email: true,
            isActive: true,
            studentProfile: { select: { fullName: true } },
            mentorProfile: { select: { fullName: true } }
          }
        },
        reportedPost: { select: { id: true, title: true, authorId: true } },
        resolvedBy: { select: { id: true, email: true } }
      },
      orderBy: { createdAt: "desc" },
      take: 100
    });

    return ok({ reports });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const admin = await requireRole(["ADMIN"]);
    const { reportId, action } = reportActionSchema.parse(await req.json());

    const existing = await prisma.report.findUnique({ where: { id: reportId } });
    if (!existing) return notFound("Report not found");
    if (existing.status !== "PENDING") return badRequest("Report has already been reviewed");

    const updated = await prisma.report.update({
      where: { id: reportId },
      data: {
        status: action === "RESOLVE" ? "RESOLVED" : "DISMISSED",
        resolvedAt: new Date(),
        resolvedById: admin.id
      }
    });

    await recordAuditLog({
      actorId: admin.id,
      action: action === "RESOLVE" ? "report.resolve" : "report.dismiss",
      targetType: "Report",
      targetId: reportId
    });

    return ok({ report: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
